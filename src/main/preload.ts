// preload.ts — compiled to dist-electron/preload.js by tsc
// Runs in a Node.js context with access to Electron APIs
// Exposes a typed API to the renderer via contextBridge

const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('fileforge', {
  // File system
  listDir:    (dirPath: string) => ipcRenderer.invoke('fs:list-dir', dirPath),
  stat:       (filePath: string) => ipcRenderer.invoke('fs:stat', filePath),
  openDialog: () => ipcRenderer.invoke('fs:open-dialog'),
  reveal:     (filePath: string) => ipcRenderer.invoke('fs:reveal', filePath),
  open:       (filePath: string) => ipcRenderer.invoke('fs:open', filePath),

  // Watch paths
  watchAdd:    (watchPath: string, recursive: boolean) => ipcRenderer.invoke('watch:add', watchPath, recursive),
  watchRemove: (watchPath: string) => ipcRenderer.invoke('watch:remove', watchPath),
  watchList:   () => ipcRenderer.invoke('watch:list'),

  // File operations
  move:       (src: string, dest: string) => ipcRenderer.invoke('ops:move', src, dest),
  rename:     (filePath: string, newName: string) => ipcRenderer.invoke('ops:rename', filePath, newName),
  delete:     (filePath: string) => ipcRenderer.invoke('ops:delete', filePath),
  duplicate:  (filePath: string) => ipcRenderer.invoke('ops:duplicate', filePath),
  newFolder:  (parent: string, name: string) => ipcRenderer.invoke('ops:new-folder', parent, name),
  undo:       () => ipcRenderer.invoke('ops:undo'),
  redo:       () => ipcRenderer.invoke('ops:redo'),
  history:    () => ipcRenderer.invoke('ops:history'),
  batchMove:  (moves: Array<{src: string; dest: string}>) => ipcRenderer.invoke('ops:batch-move', moves),

  // Search
  search:     (query: string, filters: any) => ipcRenderer.invoke('index:search', query, filters),
  indexStats: () => ipcRenderer.invoke('index:stats'),

  // Tags
  listTags:   () => ipcRenderer.invoke('tags:list'),
  createTag:  (name: string, colorHex: string) => ipcRenderer.invoke('tags:create', name, colorHex),
  deleteTag:  (tagId: string) => ipcRenderer.invoke('tags:delete', tagId),
  assignTag:  (fileId: string, tagId: string) => ipcRenderer.invoke('tags:assign', fileId, tagId),
  removeTag:  (fileId: string, tagId: string) => ipcRenderer.invoke('tags:remove', fileId, tagId),
  tagsForFile:(fileId: string) => ipcRenderer.invoke('tags:for-file', fileId),

  // Snapshots
  createSnapshot: (rootPath: string, label: string) => ipcRenderer.invoke('snapshot:create', rootPath, label),
  listSnapshots:  () => ipcRenderer.invoke('snapshot:list'),

  // Real-time FS change events
  onFsChange: (callback: (event: any) => void) => {
    const handler = (_: any, event: any) => callback(event)
    ipcRenderer.on('fs:change', handler)
    // Return unsubscribe function
    return () => ipcRenderer.removeListener('fs:change', handler)
  },
})
