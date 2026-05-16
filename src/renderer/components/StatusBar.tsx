import React from 'react'
import { useApp } from '../stores/AppStore'

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`
  return `${(bytes / 1024 / 1024 / 1024).toFixed(2)} GB`
}

export default function StatusBar() {
  const { state } = useApp()

  const selectedArr = Array.from(state.selectedPaths)
  const selectedEntries = state.entries.filter(e => state.selectedPaths.has(e.path))
  const totalSize = selectedEntries.reduce((sum, e) => sum + e.size, 0)
  const allSize = state.entries.reduce((sum, e) => sum + e.size, 0)

  return (
    <div style={{
      height: 'var(--statusbar-h)',
      background: 'var(--bg-sidebar)',
      borderTop: '1px solid var(--border)',
      display: 'flex',
      alignItems: 'center',
      padding: '0 12px',
      gap: 16,
      fontSize: 11,
      color: 'var(--text-tertiary)',
      flexShrink: 0,
    }}>
      {/* Path */}
      {state.currentPath && (
        <span className="truncate" style={{ maxWidth: 300 }} title={state.currentPath}>
          {state.currentPath}
        </span>
      )}

      {state.currentPath && <span style={{ color: 'var(--border-mid)' }}>|</span>}

      {/* Item count */}
      {state.entries.length > 0 && (
        <span>
          {state.entries.length} item{state.entries.length !== 1 ? 's' : ''}
          {allSize > 0 && ` · ${formatSize(allSize)}`}
        </span>
      )}

      {/* Selection */}
      {selectedArr.length > 0 && (
        <>
          <span style={{ color: 'var(--border-mid)' }}>|</span>
          <span style={{ color: 'var(--accent)' }}>
            {selectedArr.length} selected
            {totalSize > 0 && ` · ${formatSize(totalSize)}`}
          </span>
        </>
      )}

      <div style={{ flex: 1 }} />

      {/* Watcher status */}
      {state.watchedPaths.length > 0 && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
          <span style={{
            width: 6, height: 6, borderRadius: '50%',
            background: 'var(--success)',
            boxShadow: '0 0 4px var(--success)',
          }} />
          <span>Watching {state.watchedPaths.length} path{state.watchedPaths.length !== 1 ? 's' : ''}</span>
        </div>
      )}

      {/* Loading indicator */}
      {state.isLoading && (
        <span style={{ color: 'var(--accent)', animation: 'pulse 1s infinite' }}>
          Indexing…
        </span>
      )}
    </div>
  )
}
