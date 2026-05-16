import React, { useState, useEffect, useRef, useCallback } from 'react'
import { useApp } from '../stores/AppStore'
import { FileEntry, SearchFilters } from '../types'
import path from './pathUtils'

function formatSize(bytes: number): string {
  if (!bytes) return '—'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

function formatDate(ts: number): string {
  if (!ts) return '—'
  return new Date(ts).toLocaleDateString('en', { year: 'numeric', month: 'short', day: 'numeric' })
}

function fileIcon(ext: string, isDir: boolean): string {
  if (isDir) return '📁'
  const map: Record<string, string> = {
    pdf: '📄', doc: '📝', docx: '📝', txt: '📄', md: '📄',
    xls: '📊', xlsx: '📊', csv: '📊',
    jpg: '🖼', jpeg: '🖼', png: '🖼', gif: '🖼', webp: '🖼', svg: '🖼',
    mp4: '🎬', mov: '🎬', mp3: '🎵', wav: '🎵',
    zip: '🗜', gz: '🗜',
    js: '⚙', ts: '⚙', jsx: '⚙', tsx: '⚙', py: '⚙', rs: '⚙',
    json: '{}', html: '🌐', css: '🎨',
  }
  return map[ext.replace('.', '')] || '📄'
}

const SIZE_PRESETS = [
  { label: 'Any',    min: undefined, max: undefined },
  { label: '< 1 KB', min: undefined, max: 1024 },
  { label: '< 1 MB', min: undefined, max: 1024 * 1024 },
  { label: '> 1 MB', min: 1024 * 1024, max: undefined },
  { label: '> 10 MB',min: 10 * 1024 * 1024, max: undefined },
  { label: '> 100 MB',min: 100 * 1024 * 1024, max: undefined },
]

const DATE_PRESETS = [
  { label: 'Any',        after: undefined },
  { label: 'Today',      after: () => Date.now() - 86_400_000 },
  { label: 'This week',  after: () => Date.now() - 7 * 86_400_000 },
  { label: 'This month', after: () => Date.now() - 30 * 86_400_000 },
]

export default function SearchPage() {
  const { state, dispatch, toast } = useApp()
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<FileEntry[]>([])
  const [isSearching, setIsSearching] = useState(false)
  const [elapsed, setElapsed] = useState<number>(0)
  const [filters, setFilters] = useState<SearchFilters>({})
  const [activeTag, setActiveTag] = useState<string | null>(null)
  const [sizePreset, setSizePreset] = useState(0)
  const [datePreset, setDatePreset] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)

  // Focus on mount
  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  // Listen for tag filter events from Sidebar
  useEffect(() => {
    const handler = (e: any) => {
      setActiveTag(e.detail.tagId)
      setFilters(f => ({ ...f, tagId: e.detail.tagId }))
      doSearch(query, { ...filters, tagId: e.detail.tagId })
    }
    window.addEventListener('filter-by-tag', handler)
    return () => window.removeEventListener('filter-by-tag', handler)
  }, [query, filters])

  const doSearch = useCallback(async (q: string, f: SearchFilters) => {
    if (!q.trim() && !f.tagId) { setResults([]); return }
    if (!window.fileforge) return
    setIsSearching(true)
    const t0 = Date.now()
    try {
      const res = await window.fileforge.search(q, f)
      setElapsed(Date.now() - t0)
      setResults(res)
    } catch (e) {
      console.error('Search error:', e)
    } finally {
      setIsSearching(false)
    }
  }, [])

  // Debounce search
  const debounceRef = useRef<NodeJS.Timeout>()
  useEffect(() => {
    clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => doSearch(query, filters), 250)
    return () => clearTimeout(debounceRef.current)
  }, [query, filters, doSearch])

  const setType = (type: SearchFilters['type']) => setFilters(f => ({ ...f, type }))

  const setSizeFilter = (idx: number) => {
    setSizePreset(idx)
    const preset = SIZE_PRESETS[idx]
    setFilters(f => ({ ...f, minSize: preset.min, maxSize: preset.max }))
  }

  const setDateFilter = (idx: number) => {
    setDatePreset(idx)
    const preset = DATE_PRESETS[idx]
    setFilters(f => ({ ...f, modifiedAfter: typeof preset.after === 'function' ? preset.after() : undefined }))
  }

  const setTagFilter = (tagId: string | null) => {
    setActiveTag(tagId)
    setFilters(f => ({ ...f, tagId: tagId || undefined }))
  }

  const clearAll = () => {
    setQuery('')
    setFilters({})
    setActiveTag(null)
    setSizePreset(0)
    setDatePreset(0)
    setResults([])
    inputRef.current?.focus()
  }

  const reveal = (entry: FileEntry) => window.fileforge?.reveal(entry.path)
  const open = (entry: FileEntry) => window.fileforge?.open(entry.path)

  const navigateToDir = (entry: FileEntry) => {
    const dir = entry.isDirectory ? entry.path : path.dirname(entry.path)
    dispatch({ type: 'SET_PATH', path: dir })
    dispatch({ type: 'SET_TAB', tab: 'browser' })
  }

  const filterActive = filters.type || filters.minSize || filters.maxSize || filters.modifiedAfter || filters.tagId

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>

      {/* Search bar */}
      <div style={{
        borderBottom: '1px solid var(--border)',
        padding: '10px 14px 0',
        background: 'var(--bg-panel)',
        flexShrink: 0,
      }}>
        <div style={{
          display: 'flex', alignItems: 'center', gap: 8,
          background: 'var(--bg-input)', border: '1px solid var(--border-mid)',
          borderRadius: 'var(--radius-lg)', padding: '0 12px',
          marginBottom: 10, transition: 'border-color 0.15s',
        }}>
          <span style={{ color: 'var(--text-tertiary)', fontSize: 16 }}>⌕</span>
          <input
            ref={inputRef}
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Search files and folders…"
            style={{
              flex: 1, background: 'transparent', border: 'none', outline: 'none',
              color: 'var(--text-primary)', fontSize: 14, padding: '9px 0',
            }}
          />
          {(query || filterActive) && (
            <button
              className="btn-icon"
              onClick={clearAll}
              style={{ padding: '2px 6px', fontSize: 12 }}
            >✕ Clear</button>
          )}
          {isSearching && (
            <span style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>Searching…</span>
          )}
          {!isSearching && results.length > 0 && (
            <span style={{ fontSize: 11, color: 'var(--text-tertiary)', whiteSpace: 'nowrap' }}>
              {results.length} result{results.length !== 1 ? 's' : ''} · {elapsed}ms
            </span>
          )}
        </div>

        {/* Filter row */}
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', paddingBottom: 10 }}>

          {/* Type filter */}
          <FilterGroup label="Type">
            {(['any', 'file', 'directory'] as const).map(t => (
              <FilterPill
                key={t}
                label={t === 'any' ? 'All' : t === 'file' ? 'Files' : 'Folders'}
                active={(filters.type || 'any') === t}
                onClick={() => setType(t === 'any' ? undefined : t)}
              />
            ))}
          </FilterGroup>

          {/* Size filter */}
          <FilterGroup label="Size">
            {SIZE_PRESETS.map((p, i) => (
              <FilterPill key={i} label={p.label} active={sizePreset === i} onClick={() => setSizeFilter(i)} />
            ))}
          </FilterGroup>

          {/* Date filter */}
          <FilterGroup label="Modified">
            {DATE_PRESETS.map((p, i) => (
              <FilterPill key={i} label={p.label} active={datePreset === i} onClick={() => setDateFilter(i)} />
            ))}
          </FilterGroup>

          {/* Tag filter */}
          {state.tags.length > 0 && (
            <FilterGroup label="Tag">
              <FilterPill label="Any" active={!activeTag} onClick={() => setTagFilter(null)} />
              {state.tags.map(t => (
                <FilterPill
                  key={t.id}
                  label={t.name}
                  active={activeTag === t.id}
                  color={t.color_hex}
                  onClick={() => setTagFilter(activeTag === t.id ? null : t.id)}
                />
              ))}
            </FilterGroup>
          )}
        </div>
      </div>

      {/* Results */}
      <div style={{ flex: 1, overflow: 'auto' }}>
        {results.length === 0 && !isSearching && (query || filterActive) && (
          <div style={{
            display: 'flex', flexDirection: 'column', alignItems: 'center',
            justifyContent: 'center', height: '50%', gap: 8,
            color: 'var(--text-tertiary)', fontSize: 13,
          }}>
            <div style={{ fontSize: 36 }}>⌕</div>
            No results found
          </div>
        )}
        {results.length === 0 && !query && !filterActive && (
          <div style={{
            display: 'flex', flexDirection: 'column', alignItems: 'center',
            justifyContent: 'center', height: '50%', gap: 8,
            color: 'var(--text-tertiary)', fontSize: 13,
          }}>
            <div style={{ fontSize: 36 }}>⌕</div>
            <div>Start typing to search across all indexed files</div>
            <div style={{ fontSize: 11 }}>Searches file names, paths, and extensions using full-text index</div>
          </div>
        )}

        {results.length > 0 && (
          <table style={{ width: '100%', tableLayout: 'fixed' }}>
            <colgroup>
              <col style={{ width: '38%' }} />
              <col style={{ width: '32%' }} />
              <col style={{ width: '10%' }} />
              <col style={{ width: '12%' }} />
              <col />
            </colgroup>
            <thead style={{ position: 'sticky', top: 0 }}>
              <tr style={{ background: 'var(--bg-panel)', borderBottom: '1px solid var(--border)' }}>
                <th style={thStyle}>Name</th>
                <th style={thStyle}>Location</th>
                <th style={{ ...thStyle, textAlign: 'right' }}>Size</th>
                <th style={thStyle}>Modified</th>
                <th style={thStyle}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {results.map(entry => (
                <tr
                  key={entry.path}
                  style={{
                    borderBottom: '1px solid transparent',
                    cursor: 'pointer', transition: 'background 0.08s',
                  }}
                  onMouseEnter={e => (e.currentTarget as HTMLElement).style.background = 'var(--bg-hover)'}
                  onMouseLeave={e => (e.currentTarget as HTMLElement).style.background = 'transparent'}
                  onDoubleClick={() => open(entry)}
                >
                  <td style={{ padding: '7px 10px', display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontSize: 14, flexShrink: 0 }}>{fileIcon(entry.ext, entry.isDirectory)}</span>
                    <div style={{ flex: 1, overflow: 'hidden' }}>
                      <div style={{
                        overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                        color: entry.isDirectory ? 'var(--accent)' : 'var(--text-primary)', fontSize: 13,
                      }}>{entry.name}</div>
                      {entry.tags?.length > 0 && (
                        <div style={{ display: 'flex', gap: 3, marginTop: 2 }}>
                          {entry.tags.map(t => (
                            <span key={t.id} style={{
                              fontSize: 10, padding: '0 5px', borderRadius: 10,
                              background: t.color_hex + '22', color: t.color_hex,
                              border: `1px solid ${t.color_hex}44`,
                            }}>{t.name}</span>
                          ))}
                        </div>
                      )}
                    </div>
                  </td>
                  <td style={{ padding: '7px 10px', fontSize: 11, color: 'var(--text-tertiary)' }}>
                    <span
                      className="truncate"
                      style={{ display: 'block', cursor: 'pointer', color: 'var(--text-secondary)' }}
                      onClick={() => navigateToDir(entry)}
                      title={path.dirname(entry.path)}
                    >
                      {path.dirname(entry.path)}
                    </span>
                  </td>
                  <td style={{ padding: '7px 10px', textAlign: 'right', fontSize: 12, color: 'var(--text-secondary)' }}>
                    {formatSize(entry.size)}
                  </td>
                  <td style={{ padding: '7px 10px', fontSize: 12, color: 'var(--text-secondary)' }}>
                    {formatDate(entry.mtime)}
                  </td>
                  <td style={{ padding: '7px 10px' }}>
                    <div style={{ display: 'flex', gap: 4 }}>
                      <button
                        className="btn btn-ghost"
                        onClick={() => reveal(entry)}
                        style={{ fontSize: 11, padding: '2px 7px' }}
                      >Reveal</button>
                      <button
                        className="btn btn-ghost"
                        onClick={() => navigateToDir(entry)}
                        style={{ fontSize: 11, padding: '2px 7px' }}
                      >Browse</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}

const thStyle: React.CSSProperties = {
  padding: '6px 10px', textAlign: 'left',
  fontSize: 11, fontWeight: 500, color: 'var(--text-tertiary)',
}

function FilterGroup({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
      <span style={{ fontSize: 11, color: 'var(--text-tertiary)', whiteSpace: 'nowrap' }}>{label}</span>
      <div style={{ display: 'flex', gap: 3 }}>{children}</div>
    </div>
  )
}

function FilterPill({ label, active, onClick, color }: {
  label: string; active: boolean; onClick: () => void; color?: string
}) {
  return (
    <button
      onClick={onClick}
      style={{
        padding: '3px 9px', borderRadius: 20, fontSize: 11, cursor: 'pointer',
        border: active ? `1px solid ${color || 'var(--accent)'}` : '1px solid var(--border)',
        background: active ? (color ? color + '22' : 'var(--accent-dim)') : 'transparent',
        color: active ? (color || 'var(--accent)') : 'var(--text-secondary)',
        whiteSpace: 'nowrap', transition: 'all 0.1s',
      }}
    >
      {color && (
        <span style={{ display: 'inline-block', width: 6, height: 6, borderRadius: '50%', background: color, marginRight: 5, verticalAlign: 'middle' }} />
      )}
      {label}
    </button>
  )
}
