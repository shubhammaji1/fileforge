import { app, BrowserWindow, ipcMain, dialog, shell } from 'electron'
import * as path from 'path'
import * as fs from 'fs'
import { initDatabase, run, query, queryOne, newId, saveToDisk } from './database'
import { FileWatcher } from './watcher'
import { OperationsEngine } from './operations'
import { Indexer } from './indexer'

const isDev = !app.isPackaged

let mainWindow: BrowserWindow | null = null
let watcher: FileWatcher | null = null
let opsEngine: OperationsEngine | null = null
let indexer: Indexer | null = null

function createWindow() {
  // After tsc compiles src/main/ → dist-electron/,
  // both main.js and preload.js are in the same dist-electron/ dir.
  const preloadPath = path.join(__dirname, 'preload.js')
  console.log('[main] preload path:', preloadPath)
  console.log('[main] preload exists:', fs.existsSync(preloadPath))

  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,          // required for preload to access Node APIs
    },
    backgroundColor: '#0e0e0e',
    show: false,
  })

  if (isDev) {
    mainWindow.loadURL('http://localhost:5173')
    mainWindow.webContents.openDevTools({ mode: 'detach' })
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'))
  }

  mainWindow.once('ready-to-show', () => mainWindow?.show())
  mainWindow.on('closed', () => { mainWindow = null })
}

