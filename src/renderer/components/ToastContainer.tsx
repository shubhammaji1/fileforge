import React from 'react'
import { useApp } from '../stores/AppStore'

const icons: Record<string, string> = {
  success: '✓',
  error:   '✕',
  info:    'ℹ',
}

const colors: Record<string, string> = {
  success: 'var(--success)',
  error:   'var(--danger)',
  info:    'var(--accent)',
}

export default function ToastContainer() {
  const { state, dispatch } = useApp()

  if (state.toasts.length === 0) return null

  return (
    <div className="toast-container">
      {state.toasts.map(t => (
        <div
          key={t.id}
          className={`toast ${t.type}`}
          onClick={() => dispatch({ type: 'REMOVE_TOAST', id: t.id })}
          style={{ cursor: 'pointer' }}
        >
          <span style={{ color: colors[t.type], fontWeight: 600, fontSize: 14, lineHeight: 1 }}>
            {icons[t.type]}
          </span>
          <span style={{ color: 'var(--text-primary)', fontSize: 12 }}>{t.message}</span>
        </div>
      ))}
    </div>
  )
}
