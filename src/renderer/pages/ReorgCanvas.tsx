import React, { useState, useEffect } from 'react'
import { useApp } from '../stores/AppStore'
import path from './pathUtils'

export default function ReorgCanvas() {
  const { state, dispatch, toast } = useApp()
  const [destFolders, setDestFolders] = useState<Array<{path: string; name: string}>>([])
  const [dragOverDest, setDragOverDest] = useState<string | null>(null)
  const [pendingDest, setPendingDest] = useState<Record<string, string>>({}) // src → dest dir
  const [isApplying, setIsApplying] = useState(false)
  const [snapshotTaken, setSnapshotTaken] = useState(false)

  // Load watched path subdirs as available destinations
  useEffect(() => {
    async function loadDests() {
      if (!window.fileforge) return
      const dirs: Array<{path: string; name: string}> = []
      for (const wp of state.watchedPaths) {
        const res = await window.fileforge.listDir(wp)
        if (res.success && res.items) {
          const subDirs = res.items
            .filter((i: any) => i.isDirectory)
            .map((i: any) => ({ path: i.path, name: i.name }))
          dirs.push({ path: wp, name: path.basename(wp) + ' (root)' })
          dirs.push(...subDirs)
        }
      }
      setDestFolders(dirs)
    }
    if (state.watchedPaths.length > 0) loadDests()
  }, [state.watchedPaths])

  const handleDragStart = (e: React.DragEvent, src: string) => {
    e.dataTransfer.setData('reorg-src', src)
    e.dataTransfer.effectAllowed = 'move'
  }

  const handleDropOnDest = (e: React.DragEvent, destPath: string) => {
    e.preventDefault()
    setDragOverDest(null)
    const src = e.dataTransfer.getData('reorg-src')
    if (!src || src === destPath) return
    setPendingDest(prev => ({ ...prev, [src]: destPath }))
  }

  const removeFromQueue = (src: string) => {
    dispatch({ type: 'REMOVE_REORG', src })
    setPendingDest(prev => {
      const next = { ...prev }
      delete next[src]
      return next
    })
  }

  const clearAll = () => {
    dispatch({ type: 'CLEAR_REORG' })
    setPendingDest({})
  }

  const addDestFolder = async () => {
    if (!window.fileforge) return
    const selected = await window.fileforge.openDialog()
    if (!selected) return
    const name = path.basename(selected)
    setDestFolders(prev => [...prev, { path: selected, name }])
  }

  const takeSnapshot = async () => {
    if (!window.fileforge || state.watchedPaths.length === 0) return
    const r = await window.fileforge.createSnapshot(state.watchedPaths[0], 'Before reorg ' + new Date().toLocaleString())
    if (r.success) {
      setSnapshotTaken(true)
      toast('Snapshot created — safe to proceed', 'success')
    } else toast('Snapshot failed: ' + r.error, 'error')
  }

  const applyAll = async () => {
    if (!window.fileforge) return
    const readyItems = state.reorgPending.filter(item => pendingDest[item.src])
    if (readyItems.length === 0) {
      toast('No items have a destination assigned', 'info')
      return
    }

    setIsApplying(true)
    const moves = readyItems.map(item => ({
      src: item.src,
      dest: path.join(pendingDest[item.src], item.name),
    }))

    const r = await window.fileforge.batchMove(moves)
    setIsApplying(false)

    if (r.success) {
      toast(`Moved ${r.data.succeeded} item${r.data.succeeded > 1 ? 's' : ''}`, 'success')
      dispatch({ type: 'CLEAR_REORG' })
      setPendingDest({})
    } else {
      toast(`${r.data.succeeded} succeeded, ${r.data.failed} failed`, 'error')
    }
  }

  const pendingCount = Object.keys(pendingDest).length
  const totalCount = state.reorgPending.length

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>

      {/* Toolbar */}
      <div style={{
        height: 'var(--toolbar-h)', borderBottom: '1px solid var(--border)',
        display: 'flex', alignItems: 'center', gap: 8, padding: '0 12px',
        background: 'var(--bg-panel)', flexShrink: 0,
      }}>
        <span style={{ fontWeight: 500, fontSize: 13 }}>Reorganisation Canvas</span>
        <div style={{ flex: 1 }} />

        {!snapshotTaken && totalCount > 0 && (
          <button className="btn btn-ghost" onClick={takeSnapshot} style={{ fontSize: 12, color: 'var(--warning)', borderColor: 'rgba(245,166,35,0.3)' }}>
            📸 Take Snapshot First
          </button>
        )}
        {snapshotTaken && (
          <span style={{ fontSize: 11, color: 'var(--success)', display: 'flex', alignItems: 'center', gap: 4 }}>
            ✓ Snapshot saved
          </span>
        )}

        {pendingCount > 0 && (
          <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
            {pendingCount}/{totalCount} ready
          </div>
        )}

        <button className="btn btn-ghost" onClick={clearAll} disabled={totalCount === 0} style={{ fontSize: 12 }}>
          Clear All
        </button>
        <button
          className="btn btn-accent"
          onClick={applyAll}
          disabled={pendingCount === 0 || isApplying}
          style={{ fontSize: 12 }}
        >
          {isApplying ? 'Moving…' : `Apply ${pendingCount > 0 ? pendingCount : ''} Move${pendingCount !== 1 ? 's' : ''} →`}
        </button>
      </div>

      <div style={{ flex: 1, display: 'grid', gridTemplateColumns: '1fr 1fr', overflow: 'hidden' }}>

        {/* Left: Source queue */}
        <div style={{
          borderRight: '1px solid var(--border)',
          display: 'flex', flexDirection: 'column', overflow: 'hidden',
        }}>
          <div style={{
            padding: '10px 14px', borderBottom: '1px solid var(--border)',
            fontSize: 11, fontWeight: 600, color: 'var(--text-tertiary)',
            textTransform: 'uppercase', letterSpacing: '0.06em',
            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          }}>
            <span>Queue — {totalCount} item{totalCount !== 1 ? 's' : ''}</span>
            <span style={{ fontWeight: 400, fontSize: 10 }}>Drag to a destination →</span>
          </div>

          <div style={{ flex: 1, overflow: 'auto', padding: 10 }}>
            {totalCount === 0 ? (
              <div style={{
                display: 'flex', flexDirection: 'column', alignItems: 'center',
                justifyContent: 'center', height: '100%', gap: 12,
                color: 'var(--text-tertiary)', fontSize: 13,
              }}>
                <div style={{ fontSize: 36 }}>⇄</div>
                <div>Right-click files in the browser and choose "Add to Reorg"</div>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {state.reorgPending.map(item => {
                  const assigned = pendingDest[item.src]
                  return (
                    <div
                      key={item.src}
                      draggable
                      onDragStart={e => handleDragStart(e, item.src)}
                      style={{
                        display: 'flex', alignItems: 'center', gap: 10,
                        padding: '8px 12px', borderRadius: 'var(--radius-lg)',
                        background: 'var(--bg-card)', border: '1px solid var(--border)',
                        cursor: 'grab', transition: 'border-color 0.1s',
                      }}
                    >
                      <span style={{ fontSize: 18, flexShrink: 0 }}>
                        {item.src.includes('.') ? '📄' : '📁'}
                      </span>
                      <div style={{ flex: 1, overflow: 'hidden' }}>
                        <div style={{ fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {item.name}
                        </div>
                        <div style={{ fontSize: 10, color: 'var(--text-tertiary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {path.dirname(item.src)}
                        </div>
                      </div>
                      {assigned && (
                        <div style={{
                          fontSize: 10, color: 'var(--success)', padding: '2px 6px',
                          background: 'var(--success-dim)', borderRadius: 'var(--radius-sm)',
                          whiteSpace: 'nowrap', maxWidth: 100,
                          overflow: 'hidden', textOverflow: 'ellipsis',
                        }} title={assigned}>
                          → {path.basename(assigned)}
                        </div>
                      )}
                      <button
                        className="btn-icon"
                        onClick={() => removeFromQueue(item.src)}
                        style={{ padding: '2px 4px', fontSize: 12, flexShrink: 0 }}
                        title="Remove from queue"
                      >✕</button>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right: Destination folders */}
        <div style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
          <div style={{
            padding: '10px 14px', borderBottom: '1px solid var(--border)',
            fontSize: 11, fontWeight: 600, color: 'var(--text-tertiary)',
            textTransform: 'uppercase', letterSpacing: '0.06em',
            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          }}>
            <span>Destinations</span>
            <button className="btn btn-icon" onClick={addDestFolder} style={{ fontSize: 12 }} title="Add folder">＋</button>
          </div>

          <div style={{ flex: 1, overflow: 'auto', padding: 10 }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))', gap: 8 }}>
              {destFolders.map(folder => {
                const isDragOver = dragOverDest === folder.path
                const assignedCount = Object.values(pendingDest).filter(d => d === folder.path).length
                return (
                  <div
                    key={folder.path}
                    onDragOver={e => { e.preventDefault(); setDragOverDest(folder.path) }}
                    onDragLeave={() => setDragOverDest(null)}
                    onDrop={e => handleDropOnDest(e, folder.path)}
                    style={{
                      display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8,
                      padding: '14px 10px', borderRadius: 'var(--radius-lg)',
                      border: `2px dashed ${isDragOver ? 'var(--accent)' : 'var(--border)'}`,
                      background: isDragOver ? 'var(--accent-dim)' : 'var(--bg-card)',
                      cursor: 'default', transition: 'border-color 0.1s, background 0.1s',
                      position: 'relative', textAlign: 'center',
                    }}
                  >
                    <span style={{ fontSize: 28 }}>📁</span>
                    <span style={{
                      fontSize: 11, lineHeight: 1.3,
                      overflow: 'hidden', textOverflow: 'ellipsis',
                      display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical',
                      color: 'var(--text-primary)', width: '100%',
                    }}>{folder.name}</span>
                    {assignedCount > 0 && (
                      <div style={{
                        position: 'absolute', top: 6, right: 6,
                        background: 'var(--accent)', color: '#fff',
                        fontSize: 10, fontWeight: 600, width: 18, height: 18,
                        borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
                      }}>{assignedCount}</div>
                    )}
                  </div>
                )
              })}
              {destFolders.length === 0 && (
                <div style={{
                  gridColumn: '1/-1', textAlign: 'center',
                  color: 'var(--text-tertiary)', fontSize: 13, padding: 40,
                }}>
                  Add a watched folder in the sidebar to see destinations here
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