async function initServices() {
  const userDataPath = app.getPath('userData')

  try {
    await initDatabase(userDataPath)
    console.log('[main] Database ready')
  } catch (e) {
    console.error('[main] Database init failed:', e)
    throw e
  }

  watcher = new FileWatcher((event) => {
    mainWindow?.webContents.send('fs:change', event)
    indexer?.handleFsEvent(event)
  })

  opsEngine = new OperationsEngine(watcher)
  indexer = new Indexer()

  // ── IPC: Directory listing ─────────────────────────────────────────
  ipcMain.handle('fs:list-dir', async (_, dirPath: string) => {
    try {
      const entries = await fs.promises.readdir(dirPath, { withFileTypes: true })
      const items = await Promise.all(entries.map(async (entry) => {
        const fullPath = path.join(dirPath, entry.name)
        let size = 0, mtime = 0
        try {
          const s = await fs.promises.stat(fullPath)
          size = s.size
          mtime = s.mtimeMs
        } catch {}
        const row = queryOne<{id: string}>('SELECT id FROM files WHERE path = ?', [fullPath])
        const id = row?.id ?? null
        const tags = id
          ? query('SELECT t.* FROM tags t JOIN file_tags ft ON ft.tag_id = t.id WHERE ft.file_id = ?', [id])
          : []
        return {
          id, name: entry.name, path: fullPath,
          isDirectory: entry.isDirectory(), size, mtime,
          ext: entry.isDirectory() ? '' : path.extname(entry.name).toLowerCase(),
          tags,
        }
      }))
      return {
        success: true,
        items: items.sort((a, b) => {
          if (a.isDirectory !== b.isDirectory) return a.isDirectory ? -1 : 1
          return a.name.localeCompare(b.name)
        })
      }
    } catch (e: any) {
      return { success: false, error: e.message }
    }
  })

  ipcMain.handle('fs:open-dialog', async () => {
    if (!mainWindow) return null
    const r = await dialog.showOpenDialog(mainWindow, { properties: ['openDirectory'] })
    return r.filePaths[0] || null
  })

  ipcMain.handle('fs:reveal', async (_, filePath: string) => {
    shell.showItemInFolder(filePath)
  })

  ipcMain.handle('fs:open', async (_, filePath: string) => {
    shell.openPath(filePath)
  })

  // ── IPC: Watch paths ───────────────────────────────────────────────
  ipcMain.handle('watch:add', async (_, watchPath: string, recursive: boolean) => {
    watcher!.addPath(watchPath, recursive)
    run(
      `INSERT OR IGNORE INTO watched_paths (id, path, recursive, added_at) VALUES (?, ?, ?, datetime('now'))`,
      [newId(), watchPath, recursive ? 1 : 0]
    )
    indexer?.crawl(watchPath)
    return { success: true }
  })

  ipcMain.handle('watch:remove', async (_, watchPath: string) => {
    watcher!.removePath(watchPath)
    run('DELETE FROM watched_paths WHERE path = ?', [watchPath])
  })

  ipcMain.handle('watch:list', async () =>
    query('SELECT * FROM watched_paths ORDER BY added_at DESC')
  )

  // ── IPC: File operations ───────────────────────────────────────────
  ipcMain.handle('ops:move',       async (_, src, dest)      => opsEngine!.move(src, dest))
  ipcMain.handle('ops:rename',     async (_, p, name)        => opsEngine!.rename(p, name))
  ipcMain.handle('ops:delete',     async (_, p)              => opsEngine!.delete(p))
  ipcMain.handle('ops:duplicate',  async (_, p)              => opsEngine!.duplicate(p))
  ipcMain.handle('ops:new-folder', async (_, parent, name)   => opsEngine!.newFolder(parent, name))
  ipcMain.handle('ops:undo',       async ()                  => opsEngine!.undo())
  ipcMain.handle('ops:redo',       async ()                  => opsEngine!.redo())
  ipcMain.handle('ops:history',    async ()                  => opsEngine!.getHistory())
  ipcMain.handle('ops:batch-move', async (_, moves)          => opsEngine!.batchMove(moves))

  // ── IPC: Search ────────────────────────────────────────────────────
  ipcMain.handle('index:search', async (_, q, filters) => indexer!.search(q, filters))
  ipcMain.handle('index:stats',  async ()               => indexer!.getStats())

  // ── IPC: Tags ──────────────────────────────────────────────────────
  ipcMain.handle('tags:list', async () =>
    query('SELECT * FROM tags ORDER BY name')
  )
  ipcMain.handle('tags:create', async (_, name: string, colorHex: string) => {
    const id = newId()
    run(
      `INSERT INTO tags (id, name, color_hex, created_at) VALUES (?, ?, ?, datetime('now'))`,
      [id, name, colorHex]
    )
    return { id, name, color_hex: colorHex }
  })
  ipcMain.handle('tags:delete', async (_, tagId: string) => {
    run('DELETE FROM file_tags WHERE tag_id = ?', [tagId])
    run('DELETE FROM tags WHERE id = ?', [tagId])
  })
  ipcMain.handle('tags:assign', async (_, fileId: string, tagId: string) =>
    run(
      `INSERT OR IGNORE INTO file_tags (file_id, tag_id, tagged_at) VALUES (?, ?, datetime('now'))`,
      [fileId, tagId]
    )
  )
  ipcMain.handle('tags:remove', async (_, fileId: string, tagId: string) =>
    run('DELETE FROM file_tags WHERE file_id = ? AND tag_id = ?', [fileId, tagId])
  )
  ipcMain.handle('tags:for-file', async (_, fileId: string) =>
    query(
      'SELECT t.* FROM tags t JOIN file_tags ft ON ft.tag_id = t.id WHERE ft.file_id = ?',
      [fileId]
    )
  )

  // ── IPC: Snapshots ─────────────────────────────────────────────────
  ipcMain.handle('snapshot:create', async (_, rootPath: string, label: string) => {
    try {
      const snapshotsDir = path.join(app.getPath('userData'), 'snapshots')
      await fs.promises.mkdir(snapshotsDir, { recursive: true })
      const id = newId()
      const archivePath = path.join(snapshotsDir, `${id}.json`)
      const manifest = await buildManifest(rootPath)
      await fs.promises.writeFile(
        archivePath,
        JSON.stringify({ rootPath, label, manifest }, null, 2)
      )
      const size = (await fs.promises.stat(archivePath)).size
      run(
        `INSERT INTO snapshots (id, label, root_path, archive_path, size_bytes, created_at)
         VALUES (?, ?, ?, ?, ?, datetime('now'))`,
        [id, label, rootPath, archivePath, size]
      )
      return { success: true, id, archivePath }
    } catch (e: any) {
      return { success: false, error: e.message }
    }
  })

  ipcMain.handle('snapshot:list', async () =>
    query('SELECT * FROM snapshots ORDER BY created_at DESC')
  )

  // Restore watched paths from previous session
  const savedPaths = query<{path: string; recursive: number}>('SELECT path, recursive FROM watched_paths')
  for (const wp of savedPaths) {
    watcher.addPath(wp.path, wp.recursive === 1)
  }
}

async function buildManifest(dirPath: string, depth = 0): Promise<any[]> {
  if (depth > 4) return []
  try {
    const entries = await fs.promises.readdir(dirPath, { withFileTypes: true })
    const items = []
    for (const e of entries.slice(0, 200)) {
      const fp = path.join(dirPath, e.name)
      const item: any = { name: e.name, path: fp, isDir: e.isDirectory() }
      if (e.isDirectory()) item.children = await buildManifest(fp, depth + 1)
      items.push(item)
    }
    return items
  } catch { return [] }
}

app.whenReady().then(async () => {
  try {
    await initServices()
  } catch (e) {
    console.error('[main] initServices failed:', e)
  }
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  saveToDisk()
  if (process.platform !== 'darwin') app.quit()
})

app.on('before-quit', () => saveToDisk())
