import * as fs from 'fs'
import * as path from 'path'
import { run, query, queryOne, newId } from './database'
import { FsEvent } from './watcher'

interface SearchFilters {
  type?: 'file' | 'directory' | 'any'
  extension?: string
  minSize?: number
  maxSize?: number
  modifiedAfter?: number
  tagId?: string
}

export class Indexer {
  private isCrawling = false

  async crawl(rootPath: string): Promise<void> {
    if (this.isCrawling) return
    this.isCrawling = true
    try {
      await this.walkDir(rootPath)
      console.log('[Indexer] Crawl complete:', rootPath)
    } finally {
      this.isCrawling = false
    }
  }

  private async walkDir(dirPath: string, depth = 0): Promise<void> {
    if (depth > 15) return
    let entries: fs.Dirent[]
    try {
      entries = await fs.promises.readdir(dirPath, { withFileTypes: true })
    } catch { return }

    const batch: Array<[string, string, string, string, number, number, string]> = []

    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue
      if (entry.name === 'node_modules' || entry.name === '$RECYCLE.BIN') continue

      const fullPath = path.join(dirPath, entry.name)
      let size = 0, mtime = Date.now()
      try {
        const stat = await fs.promises.stat(fullPath)
        size = stat.size
        mtime = stat.mtimeMs
      } catch { continue }

      const ext = entry.isDirectory() ? '' : path.extname(entry.name).toLowerCase()
      const id = newId()
      const mtimeStr = new Date(mtime).toISOString()
      batch.push([id, fullPath, entry.name, ext, size, entry.isDirectory() ? 1 : 0, mtimeStr])
    }

    // Batch insert
    for (const row of batch) {
      const [id, fp, name, ext, size, isDir, mt] = row
      // Get existing id if any
      const existing = queryOne<{id: string}>('SELECT id FROM files WHERE path = ?', [fp])
      const useId = existing?.id ?? id
      run(
        `INSERT OR REPLACE INTO files (id, path, name, extension, size_bytes, is_directory, modified_at, indexed_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
        [useId, fp, name, ext, size, isDir, mt]
      )
      run(
        `INSERT OR REPLACE INTO files_search (file_id, content) VALUES (?, ?)`,
        [useId, (name + ' ' + fp + ' ' + ext).toLowerCase()]
      )
    }

    // Recurse into subdirectories
    for (const entry of entries) {
      if (entry.isDirectory() && !entry.name.startsWith('.') && entry.name !== 'node_modules') {
        await this.walkDir(path.join(dirPath, entry.name), depth + 1)
      }
    }
  }

  handleFsEvent(event: FsEvent): void {
    if (event.type === 'unlink' || event.type === 'unlinkDir') {
      run('DELETE FROM files WHERE path = ?', [event.path])
      return
    }
    fs.stat(event.path, (err, stat) => {
      if (err) return
      const name = path.basename(event.path)
      const ext = stat.isDirectory() ? '' : path.extname(name).toLowerCase()
      const existing = queryOne<{id: string}>('SELECT id FROM files WHERE path = ?', [event.path])
      const id = existing?.id ?? newId()
      run(
        `INSERT OR REPLACE INTO files (id, path, name, extension, size_bytes, is_directory, modified_at, indexed_at)
         VALUES (?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))`,
        [id, event.path, name, ext, stat.size, stat.isDirectory() ? 1 : 0]
      )
      run(
        `INSERT OR REPLACE INTO files_search (file_id, content) VALUES (?, ?)`,
        [id, (name + ' ' + event.path + ' ' + ext).toLowerCase()]
      )
    })
  }

  search(rawQuery: string, filters: SearchFilters = {}): any[] {
    const q = rawQuery.trim().toLowerCase()
    const hasQuery = q.length > 0
    const hasFilters = !!(filters.type && filters.type !== 'any') ||
      filters.extension !== undefined ||
      filters.minSize !== undefined ||
      filters.maxSize !== undefined ||
      filters.modifiedAfter !== undefined ||
      filters.tagId !== undefined

    if (!hasQuery && !hasFilters) return []

    let sql: string
    const params: any[] = []

    if (hasQuery) {
      // Use the search table for text matching
      sql = `
        SELECT f.*
        FROM files_search fs
        JOIN files f ON f.id = fs.file_id
        WHERE fs.content LIKE ?
      `
      params.push(`%${q}%`)
    } else {
      sql = 'SELECT f.* FROM files f WHERE 1=1'
    }

    const conditions: string[] = []

    if (filters.type === 'file') conditions.push('f.is_directory = 0')
    if (filters.type === 'directory') conditions.push('f.is_directory = 1')
    if (filters.extension) { conditions.push('f.extension = ?'); params.push(filters.extension) }
    if (filters.minSize !== undefined) { conditions.push('f.size_bytes >= ?'); params.push(filters.minSize) }
    if (filters.maxSize !== undefined) { conditions.push('f.size_bytes <= ?'); params.push(filters.maxSize) }
    if (filters.modifiedAfter) {
      conditions.push('f.modified_at >= ?')
      params.push(new Date(filters.modifiedAfter).toISOString())
    }
    if (filters.tagId) {
      conditions.push('f.id IN (SELECT file_id FROM file_tags WHERE tag_id = ?)')
      params.push(filters.tagId)
    }

    if (conditions.length > 0) {
      sql += (hasQuery ? ' AND ' : ' AND ') + conditions.join(' AND ')
    }

    sql += ' ORDER BY f.modified_at DESC LIMIT 200'

    try {
      const rows = query<any>(sql, params)
      // Attach tags
      return rows.map(r => ({
        ...r,
        isDirectory: r.is_directory === 1,
        size: r.size_bytes,
        mtime: r.modified_at ? new Date(r.modified_at).getTime() : 0,
        ext: r.extension || '',
        tags: query('SELECT t.* FROM tags t JOIN file_tags ft ON ft.tag_id = t.id WHERE ft.file_id = ?', [r.id]),
      }))
    } catch (e) {
      console.error('[Indexer] Search error:', e)
      return []
    }
  }

  getStats(): any {
    const total = (queryOne<any>('SELECT COUNT(*) as n FROM files') || {}).n || 0
    const dirs = (queryOne<any>('SELECT COUNT(*) as n FROM files WHERE is_directory = 1') || {}).n || 0
    const watched = (queryOne<any>('SELECT COUNT(*) as n FROM watched_paths') || {}).n || 0
    const ops = (queryOne<any>("SELECT COUNT(*) as n FROM operations WHERE status = 'done'") || {}).n || 0
    return { total, dirs, files: total - dirs, watched, ops }
  }
}
