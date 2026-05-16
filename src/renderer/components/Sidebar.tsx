import React, { useState } from 'react'
import { useApp } from '../stores/AppStore'

export default function Sidebar() {
  const { state, dispatch, toast } = useApp()
  const [tagFilter, setTagFilter] = useState<string | null>(null)

  const addWatchPath = async () => {
    if (!window.fileforge) return
    const selected = await window.fileforge.openDialog()
    if (!selected) return
    const r = await window.fileforge.watchAdd(selected, true)
    if (r.success) {
      const watched = await window.fileforge.watchList()
      dispatch({ type: 'SET_WATCHED', paths: watched.map((w: any) => w.path) })
      dispatch({ type: 'SET_PATH', path: selected })
      dispatch({ type: 'SET_TAB', tab: 'browser' })
      toast(`Now watching: ${selected}`, 'success')
    }
  }

  const removeWatchPath = async (p: string, e: React.MouseEvent) => {
    e.stopPropagation()
    if (!window.fileforge) return
    await window.fileforge.watchRemove(p)
    const watched = await window.fileforge.watchList()
    dispatch({ type: 'SET_WATCHED', paths: watched.map((w: any) => w.path) })
    if (state.currentPath === p) dispatch({ type: 'SET_PATH', path: '' })
    toast('Removed watch path', 'info')
  }

  const navigateTo = (p: string) => {
    dispatch({ type: 'SET_PATH', path: p })
    dispatch({ type: 'SET_TAB', tab: 'browser' })
  }

  const filterByTag = (tagId: string) => {
    if (tagFilter === tagId) {
      setTagFilter(null)
    } else {
      setTagFilter(tagId)
      dispatch({ type: 'SET_TAB', tab: 'search' })
      // Dispatch tag filter event (picked up by SearchPage)
      window.dispatchEvent(new CustomEvent('filter-by-tag', { detail: { tagId } }))
    }
  }

  const sidebarItemStyle = (active: boolean): React.CSSProperties => ({
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    padding: '5px 10px',
    borderRadius: 'var(--radius-md)',
    cursor: 'pointer',
    color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
    background: active ? 'var(--bg-active)' : 'transparent',
    fontSize: 13,
    transition: 'background 0.1s, color 0.1s',
  })

  return (
    <aside style={{
      width: 'var(--sidebar-w)',
      background: 'var(--bg-sidebar)',
      borderRight: '1px solid var(--border)',
      display: 'flex',
      flexDirection: 'column',
      overflow: 'hidden',
      flexShrink: 0,
    }}>
      {/* Watched locations */}
      <div style={{ padding: '12px 8px 8px' }}>
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '2px 4px 6px',
        }}>
          <span style={{ fontSize: 10, fontWeight: 600, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
            Watched
          </span>
          <button
            className="btn-icon"
            onClick={addWatchPath}
            title="Add folder to watch"
            style={{ padding: 2, fontSize: 14, lineHeight: 1 }}
          >＋</button>
        </div>

        {state.watchedPaths.length === 0 ? (
          <button
            onClick={addWatchPath}
            style={{
              width: '100%', padding: '8px', borderRadius: 'var(--radius-md)',
              border: '1px dashed var(--border-mid)', color: 'var(--text-tertiary)',
              fontSize: 12, textAlign: 'center', cursor: 'pointer',
              background: 'transparent',
            }}
          >
            + Add folder
          </button>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
            {state.watchedPaths.map(p => {
              const name = p.split('/').pop() || p.split('\\').pop() || p
              const isActive = state.currentPath === p || state.currentPath.startsWith(p + '/')
              return (
                <div
                  key={p}
                  style={sidebarItemStyle(isActive)}
                  onClick={() => navigateTo(p)}
                  onMouseEnter={e => { if (!isActive) (e.currentTarget as HTMLElement).style.background = 'var(--bg-hover)' }}
                  onMouseLeave={e => { if (!isActive) (e.currentTarget as HTMLElement).style.background = 'transparent' }}
                >
                  <span style={{ fontSize: 13, flexShrink: 0 }}>📁</span>
                  <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: 12 }}>
                    {name}
                  </span>
                  <button
                    className="btn-icon"
                    onClick={(e) => removeWatchPath(p, e)}
                    style={{ padding: '1px 3px', fontSize: 11, opacity: 0, transition: 'opacity 0.1s', flexShrink: 0 }}
                    onMouseEnter={e => { (e.currentTarget as HTMLElement).style.opacity = '1' }}
                    onMouseLeave={e => { (e.currentTarget as HTMLElement).style.opacity = '0' }}
                    title="Remove watch"
                  >✕</button>
                </div>
              )
            })}
          </div>
        )}
      </div>

      <div className="divider" style={{ margin: '4px 0' }} />

      {/* Tags */}
      <div style={{ padding: '8px 8px', flex: 1, overflow: 'auto' }}>
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '2px 4px 6px',
        }}>
          <span style={{ fontSize: 10, fontWeight: 600, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
            Tags
          </span>
          <button
            className="btn-icon"
            title="Manage tags"
            style={{ padding: 2, fontSize: 14, lineHeight: 1 }}
            onClick={() => window.dispatchEvent(new CustomEvent('open-tag-manager'))}
          >⊞</button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
          {state.tags.map(tag => (
            <div
              key={tag.id}
              style={{
                ...sidebarItemStyle(tagFilter === tag.id),
                gap: 7,
              }}
              onClick={() => filterByTag(tag.id)}
              onMouseEnter={e => { if (tagFilter !== tag.id) (e.currentTarget as HTMLElement).style.background = 'var(--bg-hover)' }}
              onMouseLeave={e => { if (tagFilter !== tag.id) (e.currentTarget as HTMLElement).style.background = 'transparent' }}
            >
              <span style={{
                width: 8, height: 8, borderRadius: '50%',
                background: tag.color_hex, flexShrink: 0,
              }} />
              <span style={{ fontSize: 12, flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {tag.name}
              </span>
            </div>
          ))}
          {state.tags.length === 0 && (
            <span style={{ fontSize: 11, color: 'var(--text-tertiary)', padding: '4px 4px' }}>
              No tags yet
            </span>
          )}
        </div>
      </div>

      <div className="divider" style={{ margin: '4px 0' }} />

      {/* Quick stats */}
      <div style={{ padding: '8px 12px 12px', fontSize: 11, color: 'var(--text-tertiary)' }}>
        <IndexStats />
      </div>
    </aside>
  )
}

function IndexStats() {
  const [stats, setStats] = React.useState<any>(null)

  React.useEffect(() => {
    if (!window.fileforge) return
    window.fileforge.indexStats().then(setStats).catch(() => {})
    const interval = setInterval(() => {
      if (window.fileforge) window.fileforge.indexStats().then(setStats).catch(() => {})
    }, 10000)
    return () => clearInterval(interval)
  }, [])

  if (!stats) return null

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
        <span>Indexed</span>
        <span style={{ color: 'var(--text-secondary)' }}>{stats.total?.toLocaleString()}</span>
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
        <span>Operations</span>
        <span style={{ color: 'var(--text-secondary)' }}>{stats.ops}</span>
      </div>
    </div>
  )
}
