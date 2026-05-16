# FileForge

Desktop file management — real-time watching, drag-and-drop reorganisation,
full-text search, tags, undo/redo, snapshots.

---

## Install & Run (Windows)

```batch
:: From inside the fileforge folder:
npm install
npm run dev
```

**First run takes ~15 seconds** — TypeScript compiles the main process, then Vite
starts and Electron launches automatically. A window will open. Click
**"Open a Folder"** to add your first watched directory.

---

## Upgrading from a previous version

```batch
rmdir /s /q node_modules
rmdir /s /q dist
rmdir /s /q dist-electron
npm install
npm run dev
```

---

## How the dev flow works

`npm run dev` runs `scripts/dev.mjs` which:

1. **Compiles** `src/main/*.ts` → `dist-electron/*.js` using `tsc`
   (this is why `dist-electron/main.js` and `dist-electron/preload.js` exist)
2. **Starts** the Vite dev server on `http://localhost:5173` (renderer / React UI)
3. **Launches** `electron .` once Vite signals it's ready
4. **Watches** `src/main/` — recompiles and restarts Electron on any change

The `"main": "dist-electron/main.js"` in `package.json` is what Electron loads.
The `preload.js` in the same folder creates `window.fileforge` in the renderer.

---

## Troubleshooting

| Error | Fix |
|-------|-----|
| `Cannot find module 'dist-electron/main.js'` | TypeScript compile failed — check terminal for errors |
| `window.fileforge is undefined` | `dist-electron/preload.js` missing — run `npm run dev` which compiles it |
| Port 5173 already in use | Change `server.port` in `vite.renderer.config.ts` |
| Electron opens then closes immediately | Check terminal for `[main]` error lines |
| `sql.js` errors | Delete `node_modules` and re-run `npm install` |

---

## Keyboard shortcuts

| Key | Action |
|-----|--------|
| `Ctrl+Z` | Undo |
| `Ctrl+Y` | Redo |
| `Ctrl+F` | Search |
| `Ctrl+A` | Select all |
| `Escape` | Clear selection |
| `Double-click` | Open file / enter folder |
| `Ctrl+Click` | Multi-select |
