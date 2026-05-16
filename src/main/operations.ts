import * as fs from 'fs'
import * as path from 'path'
import { run, query, queryOne, newId } from './database'
import { FileWatcher } from './watcher'

interface Command {
  id: string
  type: string
  payload: any
  inverse: any
  executedAt: number
  status: 'done' | 'undone' | 'failed'
  batchId?: string
}

export interface OpResult {
  success: boolean
  error?: string
  data?: any
}

export class OperationsEngine {
  private undoStack: Command[] = []
  private redoStack: Command[] = []
  private watcher: FileWatcher
  private readonly MAX_HISTORY = 100

  constructor(watcher: FileWatcher) {
    this.watcher = watcher
    this.loadHistory()
  }

  private loadHistory() {
    try {
      const rows = query<any>(
        `SELECT * FROM operations WHERE status = 'done' ORDER BY executed_at DESC LIMIT 100`
      )
      this.undoStack = rows.reverse().map(r => ({
        id: r.id,
        type: r.type,
        payload: JSON.parse(r.payload_json),
        inverse: r.inverse_json ? JSON.parse(r.inverse_json) : null,
        executedAt: new Date(r.executed_at).getTime(),
        status: r.status as 'done',
        batchId: r.batch_id,
      }))
    } catch (e) {
      console.error('[Ops] Failed to load history:', e)
    }
  }

  private persist(cmd: Command) {
    run(
      `INSERT OR REPLACE INTO operations
        (id, type, payload_json, inverse_json, status, batch_id, executed_at)
       VALUES (?, ?, ?, ?, ?, ?, datetime('now'))`,
      [
        cmd.id, cmd.type,
        JSON.stringify(cmd.payload),
        cmd.inverse ? JSON.stringify(cmd.inverse) : null,
        cmd.status,
        cmd.batchId || null,
      ]
    )
  }

  private pushUndo(cmd: Command) {
    this.undoStack.push(cmd)
    this.redoStack = []
    if (this.undoStack.length > this.MAX_HISTORY) this.undoStack.shift()
    this.persist(cmd)
  }

  private async ensureDir(dirPath: string) {
    await fs.promises.mkdir(dirPath, { recursive: true })
  }

  private uniqueDest(dest: string): string {
    // Make path unique synchronously by checking existence
    if (!fs.existsSync(dest)) return dest
    const ext = path.extname(dest)
    const base = dest.slice(0, dest.length - ext.length)
    let i = 1
    while (true) {
      const candidate = `${base} (${i})${ext}`
      if (!fs.existsSync(candidate)) return candidate
      i++
    }
  }

  async move(src: string, dest: string): Promise<OpResult> {
    try {
      await this.ensureDir(path.dirname(dest))
      const finalDest = this.uniqueDest(dest)
      await fs.promises.rename(src, finalDest)
      const cmd: Command = {
        id: newId(), type: 'MOVE',
        payload: { src, dest: finalDest },
        inverse: { src: finalDest, dest: src },
        executedAt: Date.now(), status: 'done',
      }
      this.pushUndo(cmd)
      this.updateIndex(src, finalDest)
      return { success: true, data: { dest: finalDest } }
    } catch (e: any) {
      return { success: false, error: e.message }
    }
  }

  async rename(filePath: string, newName: string): Promise<OpResult> {
    try {
      const dir = path.dirname(filePath)
      const newPath = path.join(dir, newName)
      await fs.promises.rename(filePath, newPath)
      const cmd: Command = {
        id: newId(), type: 'RENAME',
        payload: { src: filePath, dest: newPath, newName },
        inverse: { src: newPath, dest: filePath },
        executedAt: Date.now(), status: 'done',
      }
      this.pushUndo(cmd)
      this.updateIndex(filePath, newPath)
      return { success: true, data: { newPath } }
    } catch (e: any) {
      return { success: false, error: e.message }
    }
  }

  async delete(filePath: string): Promise<OpResult> {
    try {
      const trashDir = path.join(require('os').homedir(), '.fileforge-trash')
      await this.ensureDir(trashDir)
      const trashPath = path.join(trashDir, `${Date.now()}_${path.basename(filePath)}`)
      await fs.promises.rename(filePath, trashPath)
      const cmd: Command = {
        id: newId(), type: 'DELETE',
        payload: { src: filePath, trashPath },
        inverse: { src: trashPath, dest: filePath },
        executedAt: Date.now(), status: 'done',
      }
      this.pushUndo(cmd)
      run('DELETE FROM files WHERE path = ?', [filePath])
      return { success: true }
    } catch (e: any) {
      return { success: false, error: e.message }
    }
  }

