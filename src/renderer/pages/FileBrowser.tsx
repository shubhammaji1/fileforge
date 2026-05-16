import React, { useEffect, useState, useCallback, useRef } from 'react'
import { useApp } from '../stores/AppStore'
import { FileEntry } from '../types'
import ContextMenu, { MenuEntry } from '../components/ContextMenu'
import { RenameDialog, NewFolderDialog, ConfirmDialog } from '../components/Modals'
import path from './pathUtils'

type Modal = 'rename' | 'newFolder' | 'deleteConfirm' | null

function formatSize(bytes: number): string {
  if (!bytes) return '—'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`
  return `${(bytes / 1024 / 1024 / 1024).toFixed(2)} GB`
}

function formatDate(ts: number): string {
  if (!ts) return '—'
  const d = new Date(ts)
  const now = new Date()
  const diff = now.getTime() - d.getTime()
  if (diff < 60_000) return 'Just now'
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`
  if (diff < 86_400_000) return `${d.getHours()}:${String(d.getMinutes()).padStart(2,'0')}`
  if (d.getFullYear() === now.getFullYear()) return `${d.toLocaleDateString('en', { month: 'short', day: 'numeric' })}`
  return d.toLocaleDateString('en', { year: 'numeric', month: 'short', day: 'numeric' })
}

function fileIcon(entry: FileEntry): string {
  if (entry.isDirectory) return '📁'
  const ext = entry.ext.replace('.', '')
  const map: Record<string, string> = {
    pdf: '📄', doc: '📝', docx: '📝', txt: '📄', md: '📄',
    xls: '📊', xlsx: '📊', csv: '📊',
    ppt: '📊', pptx: '📊',
    jpg: '🖼', jpeg: '🖼', png: '🖼', gif: '🖼', webp: '🖼', svg: '🖼', heic: '🖼',
    mp4: '🎬', mov: '🎬', avi: '🎬', mkv: '🎬',
    mp3: '🎵', wav: '🎵', flac: '🎵', m4a: '🎵',
    zip: '🗜', gz: '🗜', tar: '🗜', rar: '🗜',
    js: '⚙', ts: '⚙', jsx: '⚙', tsx: '⚙', py: '⚙', rs: '⚙', go: '⚙',
    json: '{}', xml: '⚙', yaml: '⚙', yml: '⚙',
    html: '🌐', css: '🎨',
    exe: '⚙', dmg: '💿', pkg: '📦', deb: '📦', appimage: '📦',
    fig: '🎨', sketch: '🎨', psd: '🎨', ai: '🎨',
  }
  return map[ext] || '📄'
}

