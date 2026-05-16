import * as fs from 'fs'
import * as path from 'path'

// Dynamically imported so vite-plugin-electron can handle the CJS require
let db: any = null
let SQL: any = null
let dbPath: string = ''
let saveTimer: NodeJS.Timeout | null = null

export async function initDatabase(userDataPath: string): Promise<void> {
  // sql.js = SQLite as WebAssembly. No Python, no node-gyp, no native build.
  const initSqlJs = require('sql.js')

  // Find the WASM file - check multiple locations for dev vs packaged
  const wasmCandidates = [
    // Packaged app: extraResources puts it next to the executable
    path.join(process.resourcesPath || '', 'sql-wasm.wasm'),
    // Dev: node_modules
    path.join(process.cwd(), 'node_modules', 'sql.js', 'dist', 'sql-wasm.wasm'),
    // Relative to this compiled file
    path.join(__dirname, '..', 'node_modules', 'sql.js', 'dist', 'sql-wasm.wasm'),
    path.join(__dirname, '..', '..', 'node_modules', 'sql.js', 'dist', 'sql-wasm.wasm'),
  ]

  let wasmPath = wasmCandidates.find(p => fs.existsSync(p))
  if (!wasmPath) {
    // Last resort: let sql.js try to find it itself
    console.warn('[DB] Could not find sql-wasm.wasm, letting sql.js self-locate')
  }

  SQL = await initSqlJs(
    wasmPath
      ? { wasmBinary: fs.readFileSync(wasmPath) }
      : {}
  )

  dbPath = path.join(userDataPath, 'fileforge.db')

  if (fs.existsSync(dbPath)) {
    const fileBuffer = fs.readFileSync(dbPath)
    db = new SQL.Database(fileBuffer)
    console.log('[DB] Loaded existing database from', dbPath)
  } else {
    db = new SQL.Database()
    console.log('[DB] Created new database at', dbPath)
  }

  run('PRAGMA foreign_keys = ON')
  run('PRAGMA synchronous = OFF')

  createSchema()
  seedTemplates()
  scheduleSave()
}

function createSchema() {
  run(`CREATE TABLE IF NOT EXISTS files (
    id           TEXT PRIMARY KEY,
    path         TEXT NOT NULL UNIQUE,
    name         TEXT NOT NULL,
    extension    TEXT NOT NULL DEFAULT '',
    size_bytes   INTEGER NOT NULL DEFAULT 0,
    is_directory INTEGER NOT NULL DEFAULT 0,
    modified_at  TEXT,
    indexed_at   TEXT NOT NULL DEFAULT (datetime('now'))
  )`)
  run(`CREATE INDEX IF NOT EXISTS idx_files_path ON files(path)`)
  run(`CREATE INDEX IF NOT EXISTS idx_files_name ON files(name)`)
  run(`CREATE INDEX IF NOT EXISTS idx_files_ext ON files(extension)`)
  run(`CREATE INDEX IF NOT EXISTS idx_files_isdir ON files(is_directory)`)

  run(`CREATE TABLE IF NOT EXISTS files_search (
    file_id TEXT PRIMARY KEY,
    content TEXT NOT NULL
  )`)
  run(`CREATE INDEX IF NOT EXISTS idx_search_content ON files_search(content)`)

  run(`CREATE TABLE IF NOT EXISTS tags (
    id         TEXT PRIMARY KEY,
    name       TEXT NOT NULL UNIQUE,
    color_hex  TEXT NOT NULL DEFAULT '#378ADD',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`)

  run(`CREATE TABLE IF NOT EXISTS file_tags (
    file_id   TEXT NOT NULL,
    tag_id    TEXT NOT NULL,
    tagged_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (file_id, tag_id)
  )`)

  run(`CREATE TABLE IF NOT EXISTS operations (
    id           TEXT PRIMARY KEY,
    type         TEXT NOT NULL,
    payload_json TEXT NOT NULL,
    inverse_json TEXT,
    status       TEXT NOT NULL DEFAULT 'done',
    batch_id     TEXT,
    executed_at  TEXT NOT NULL DEFAULT (datetime('now'))
  )`)
  run(`CREATE INDEX IF NOT EXISTS idx_ops_time ON operations(executed_at)`)

  run(`CREATE TABLE IF NOT EXISTS watched_paths (
    id        TEXT PRIMARY KEY,
    path      TEXT NOT NULL UNIQUE,
    recursive INTEGER NOT NULL DEFAULT 1,
    added_at  TEXT NOT NULL DEFAULT (datetime('now'))
  )`)

  run(`CREATE TABLE IF NOT EXISTS snapshots (
    id           TEXT PRIMARY KEY,
    label        TEXT NOT NULL,
    root_path    TEXT NOT NULL,
    archive_path TEXT NOT NULL,
    size_bytes   INTEGER NOT NULL DEFAULT 0,
    created_at   TEXT NOT NULL DEFAULT (datetime('now'))
  )`)

  run(`CREATE TABLE IF NOT EXISTS templates (
    id             TEXT PRIMARY KEY,
    name           TEXT NOT NULL UNIQUE,
    structure_json TEXT NOT NULL,
    description    TEXT,
    is_builtin     INTEGER NOT NULL DEFAULT 0,
    created_at     TEXT NOT NULL DEFAULT (datetime('now'))
  )`)
}

function seedTemplates() {
  const builtins = [
    { name: 'Project (Dev)', desc: 'Software project layout', structure: ['src/', 'docs/', 'tests/', 'assets/', 'scripts/'] },
    { name: 'Client Work', desc: 'Client deliverables layout', structure: ['briefs/', 'assets/', 'deliverables/', 'invoices/'] },
    { name: 'Media Production', desc: 'Video/audio project', structure: ['raw-footage/', 'audio/', 'exports/', 'project-files/'] },
  ]
  for (const t of builtins) {
    run(
      `INSERT OR IGNORE INTO templates (id, name, structure_json, description, is_builtin) VALUES (?, ?, ?, ?, 1)`,
      [newId(), t.name, JSON.stringify(t.structure), t.desc]
    )
  }
}

// ── Helpers ───────────────────────────────────────────────────────

export function run(sql: string, params: any[] = []): void {
  if (!db) return // silently skip if DB not ready
  try {
    db.run(sql, params)
    scheduleSave()
  } catch (e) {
    console.error('[DB] run error:', e, '\nSQL:', sql)
  }
}

export function query<T = any>(sql: string, params: any[] = []): T[] {
  if (!db) return []
  try {
    const stmt = db.prepare(sql)
    stmt.bind(params)
    const rows: T[] = []
    while (stmt.step()) {
      rows.push(stmt.getAsObject() as T)
    }
    stmt.free()
    return rows
  } catch (e) {
    console.error('[DB] query error:', e, '\nSQL:', sql)
    return []
  }
}

export function queryOne<T = any>(sql: string, params: any[] = []): T | null {
  return query<T>(sql, params)[0] ?? null
}

function scheduleSave() {
  if (saveTimer) clearTimeout(saveTimer)
  saveTimer = setTimeout(saveToDisk, 800)
}

export function saveToDisk(): void {
  if (!db || !dbPath) return
  try {
    const data = db.export()
    fs.writeFileSync(dbPath, Buffer.from(data))
  } catch (e) {
    console.error('[DB] Save error:', e)
  }
}

export function newId(): string {
  return require('crypto').randomUUID()
}
