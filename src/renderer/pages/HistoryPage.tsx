import React, { useState, useEffect, useCallback } from 'react'
import { useApp } from '../stores/AppStore'
import { Operation, Snapshot } from '../types'
import path from './pathUtils'

const OP_COLORS: Record<string, string> = {
  MOVE:       'var(--accent)',
  RENAME:     'var(--warning)',
  DELETE:     'var(--danger)',
  DUPLICATE:  'var(--success)',
  NEW_FOLDER: 'var(--success)',
  BATCH_MOVE: 'var(--accent)',
}

const OP_ICONS: Record<string, string> = {
  MOVE:       '→',
  RENAME:     '✎',
  DELETE:     '✕',
  DUPLICATE:  '⊞',
  NEW_FOLDER: '📁',
  BATCH_MOVE: '⇄',
}

function formatRelTime(ts: number): string {
  const diff = Date.now() - ts
  if (diff < 60_000) return 'Just now'
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`
  return new Date(ts).toLocaleDateString('en', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}

function formatBytes(b: number): string {
  if (b < 1024) return `${b} B`
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`
  return `${(b / 1024 / 1024).toFixed(1)} MB`
}

function opDescription(op: Operation): string {
  const p = op.payload
  switch (op.type) {
    case 'MOVE':
      return `${path.basename(p.src)} → ${path.basename(path.dirname(p.dest))}/`
    case 'RENAME':
      return `${path.basename(p.src)} → ${p.newName}`
    case 'DELETE':
      return path.basename(p.src)
    case 'DUPLICATE':
      return `${path.basename(p.src)} → ${path.basename(p.dest)}`
    case 'NEW_FOLDER':
      return path.basename(p.folderPath)
    default:
      return JSON.stringify(p).slice(0, 60)
  }
}

