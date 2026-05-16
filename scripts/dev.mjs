/**
 * scripts/dev.mjs
 * Reliable Windows-compatible dev launcher:
 * 1. Compile TypeScript main process
 * 2. Start Vite (renderer only)  
 * 3. Launch Electron (which loads localhost:5173)
 */

import { execSync, exec } from 'child_process'
import { existsSync, mkdirSync } from 'fs'
import { resolve, join } from 'path'
import { fileURLToPath } from 'url'

const __dirname = fileURLToPath(new URL('.', import.meta.url))
const ROOT = resolve(__dirname, '..')
const DIST = join(ROOT, 'dist-electron')

if (!existsSync(DIST)) mkdirSync(DIST, { recursive: true })

// ── Step 1: Compile main process ─────────────────────────────────────
console.log('[dev] Compiling main process...')
try {
  execSync('npx tsc --project tsconfig.node.json', {
    cwd: ROOT, stdio: 'inherit', shell: true
  })
  console.log('[dev] Compiled ✓')
} catch {
  console.error('[dev] Compile failed — fix errors above')
  process.exit(1)
}

// ── Step 2: Start Vite in background ────────────────────────────────
console.log('[dev] Starting Vite renderer...')
const vite = exec('npx vite --config vite.renderer.config.ts', {
  cwd: ROOT, shell: true
})

vite.stdout.on('data', d => process.stdout.write(d))
vite.stderr.on('data', d => process.stderr.write(d))

// ── Step 3: Wait for Vite, then launch Electron ──────────────────────
console.log('[dev] Waiting for Vite to be ready...')

async function waitForVite(url, maxWait = 30000) {
  const start = Date.now()
  while (Date.now() - start < maxWait) {
    try {
      // Use Node's built-in fetch (Node 18+)
      const res = await fetch(url, { signal: AbortSignal.timeout(1000) })
      if (res.ok || res.status < 500) return true
    } catch {}
    await new Promise(r => setTimeout(r, 500))
  }
  return false
}

const ready = await waitForVite('http://localhost:5173')
if (!ready) {
  console.error('[dev] Vite did not start in time')
  vite.kill()
  process.exit(1)
}

console.log('[dev] Vite ready — launching Electron...')

const electron = exec('npx electron .', {
  cwd: ROOT,
  shell: true,
  env: { ...process.env, NODE_ENV: 'development', ELECTRON_ENABLE_LOGGING: '1' }
})

electron.stdout.on('data', d => process.stdout.write(d))
electron.stderr.on('data', d => process.stderr.write(d))

electron.on('close', code => {
  console.log(`[dev] Electron closed (code ${code})`)
  vite.kill()
  process.exit(0)
})

vite.on('close', () => {
  console.log('[dev] Vite stopped')
  electron.kill()
  process.exit(0)
})

process.on('SIGINT', () => { vite.kill(); electron.kill(); process.exit(0) })
process.on('SIGTERM', () => { vite.kill(); electron.kill(); process.exit(0) })
