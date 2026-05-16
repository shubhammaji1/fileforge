import chokidar, { FSWatcher } from 'chokidar'

export interface FsEvent {
  type: 'add' | 'addDir' | 'change' | 'unlink' | 'unlinkDir'
  path: string
  timestamp: number
}

export class FileWatcher {
  private watcher: FSWatcher | null = null
  private callback: (event: FsEvent) => void
  private watchedPaths: Set<string> = new Set()
  private debounceTimers: Map<string, NodeJS.Timeout> = new Map()
  private readonly DEBOUNCE_MS = 150

  constructor(callback: (event: FsEvent) => void) {
    this.callback = callback
    this.initWatcher()
  }

  private initWatcher() {
    this.watcher = chokidar.watch([], {
      persistent: true,
      ignoreInitial: true,
      followSymlinks: false,
      depth: 20,
      ignored: [
        /(^|[/\\])\../, // dotfiles
        /node_modules/,
        /\.git/,
        /\$RECYCLE\.BIN/,
        /System Volume Information/,
      ],
      awaitWriteFinish: {
        stabilityThreshold: 200,
        pollInterval: 100,
      },
    })

    const emit = (type: FsEvent['type']) => (filePath: string) => {
      const key = `${type}:${filePath}`
      const existing = this.debounceTimers.get(key)
      if (existing) clearTimeout(existing)

      const timer = setTimeout(() => {
        this.debounceTimers.delete(key)
        this.callback({ type, path: filePath, timestamp: Date.now() })
      }, this.DEBOUNCE_MS)

      this.debounceTimers.set(key, timer)
    }

    this.watcher
      .on('add', emit('add'))
      .on('addDir', emit('addDir'))
      .on('change', emit('change'))
      .on('unlink', emit('unlink'))
      .on('unlinkDir', emit('unlinkDir'))
      .on('error', (err) => console.error('[Watcher] Error:', err))
  }

  addPath(watchPath: string, recursive: boolean = true) {
    if (!this.watchedPaths.has(watchPath)) {
      this.watchedPaths.add(watchPath)
      this.watcher?.add(watchPath)
      console.log(`[Watcher] Watching: ${watchPath}`)
    }
  }

  removePath(watchPath: string) {
    this.watchedPaths.delete(watchPath)
    this.watcher?.unwatch(watchPath)
    console.log(`[Watcher] Unwatched: ${watchPath}`)
  }

  getWatchedPaths(): string[] {
    return Array.from(this.watchedPaths)
  }

  close() {
    this.watcher?.close()
    this.debounceTimers.forEach(t => clearTimeout(t))
    this.debounceTimers.clear()
  }
}