  async duplicate(filePath: string): Promise<OpResult> {
    try {
      const ext = path.extname(filePath)
      const base = filePath.slice(0, filePath.length - ext.length)
      const copyPath = this.uniqueDest(`${base} copy${ext}`)
      const stat = await fs.promises.stat(filePath)
      if (stat.isDirectory()) {
        await this.copyDir(filePath, copyPath)
      } else {
        await fs.promises.copyFile(filePath, copyPath)
      }
      const cmd: Command = {
        id: newId(), type: 'DUPLICATE',
        payload: { src: filePath, dest: copyPath },
        inverse: { deleteFile: copyPath },
        executedAt: Date.now(), status: 'done',
      }
      this.pushUndo(cmd)
      return { success: true, data: { copyPath } }
    } catch (e: any) {
      return { success: false, error: e.message }
    }
  }

  async newFolder(parentPath: string, name: string): Promise<OpResult> {
    try {
      const folderPath = path.join(parentPath, name)
      await fs.promises.mkdir(folderPath)
      const cmd: Command = {
        id: newId(), type: 'NEW_FOLDER',
        payload: { folderPath },
        inverse: { deleteFolder: folderPath },
        executedAt: Date.now(), status: 'done',
      }
      this.pushUndo(cmd)
      return { success: true, data: { folderPath } }
    } catch (e: any) {
      return { success: false, error: e.message }
    }
  }

  async batchMove(moves: Array<{src: string; dest: string}>): Promise<OpResult> {
    const batchId = newId()
    let succeeded = 0, failed = 0
    for (const { src, dest } of moves) {
      const r = await this.move(src, dest)
      if (r.success) {
        succeeded++
        const last = this.undoStack[this.undoStack.length - 1]
        if (last) { last.batchId = batchId; this.persist(last) }
      } else {
        failed++
      }
    }
    return {
      success: failed === 0,
      data: { total: moves.length, succeeded, failed },
      error: failed > 0 ? `${failed} move(s) failed` : undefined,
    }
  }

  async undo(): Promise<OpResult> {
    const cmd = this.undoStack.pop()
    if (!cmd) return { success: false, error: 'Nothing to undo' }
    try {
      await this.executeInverse(cmd)
      cmd.status = 'undone'
      this.redoStack.push(cmd)
      this.persist(cmd)
      return { success: true, data: { type: cmd.type, payload: cmd.payload } }
    } catch (e: any) {
      this.undoStack.push(cmd)
      return { success: false, error: `Undo failed: ${e.message}` }
    }
  }

  async redo(): Promise<OpResult> {
    const cmd = this.redoStack.pop()
    if (!cmd) return { success: false, error: 'Nothing to redo' }
    try {
      await this.executeForward(cmd)
      cmd.status = 'done'
      this.undoStack.push(cmd)
      this.persist(cmd)
      return { success: true, data: { type: cmd.type } }
    } catch (e: any) {
      this.redoStack.push(cmd)
      return { success: false, error: `Redo failed: ${e.message}` }
    }
  }

  private async executeInverse(cmd: Command) {
    const inv = cmd.inverse
    if (!inv) throw new Error('No inverse stored')
    if (cmd.type === 'DELETE' || (inv.src && inv.dest)) {
      await this.ensureDir(path.dirname(inv.dest))
      await fs.promises.rename(inv.src, inv.dest)
      this.updateIndex(inv.src, inv.dest)
    } else if (inv.deleteFile) {
      await fs.promises.unlink(inv.deleteFile).catch(() => {})
    } else if (inv.deleteFolder) {
      await fs.promises.rmdir(inv.deleteFolder).catch(() => {})
    }
  }

  private async executeForward(cmd: Command) {
    const p = cmd.payload
    if (p.src && p.dest) {
      await this.ensureDir(path.dirname(p.dest))
      await fs.promises.rename(p.src, p.dest)
      this.updateIndex(p.src, p.dest)
    } else if (p.folderPath) {
      await fs.promises.mkdir(p.folderPath, { recursive: true })
    }
  }

  getHistory(): Command[] {
    return [...this.undoStack].reverse()
  }

  private updateIndex(oldPath: string, newPath: string) {
    try {
      run('UPDATE files SET path = ?, name = ? WHERE path = ?',
        [newPath, path.basename(newPath), oldPath])
      run('UPDATE files_search SET content = ? WHERE content LIKE ?',
        [newPath.toLowerCase(), '%' + path.basename(oldPath).toLowerCase() + '%'])
    } catch { /* best-effort */ }
  }

  private async copyDir(src: string, dest: string) {
    await fs.promises.mkdir(dest, { recursive: true })
    const entries = await fs.promises.readdir(src, { withFileTypes: true })
    for (const e of entries) {
      const s = path.join(src, e.name), d = path.join(dest, e.name)
      e.isDirectory() ? await this.copyDir(s, d) : await fs.promises.copyFile(s, d)
    }
  }
}
