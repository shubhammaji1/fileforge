import React, { useState, useEffect, useRef } from 'react'

interface ModalProps {
  title: string
  onClose: () => void
  children: React.ReactNode
}

export function Modal({ title, onClose, children }: ModalProps) {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', handler)
    return () => document.removeEventListener('keydown', handler)
  }, [onClose])

  return (
    <div className="modal-backdrop" onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div className="modal">
        <div className="modal-title">{title}</div>
        {children}
      </div>
    </div>
  )
}

// ── Rename Dialog ────────────────────────────────────────────
interface RenameProps {
  currentName: string
  onConfirm: (newName: string) => void
  onClose: () => void
}
export function RenameDialog({ currentName, onConfirm, onClose }: RenameProps) {
  const [value, setValue] = useState(currentName)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    inputRef.current?.focus()
    // Select filename without extension
    const ext = currentName.lastIndexOf('.')
    inputRef.current?.setSelectionRange(0, ext > 0 ? ext : currentName.length)
  }, [])

  return (
    <Modal title="Rename" onClose={onClose}>
      <input
        ref={inputRef}
        className="input"
        value={value}
        onChange={e => setValue(e.target.value)}
        onKeyDown={e => {
          if (e.key === 'Enter' && value.trim()) { onConfirm(value.trim()); onClose() }
        }}
        style={{ marginBottom: 12 }}
      />
      <div className="modal-actions">
        <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
        <button
          className="btn btn-accent"
          disabled={!value.trim() || value === currentName}
          onClick={() => { onConfirm(value.trim()); onClose() }}
        >Rename</button>
      </div>
    </Modal>
  )
}

// ── New Folder Dialog ────────────────────────────────────────
interface NewFolderProps {
  onConfirm: (name: string) => void
  onClose: () => void
}
export function NewFolderDialog({ onConfirm, onClose }: NewFolderProps) {
  const [value, setValue] = useState('New Folder')
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    inputRef.current?.focus()
    inputRef.current?.select()
  }, [])

  return (
    <Modal title="New Folder" onClose={onClose}>
      <input
        ref={inputRef}
        className="input"
        value={value}
        onChange={e => setValue(e.target.value)}
        onKeyDown={e => {
          if (e.key === 'Enter' && value.trim()) { onConfirm(value.trim()); onClose() }
        }}
        style={{ marginBottom: 12 }}
      />
      <div className="modal-actions">
        <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
        <button
          className="btn btn-accent"
          disabled={!value.trim()}
          onClick={() => { onConfirm(value.trim()); onClose() }}
        >Create</button>
      </div>
    </Modal>
  )
}

// ── Confirm Dialog ────────────────────────────────────────────
interface ConfirmProps {
  title: string
  message: string
  confirmLabel?: string
  danger?: boolean
  onConfirm: () => void
  onClose: () => void
}
export function ConfirmDialog({ title, message, confirmLabel = 'Confirm', danger, onConfirm, onClose }: ConfirmProps) {
  return (
    <Modal title={title} onClose={onClose}>
      <p style={{ color: 'var(--text-secondary)', fontSize: 13, marginBottom: 16, lineHeight: 1.5 }}>
        {message}
      </p>
      <div className="modal-actions">
        <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
        <button
          className={`btn ${danger ? 'btn-danger' : 'btn-accent'}`}
          onClick={() => { onConfirm(); onClose() }}
        >{confirmLabel}</button>
      </div>
    </Modal>
  )
}
