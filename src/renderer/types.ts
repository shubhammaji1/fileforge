export interface FileEntry {
  id: string | null
  name: string
  path: string
  isDirectory: boolean
  size: number
  mtime: number
  mode: number
  ext: string
  tags: Tag[]
}

export interface Tag {
  id: string
  name: string
  color_hex: string
  created_at: string
}

export interface WatchedPath {
  id: string
  path: string
  recursive: number
  added_at: string
}

export interface Operation {
  id: string
  type: 'MOVE' | 'RENAME' | 'DELETE' | 'DUPLICATE' | 'NEW_FOLDER' | 'BATCH_MOVE'
  payload: any
  inverse: any
  executedAt: number
  status: 'done' | 'undone' | 'failed'
  batchId?: string
}

export interface Snapshot {
  id: string
  label: string
  root_path: string
  archive_path: string
  size_bytes: number
  created_at: string
}

export interface SearchFilters {
  type?: 'file' | 'directory' | 'any'
  extension?: string
  minSize?: number
  maxSize?: number
  modifiedAfter?: number
  tagId?: string
}

export type ToastType = 'success' | 'error' | 'info'

export interface Toast {
  id: string
  message: string
  type: ToastType
}

// Extend Window with our Electron API
declare global {
  interface Window {
    fileforge?: {
      listDir: (path: string) => Promise<{ success: boolean; items?: FileEntry[]; error?: string }>
      stat: (path: string) => Promise<any>
      openDialog: () => Promise<string | null>
      reveal: (path: string) => Promise<void>
      open: (path: string) => Promise<void>

      watchAdd: (path: string, recursive: boolean) => Promise<any>
      watchRemove: (path: string) => Promise<void>
      watchList: () => Promise<WatchedPath[]>

      move: (src: string, dest: string) => Promise<any>
      rename: (path: string, newName: string) => Promise<any>
      delete: (path: string) => Promise<any>
      duplicate: (path: string) => Promise<any>
      newFolder: (parent: string, name: string) => Promise<any>
      undo: () => Promise<any>
      redo: () => Promise<any>
      history: () => Promise<Operation[]>
      batchMove: (moves: Array<{src: string; dest: string}>) => Promise<any>

      search: (query: string, filters: SearchFilters) => Promise<FileEntry[]>
      indexStats: () => Promise<any>

      listTags: () => Promise<Tag[]>
      createTag: (name: string, colorHex: string) => Promise<Tag>
      deleteTag: (tagId: string) => Promise<void>
      assignTag: (fileId: string, tagId: string) => Promise<void>
      removeTag: (fileId: string, tagId: string) => Promise<void>
      tagsForFile: (fileId: string) => Promise<Tag[]>

      createSnapshot: (rootPath: string, label: string) => Promise<any>
      listSnapshots: () => Promise<Snapshot[]>

      onFsChange: (cb: (event: any) => void) => () => void
    }
  }
}