export default function FileBrowser() {
  const { state, dispatch, toast } = useApp()
  const [ctx, setCtx] = useState<{ x: number; y: number; entry: FileEntry | null } | null>(null)
  const [modal, setModal] = useState<Modal>(null)
  const [dragOver, setDragOver] = useState<string | null>(null)
  const containerRef = useRef<HTMLDivElement>(null)

  // Load directory entries whenever currentPath changes
  useEffect(() => {
    if (!state.currentPath || !window.fileforge) return
    dispatch({ type: 'SET_LOADING', loading: true })
    window.fileforge.listDir(state.currentPath).then(res => {
      dispatch({ type: 'SET_LOADING', loading: false })
      if (res.success && res.items) {
        dispatch({ type: 'SET_ENTRIES', entries: sortEntries(res.items, state.sortBy, state.sortDir) })
      } else {
        toast(res.error || 'Failed to list directory', 'error')
      }
    }).catch((e: any) => {
      dispatch({ type: 'SET_LOADING', loading: false })
      toast('Error reading directory: ' + e.message, 'error')
    })
  }, [state.currentPath, state.sortBy, state.sortDir])

  // Re-sort when sort changes (without re-fetching)
  const sortEntries = (entries: FileEntry[], by: string, dir: string) => {
    return [...entries].sort((a, b) => {
      if (a.isDirectory !== b.isDirectory) return a.isDirectory ? -1 : 1
      let cmp = 0
      if (by === 'name') cmp = a.name.localeCompare(b.name)
      else if (by === 'size') cmp = a.size - b.size
      else if (by === 'mtime') cmp = a.mtime - b.mtime
      else if (by === 'ext') cmp = a.ext.localeCompare(b.ext)
      return dir === 'asc' ? cmp : -cmp
    })
  }

  const navigate = (entry: FileEntry) => {
    if (entry.isDirectory) {
      dispatch({ type: 'SET_PATH', path: entry.path })
    } else {
      window.fileforge?.open(entry.path)
    }
  }

  const goUp = () => {
    const parent = path.dirname(state.currentPath)
    if (parent !== state.currentPath) dispatch({ type: 'SET_PATH', path: parent })
  }

  const handleSelect = (entry: FileEntry, e: React.MouseEvent) => {
    e.preventDefault()
    dispatch({ type: 'SELECT', path: entry.path, multi: e.metaKey || e.ctrlKey })
  }

  const handleRightClick = (e: React.MouseEvent, entry: FileEntry) => {
    e.preventDefault()
    if (!state.selectedPaths.has(entry.path)) {
      dispatch({ type: 'SELECT', path: entry.path })
    }
    setCtx({ x: e.clientX, y: e.clientY, entry })
  }

  const handleBgRightClick = (e: React.MouseEvent) => {
    e.preventDefault()
    if (e.target === e.currentTarget) {
      dispatch({ type: 'CLEAR_SELECTION' })
      setCtx({ x: e.clientX, y: e.clientY, entry: null })
    }
  }

  // File operation handlers
  const doRename = async (newName: string) => {
    if (!window.fileforge) return
    const target = ctx?.entry || state.entries.find(e => state.selectedPaths.has(e.path))
    if (!target) return
    const r = await window.fileforge.rename(target.path, newName)
    if (r.success) {
      toast(`Renamed to "${newName}"`, 'success')
      refresh()
    } else toast(r.error || 'Rename failed', 'error')
  }

  const doDelete = async () => {
    if (!window.fileforge) return
    const targets = state.entries.filter(e => state.selectedPaths.has(e.path))
    for (const t of targets) {
      const r = await window.fileforge.delete(t.path)
      if (!r.success) { toast(`Failed to delete ${t.name}`, 'error'); return }
    }
    toast(`Deleted ${targets.length} item${targets.length > 1 ? 's' : ''}`, 'success')
    dispatch({ type: 'CLEAR_SELECTION' })
    refresh()
  }

  const doDuplicate = async (entry: FileEntry) => {
    if (!window.fileforge) return
    const r = await window.fileforge.duplicate(entry.path)
    if (r.success) { toast(`Duplicated: ${entry.name}`, 'success'); refresh() }
    else toast(r.error || 'Duplicate failed', 'error')
  }

  const doNewFolder = async (name: string) => {
    if (!window.fileforge) return
    const r = await window.fileforge.newFolder(state.currentPath, name)
    if (r.success) { toast(`Created folder: ${name}`, 'success'); refresh() }
    else toast(r.error || 'Failed to create folder', 'error')
  }

  const doReveal = (entry: FileEntry) => window.fileforge?.reveal(entry.path)

  const doAddToReorg = (entry: FileEntry) => {
    dispatch({ type: 'ADD_REORG', item: { src: entry.path, dest: '', name: entry.name } })
    toast(`Added "${entry.name}" to Reorg canvas`, 'info')
  }

  const refresh = () => dispatch({ type: 'SET_PATH', path: state.currentPath })

  // Drag and drop
  const handleDragStart = (e: React.DragEvent, entry: FileEntry) => {
    const targets = state.selectedPaths.has(entry.path)
      ? Array.from(state.selectedPaths)
      : [entry.path]
    e.dataTransfer.setData('application/fileforge', JSON.stringify(targets))
    e.dataTransfer.effectAllowed = 'move'
  }

  const handleDrop = async (e: React.DragEvent, destEntry: FileEntry) => {
    e.preventDefault()
    setDragOver(null)
    if (!destEntry.isDirectory || !window.fileforge) return
    const raw = e.dataTransfer.getData('application/fileforge')
    if (!raw) return
    const srcs: string[] = JSON.parse(raw)
    const moves = srcs
      .filter(s => s !== destEntry.path)
      .map(s => ({ src: s, dest: path.join(destEntry.path, path.basename(s)) }))
    if (moves.length === 0) return
    const r = await window.fileforge.batchMove(moves)
    if (r.success) {
      toast(`Moved ${r.data.succeeded} item${r.data.succeeded > 1 ? 's' : ''} to ${destEntry.name}`, 'success')
      refresh()
    } else toast(r.error || 'Move failed', 'error')
  }

  // Build context menu items
  const ctxItems: MenuEntry[] = ctx?.entry ? [
    { label: 'Open', icon: '↗', onClick: () => ctx.entry && navigate(ctx.entry) },
    { label: 'Reveal in Finder', icon: '⌕', onClick: () => ctx.entry && doReveal(ctx.entry), shortcut: '⌘⇧R' },
    { separator: true },
    { label: 'Rename', icon: '✎', onClick: () => setModal('rename'), shortcut: 'Return' },
    { label: 'Duplicate', icon: '⊞', onClick: () => ctx.entry && doDuplicate(ctx.entry), shortcut: '⌘D' },
    { label: 'Add to Reorg', icon: '⇄', onClick: () => ctx.entry && doAddToReorg(ctx.entry) },
    { separator: true },
    { label: `Delete${state.selectedPaths.size > 1 ? ` (${state.selectedPaths.size})` : ''}`, icon: '✕', onClick: () => setModal('deleteConfirm'), danger: true, shortcut: '⌦' },
  ] : [
    { label: 'New Folder', icon: '📁', onClick: () => setModal('newFolder'), shortcut: '⌘⇧N' },
    { label: 'Refresh', icon: '↺', onClick: refresh, shortcut: '⌘R' },
    { separator: true },
    { label: 'Select All', icon: '⊞', onClick: () => dispatch({ type: 'SELECT_ALL' }), shortcut: '⌘A' },
  ]

  // Breadcrumb segments
  const segments = state.currentPath ? state.currentPath.split('/').filter(Boolean) : []

  const sortCols = ['name', 'size', 'mtime', 'ext'] as const
  const sortLabels: Record<string, string> = { name: 'Name', size: 'Size', mtime: 'Modified', ext: 'Type' }

  if (!state.currentPath) {
    return (
      <div style={{
        flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center',
        justifyContent: 'center', gap: 12, color: 'var(--text-tertiary)',
      }}>
        <div style={{ fontSize: 48 }}>📂</div>
        <div style={{ fontSize: 15, color: 'var(--text-secondary)' }}>No folder selected</div>
        <button
          className="btn btn-accent"
          onClick={async () => {
            if (!window.fileforge) return
            const selected = await window.fileforge.openDialog()
            if (selected) {
              await window.fileforge.watchAdd(selected, true)
              const watched = await window.fileforge.watchList()
              dispatch({ type: 'SET_WATCHED', paths: watched.map((w: any) => w.path) })
              dispatch({ type: 'SET_PATH', path: selected })
            }
          }}
        >
          Open a Folder
        </button>
      </div>
    )
  }

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>

      {/* Toolbar */}
      <div style={{
        height: 'var(--toolbar-h)', borderBottom: '1px solid var(--border)',
        display: 'flex', alignItems: 'center', gap: 6, padding: '0 10px',
        background: 'var(--bg-panel)', flexShrink: 0,
      }}>
        <button className="btn btn-icon" onClick={goUp} title="Go up (⌘↑)">↑</button>
        <button className="btn btn-icon" onClick={refresh} title="Refresh (⌘R)">↺</button>

        {/* Breadcrumb */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 2, flex: 1, overflow: 'hidden', fontSize: 12 }}>
          {segments.map((seg, i) => {
            const segPath = '/' + segments.slice(0, i + 1).join('/')
            const isLast = i === segments.length - 1
            return (
              <React.Fragment key={segPath}>
                {i > 0 && <span style={{ color: 'var(--text-tertiary)', padding: '0 2px' }}>/</span>}
                <span
                  style={{
                    padding: '2px 5px', borderRadius: 4, cursor: isLast ? 'default' : 'pointer',
                    color: isLast ? 'var(--text-primary)' : 'var(--text-secondary)',
                    fontWeight: isLast ? 500 : 400, whiteSpace: 'nowrap',
                    maxWidth: isLast ? 200 : 80, overflow: 'hidden', textOverflow: 'ellipsis',
                  }}
                  onClick={() => !isLast && dispatch({ type: 'SET_PATH', path: segPath })}
                  onMouseEnter={e => { if (!isLast) (e.currentTarget as HTMLElement).style.background = 'var(--bg-hover)' }}
                  onMouseLeave={e => { if (!isLast) (e.currentTarget as HTMLElement).style.background = 'transparent' }}
                  title={segPath}
                >
                  {seg}
                </span>
              </React.Fragment>
            )
          })}
        </div>

        {/* View toggle */}
        <div style={{ display: 'flex', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', overflow: 'hidden' }}>
          {(['list', 'grid'] as const).map(v => (
            <button
              key={v}
              className="btn"
              onClick={() => dispatch({ type: 'SET_VIEW', view: v })}
              style={{
                padding: '3px 8px', fontSize: 11, borderRadius: 0,
                background: state.view === v ? 'var(--bg-active)' : 'transparent',
                color: state.view === v ? 'var(--text-primary)' : 'var(--text-tertiary)',
              }}
            >{v === 'list' ? '☰' : '⊞'}</button>
          ))}
        </div>

        {/* Undo/redo */}
        <button className="btn btn-icon" onClick={async () => {
          if (!window.fileforge) return
          const r = await window.fileforge.undo()
          if (r.success) { toast(`Undone: ${r.data?.type}`, 'success'); refresh() }
          else toast('Nothing to undo', 'info')
        }} title="Undo (⌘Z)">↩</button>

        <button className="btn btn-ghost" onClick={() => setModal('newFolder')} style={{ fontSize: 12 }}>
          + New Folder
        </button>
      </div>

      {/* File list */}
      <div
        ref={containerRef}
        style={{ flex: 1, overflow: 'auto' }}
        onContextMenu={handleBgRightClick}
        onClick={e => { if (e.target === e.currentTarget) dispatch({ type: 'CLEAR_SELECTION' }) }}
      >
        {state.view === 'list' ? (
          <table style={{ width: '100%', tableLayout: 'fixed' }}>
            <colgroup>
              <col style={{ width: '40%' }} />
              <col style={{ width: '12%' }} />
              <col style={{ width: '18%' }} />
              <col style={{ width: '10%' }} />
              <col />
            </colgroup>
            <thead style={{ position: 'sticky', top: 0, zIndex: 1 }}>
              <tr style={{ background: 'var(--bg-panel)', borderBottom: '1px solid var(--border)' }}>
                {sortCols.map(col => (
                  <th
                    key={col}
                    style={{
                      padding: '6px 10px', textAlign: col === 'size' ? 'right' : 'left',
                      fontSize: 11, fontWeight: 500, color: 'var(--text-tertiary)',
                      cursor: 'pointer', userSelect: 'none', whiteSpace: 'nowrap',
                    }}
                    onClick={() => {
                      if (state.sortBy === col) {
                        dispatch({ type: 'SET_SORT', by: col, dir: state.sortDir === 'asc' ? 'desc' : 'asc' })
                      } else {
                        dispatch({ type: 'SET_SORT', by: col, dir: 'asc' })
                      }
                    }}
                  >
                    {sortLabels[col]}
                    {state.sortBy === col && (
                      <span style={{ marginLeft: 4 }}>{state.sortDir === 'asc' ? '↑' : '↓'}</span>
                    )}
                  </th>
                ))}
                <th style={{ padding: '6px 10px', fontSize: 11, fontWeight: 500, color: 'var(--text-tertiary)' }}>
                  Tags
                </th>
              </tr>
            </thead>
            <tbody>
              {state.entries.map(entry => {
                const selected = state.selectedPaths.has(entry.path)
                const isDropTarget = dragOver === entry.path && entry.isDirectory
                return (
                  <tr
                    key={entry.path}
                    draggable
                    onDragStart={e => handleDragStart(e, entry)}
                    onDragOver={e => { if (entry.isDirectory) { e.preventDefault(); setDragOver(entry.path) } }}
                    onDragLeave={() => setDragOver(null)}
                    onDrop={e => handleDrop(e, entry)}
                    onClick={e => handleSelect(entry, e)}
                    onDoubleClick={() => navigate(entry)}
                    onContextMenu={e => handleRightClick(e, entry)}
                    style={{
                      background: isDropTarget ? 'var(--accent-dim)' : selected ? 'var(--bg-active)' : 'transparent',
                      cursor: 'pointer',
                      borderBottom: '1px solid transparent',
                      outline: isDropTarget ? '1px solid var(--accent-border)' : 'none',
                      transition: 'background 0.08s',
                    }}
                    onMouseEnter={e => { if (!selected) (e.currentTarget as HTMLElement).style.background = 'var(--bg-hover)' }}
                    onMouseLeave={e => { if (!selected) (e.currentTarget as HTMLElement).style.background = 'transparent' }}
                  >
                    <td style={{ padding: '6px 10px', display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span style={{ fontSize: 14, flexShrink: 0 }}>{fileIcon(entry)}</span>
                      <span style={{
                        overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                        color: entry.isDirectory ? 'var(--accent)' : 'var(--text-primary)', fontSize: 13,
                      }}>{entry.name}</span>
                    </td>
                    <td style={{ padding: '6px 10px', textAlign: 'right', color: 'var(--text-secondary)', fontSize: 12 }}>
                      {formatSize(entry.size)}
                    </td>
                    <td style={{ padding: '6px 10px', color: 'var(--text-secondary)', fontSize: 12 }}>
                      {formatDate(entry.mtime)}
                    </td>
                    <td style={{ padding: '6px 10px', color: 'var(--text-tertiary)', fontSize: 11, fontFamily: 'monospace' }}>
                      {entry.ext || (entry.isDirectory ? 'folder' : '—')}
                    </td>
                    <td style={{ padding: '6px 10px' }}>
                      <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                        {entry.tags?.map(tag => (
                          <span
                            key={tag.id}
                            className="badge"
                            style={{
                              background: tag.color_hex + '22',
                              color: tag.color_hex,
                              border: `1px solid ${tag.color_hex}44`,
                              fontSize: 10, padding: '1px 6px',
                            }}
                          >{tag.name}</span>
                        ))}
                      </div>
                    </td>
                  </tr>
                )
              })}
              {state.entries.length === 0 && !state.isLoading && (
                <tr>
                  <td colSpan={5} style={{ padding: 40, textAlign: 'center', color: 'var(--text-tertiary)', fontSize: 13 }}>
                    This folder is empty
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        ) : (
          /* Grid view */
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(110px, 1fr))',
            gap: 8, padding: 12,
          }}>
            {state.entries.map(entry => {
              const selected = state.selectedPaths.has(entry.path)
              const isDropTarget = dragOver === entry.path && entry.isDirectory
              return (
                <div
                  key={entry.path}
                  draggable
                  onDragStart={e => handleDragStart(e, entry)}
                  onDragOver={e => { if (entry.isDirectory) { e.preventDefault(); setDragOver(entry.path) } }}
                  onDragLeave={() => setDragOver(null)}
                  onDrop={e => handleDrop(e, entry)}
                  onClick={e => handleSelect(entry, e)}
                  onDoubleClick={() => navigate(entry)}
                  onContextMenu={e => handleRightClick(e, entry)}
                  style={{
                    display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6,
                    padding: '12px 8px', borderRadius: 'var(--radius-lg)',
                    background: isDropTarget ? 'var(--accent-dim)' : selected ? 'var(--bg-active)' : 'transparent',
                    border: `1px solid ${selected || isDropTarget ? 'var(--accent-border)' : 'transparent'}`,
                    cursor: 'pointer', textAlign: 'center', transition: 'background 0.08s',
                  }}
                  onMouseEnter={e => { if (!selected) (e.currentTarget as HTMLElement).style.background = 'var(--bg-hover)' }}
                  onMouseLeave={e => { if (!selected) (e.currentTarget as HTMLElement).style.background = 'transparent' }}
                >
                  <span style={{ fontSize: 32 }}>{fileIcon(entry)}</span>
                  <span style={{
                    fontSize: 11, lineHeight: 1.3,
                    color: entry.isDirectory ? 'var(--accent)' : 'var(--text-primary)',
                    maxWidth: 90, overflow: 'hidden', textOverflow: 'ellipsis',
                    display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical',
                  }}>{entry.name}</span>
                  {entry.tags?.length > 0 && (
                    <div style={{ display: 'flex', gap: 3, flexWrap: 'wrap', justifyContent: 'center' }}>
                      {entry.tags.slice(0, 2).map(t => (
                        <span key={t.id} style={{
                          width: 6, height: 6, borderRadius: '50%', background: t.color_hex,
                        }} />
                      ))}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Context menu */}
      {ctx && (
        <ContextMenu
          x={ctx.x} y={ctx.y}
          items={ctxItems}
          onClose={() => setCtx(null)}
        />
      )}

      {/* Modals */}
      {modal === 'rename' && ctx?.entry && (
        <RenameDialog
          currentName={ctx.entry.name}
          onConfirm={doRename}
          onClose={() => setModal(null)}
        />
      )}
      {modal === 'newFolder' && (
        <NewFolderDialog
          onConfirm={doNewFolder}
          onClose={() => setModal(null)}
        />
      )}
      {modal === 'deleteConfirm' && (
        <ConfirmDialog
          title="Delete"
          message={`Delete ${state.selectedPaths.size} item${state.selectedPaths.size > 1 ? 's' : ''}? They will be moved to .fileforge-trash and can be recovered via undo.`}
          confirmLabel="Delete"
          danger
          onConfirm={doDelete}
          onClose={() => setModal(null)}
        />
      )}
    </div>
  )
}
