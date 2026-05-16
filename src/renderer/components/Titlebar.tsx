import React from 'react'
import { useApp } from '../stores/AppStore'

const tabs = [
  { id: 'browser' as const, label: 'Files',   icon: '⌂' },
  { id: 'reorg'   as const, label: 'Reorg',   icon: '⇄' },
  { id: 'search'  as const, label: 'Search',  icon: '⌕' },
  { id: 'history' as const, label: 'History', icon: '↺' },
]

export default function Titlebar() {
  const { state, dispatch } = useApp()
  const isMac = navigator.platform.includes('Mac')

  return (
    <div style={{
      height: 'var(--titlebar-h)',
      background: 'var(--bg-sidebar)',
      borderBottom: '1px solid var(--border)',
      display: 'flex',
      alignItems: 'center',
      WebkitAppRegion: 'drag' as any,
      flexShrink: 0,
      paddingLeft: isMac ? 72 : 12,
      paddingRight: 12,
      gap: 4,
    }}>
      {/* App name */}
      <span style={{
        fontWeight: 700,
        fontSize: 13,
        color: 'var(--text-primary)',
        letterSpacing: '-0.3px',
        marginRight: 12,
        WebkitAppRegion: 'no-drag' as any,
      }}>
        FileForge
      </span>

      {/* Navigation tabs */}
      <div style={{
        display: 'flex',
        gap: 2,
        WebkitAppRegion: 'no-drag' as any,
      }}>
        {tabs.map(tab => (
          <button
            key={tab.id}
            className="btn"
            onClick={() => dispatch({ type: 'SET_TAB', tab: tab.id })}
            style={{
              height: 26,
              padding: '0 10px',
              fontSize: 12,
              borderRadius: 'var(--radius-md)',
              background: state.activeTab === tab.id ? 'var(--bg-active)' : 'transparent',
              color: state.activeTab === tab.id ? 'var(--text-primary)' : 'var(--text-tertiary)',
              gap: 5,
            }}
          >
            <span style={{ fontSize: 11 }}>{tab.icon}</span>
            {tab.label}
          </button>
        ))}
      </div>

      <div style={{ flex: 1 }} />

      {/* Reorg pending badge */}
      {state.reorgPending.length > 0 && (
        <div style={{
          WebkitAppRegion: 'no-drag' as any,
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          background: 'var(--warning-dim)',
          border: '1px solid rgba(245,166,35,0.3)',
          borderRadius: 'var(--radius-md)',
          padding: '2px 8px',
          fontSize: 11,
          color: 'var(--warning)',
          cursor: 'pointer',
        }} onClick={() => dispatch({ type: 'SET_TAB', tab: 'reorg' })}>
          ⚠ {state.reorgPending.length} pending move{state.reorgPending.length > 1 ? 's' : ''}
        </div>
      )}
    </div>
  )
}