export default function HistoryPage() {
  const { state, dispatch, toast } = useApp()
  const [ops, setOps] = useState<Operation[]>([])
  const [snapshots, setSnapshots] = useState<Snapshot[]>([])
  const [tab, setTab] = useState<'ops' | 'snapshots'>('ops')
  const [isCreatingSnapshot, setIsCreatingSnapshot] = useState(false)

  const loadOps = useCallback(async () => {
    if (!window.fileforge) return
    const h = await window.fileforge.history()
    setOps(h)
  }, [])

  const loadSnapshots = useCallback(async () => {
    if (!window.fileforge) return
    const s = await window.fileforge.listSnapshots()
    setSnapshots(s)
  }, [])

  useEffect(() => {
    loadOps()
    loadSnapshots()
  }, [])

  const doUndo = async () => {
    if (!window.fileforge) return
    const r = await window.fileforge.undo()
    if (r.success) {
      toast(`Undone: ${r.data?.type}`, 'success')
      loadOps()
    } else toast(r.error || 'Nothing to undo', 'info')
  }

  const doRedo = async () => {
    if (!window.fileforge) return
    const r = await window.fileforge.redo()
    if (r.success) {
      toast(`Redone: ${r.data?.type}`, 'success')
      loadOps()
    } else toast(r.error || 'Nothing to redo', 'info')
  }

  const createSnapshot = async () => {
    if (!window.fileforge) return
    if (state.watchedPaths.length === 0) {
      toast('No watched paths to snapshot', 'error')
      return
    }
    setIsCreatingSnapshot(true)
    const label = `Manual snapshot — ${new Date().toLocaleString()}`
    const r = await window.fileforge.createSnapshot(state.watchedPaths[0], label)
    setIsCreatingSnapshot(false)
    if (r.success) {
      toast('Snapshot created', 'success')
      loadSnapshots()
    } else toast(r.error || 'Snapshot failed', 'error')
  }

  // Group ops by day
  const grouped: Array<{ day: string; ops: Operation[] }> = []
  const dayMap: Record<string, Operation[]> = {}
  for (const op of ops) {
    const day = new Date(op.executedAt).toLocaleDateString('en', { weekday: 'long', month: 'long', day: 'numeric' })
    if (!dayMap[day]) { dayMap[day] = []; grouped.push({ day, ops: dayMap[day] }) }
    dayMap[day].push(op)
  }

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>

      {/* Toolbar */}
      <div style={{
        height: 'var(--toolbar-h)', borderBottom: '1px solid var(--border)',
        display: 'flex', alignItems: 'center', gap: 8, padding: '0 12px',
        background: 'var(--bg-panel)', flexShrink: 0,
      }}>
        {/* Tab pills */}
        <div style={{ display: 'flex', gap: 2, border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', overflow: 'hidden' }}>
          {([['ops', 'Operations'], ['snapshots', 'Snapshots']] as const).map(([id, label]) => (
            <button
              key={id}
              className="btn"
              onClick={() => setTab(id)}
              style={{
                padding: '3px 12px', fontSize: 12, borderRadius: 0,
                background: tab === id ? 'var(--bg-active)' : 'transparent',
                color: tab === id ? 'var(--text-primary)' : 'var(--text-tertiary)',
              }}
            >{label}</button>
          ))}
        </div>

        <div style={{ flex: 1 }} />

        {tab === 'ops' && (
          <>
            <button className="btn btn-ghost" onClick={doUndo} style={{ fontSize: 12 }}>↩ Undo</button>
            <button className="btn btn-ghost" onClick={doRedo} style={{ fontSize: 12 }}>↪ Redo</button>
            <button className="btn btn-ghost" onClick={loadOps} style={{ fontSize: 12 }}>↺ Refresh</button>
          </>
        )}
        {tab === 'snapshots' && (
          <button
            className="btn btn-accent"
            onClick={createSnapshot}
            disabled={isCreatingSnapshot}
            style={{ fontSize: 12 }}
          >
            {isCreatingSnapshot ? 'Creating…' : '+ New Snapshot'}
          </button>
        )}
      </div>

      {/* Content */}
      <div style={{ flex: 1, overflow: 'auto', padding: '0 0 20px' }}>

        {/* Operations tab */}
        {tab === 'ops' && (
          <div>
            {ops.length === 0 ? (
              <div style={{
                display: 'flex', flexDirection: 'column', alignItems: 'center',
                justifyContent: 'center', height: 300, gap: 8,
                color: 'var(--text-tertiary)', fontSize: 13,
              }}>
                <div style={{ fontSize: 36 }}>↺</div>
                No operations yet
              </div>
            ) : (
              grouped.map(({ day, ops: dayOps }) => (
                <div key={day}>
                  <div style={{
                    padding: '10px 14px 6px', fontSize: 11, fontWeight: 600,
                    color: 'var(--text-tertiary)', textTransform: 'uppercase',
                    letterSpacing: '0.06em', borderBottom: '1px solid var(--border)',
                    position: 'sticky', top: 0, background: 'var(--bg-app)', zIndex: 1,
                  }}>{day}</div>
                  {dayOps.map(op => (
                    <OperationRow key={op.id} op={op} onUndo={doUndo} />
                  ))}
                </div>
              ))
            )}
          </div>
        )}

        {/* Snapshots tab */}
        {tab === 'snapshots' && (
          <div style={{ padding: 14 }}>
            {snapshots.length === 0 ? (
              <div style={{
                display: 'flex', flexDirection: 'column', alignItems: 'center',
                justifyContent: 'center', height: 200, gap: 8,
                color: 'var(--text-tertiary)', fontSize: 13,
              }}>
                <div style={{ fontSize: 36 }}>📸</div>
                <div>No snapshots yet</div>
                <div style={{ fontSize: 11 }}>Snapshots are created automatically before batch operations, or manually here</div>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {snapshots.map(s => (
                  <div key={s.id} style={{
                    padding: '12px 14px', borderRadius: 'var(--radius-lg)',
                    background: 'var(--bg-card)', border: '1px solid var(--border)',
                    display: 'flex', alignItems: 'center', gap: 12,
                  }}>
                    <span style={{ fontSize: 24, flexShrink: 0 }}>📸</span>
                    <div style={{ flex: 1, overflow: 'hidden' }}>
                      <div style={{ fontSize: 13, fontWeight: 500, marginBottom: 3 }}>{s.label}</div>
                      <div style={{ fontSize: 11, color: 'var(--text-tertiary)', display: 'flex', gap: 10 }}>
                        <span>{s.root_path}</span>
                        <span>·</span>
                        <span>{formatBytes(s.size_bytes)}</span>
                        <span>·</span>
                        <span>{new Date(s.created_at).toLocaleString()}</span>
                      </div>
                    </div>
                    <button
                      className="btn btn-ghost"
                      style={{ fontSize: 11 }}
                      onClick={() => toast('Restore wizard coming in v1.1 — use the snapshot manifest at: ' + s.archive_path, 'info')}
                    >
                      Restore…
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

function OperationRow({ op, onUndo }: { op: Operation; onUndo: () => void }) {
  const color = OP_COLORS[op.type] || 'var(--text-secondary)'
  const icon = OP_ICONS[op.type] || '•'
  const isUndone = op.status === 'undone'

  return (
    <div style={{
      padding: '8px 14px', display: 'flex', alignItems: 'center', gap: 12,
      borderBottom: '1px solid var(--border)',
      opacity: isUndone ? 0.5 : 1,
      transition: 'background 0.08s',
    }}
    onMouseEnter={e => (e.currentTarget as HTMLElement).style.background = 'var(--bg-hover)'}
    onMouseLeave={e => (e.currentTarget as HTMLElement).style.background = 'transparent'}
    >
      {/* Op type badge */}
      <div style={{
        display: 'flex', alignItems: 'center', gap: 4,
        padding: '2px 8px', borderRadius: 20, fontSize: 11, fontWeight: 500,
        background: color + '15', color, border: `1px solid ${color}44`,
        whiteSpace: 'nowrap', flexShrink: 0,
      }}>
        <span>{icon}</span>
        <span>{op.type}</span>
      </div>

      {/* Description */}
      <div style={{ flex: 1, overflow: 'hidden' }}>
        <div style={{
          fontSize: 13,
          color: isUndone ? 'var(--text-tertiary)' : 'var(--text-primary)',
          overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
          textDecoration: isUndone ? 'line-through' : 'none',
        }}>
          {opDescription(op)}
        </div>
        {op.batchId && (
          <div style={{ fontSize: 10, color: 'var(--text-tertiary)', marginTop: 1 }}>
            Part of batch operation
          </div>
        )}
      </div>

      {/* Time */}
      <span style={{ fontSize: 11, color: 'var(--text-tertiary)', whiteSpace: 'nowrap', flexShrink: 0 }}>
        {formatRelTime(op.executedAt)}
      </span>

      {/* Status */}
      {isUndone ? (
        <span style={{ fontSize: 11, color: 'var(--text-tertiary)', padding: '2px 6px', background: 'var(--bg-active)', borderRadius: 4 }}>
          Undone
        </span>
      ) : (
        <span style={{
          fontSize: 11, color: 'var(--success)', padding: '2px 6px',
          background: 'var(--success-dim)', borderRadius: 4,
        }}>Done</span>
      )}
    </div>
  )
}
