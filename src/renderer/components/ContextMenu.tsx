import React, { useEffect, useRef } from 'react'

export interface MenuItem {
  label: string
  icon?: string
  shortcut?: string
  onClick: () => void
  danger?: boolean
  disabled?: boolean
  separator?: never
}
export interface Separator { separator: true; label?: never; onClick?: never }
export type MenuEntry = MenuItem | Separator

interface Props {
  x: number
  y: number
  items: MenuEntry[]
  onClose: () => void
}

export default function ContextMenu({ x, y, items, onClose }: Props) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose()
    }
    const keyHandler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    setTimeout(() => {
      document.addEventListener('mousedown', handler)
      document.addEventListener('keydown', keyHandler)
    }, 0)
    return () => {
      document.removeEventListener('mousedown', handler)
      document.removeEventListener('keydown', keyHandler)
    }
  }, [onClose])

  // Adjust position to stay in viewport
  const menuW = 200
  const menuH = items.length * 32
  const adjustedX = x + menuW > window.innerWidth ? x - menuW : x
  const adjustedY = y + menuH > window.innerHeight ? y - menuH : y

  return (
    <div
      ref={ref}
      className="ctx-menu"
      style={{ left: adjustedX, top: adjustedY }}
      onContextMenu={e => e.preventDefault()}
    >
      {items.map((item, i) => {
        if ('separator' in item) {
          return <div key={i} className="ctx-sep" />
        }
        return (
          <div
            key={i}
            className={`ctx-item${item.danger ? ' danger' : ''}${item.disabled ? ' disabled' : ''}`}
            style={item.disabled ? { opacity: 0.4, pointerEvents: 'none' } : undefined}
            onClick={() => { if (!item.disabled) { item.onClick(); onClose() } }}
          >
            {item.icon && <span className="ctx-item-icon">{item.icon}</span>}
            <span style={{ flex: 1 }}>{item.label}</span>
            {item.shortcut && <span className="ctx-item-shortcut">{item.shortcut}</span>}
          </div>
        )
      })}
    </div>
  )
}
