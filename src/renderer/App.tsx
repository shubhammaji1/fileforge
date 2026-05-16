import React, { useEffect, useCallback, Component } from 'react'
import { AppProvider, useApp } from './stores/AppStore'
import Titlebar from './components/Titlebar'
import Sidebar from './components/Sidebar'
import FileBrowser from './pages/FileBrowser'
import ReorgCanvas from './pages/ReorgCanvas'
import SearchPage from './pages/SearchPage'
import HistoryPage from './pages/HistoryPage'
import ToastContainer from './components/ToastContainer'
import StatusBar from './components/StatusBar'

// ── Error boundary so crashes show something useful ───────────────
class ErrorBoundary extends Component<{children: React.ReactNode}, {error: string | null}> {
  constructor(props: any) { super(props); this.state = { error: null } }
  static getDerivedStateFromError(e: Error) { return { error: e.message } }
  render() {
    if (this.state.error) {
      return (
        <div style={{ padding: 40, color: '#e84545', fontFamily: 'monospace', fontSize: 13 }}>
          <div style={{ marginBottom: 8, fontWeight: 600 }}>Runtime error</div>
          <pre style={{ whiteSpace: 'pre-wrap', color: '#a0a0a0' }}>{this.state.error}</pre>
          <button
            onClick={() => this.setState({ error: null })}
            style={{ marginTop: 16, padding: '6px 14px', cursor: 'pointer' }}
          >Dismiss</button>
        </div>
      )
    }
    return this.props.children
  }
}

// ── Check that the Electron preload bridge is available ───────────
function PreloadGate({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = React.useState(!!window.fileforge)

  useEffect(() => {
    if (window.fileforge) { setReady(true); return }
    // Poll up to 3 seconds in case preload takes a moment
    let attempts = 0
    const id = setInterval(() => {
      attempts++
      if (window.fileforge) { setReady(true); clearInterval(id) }
      else if (attempts > 30) {
        clearInterval(id)
        setReady(true) // let it through and show the error naturally
      }
    }, 100)
    return () => clearInterval(id)
  }, [])

  if (!ready) {
    return (
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        height: '100vh', flexDirection: 'column', gap: 12,
        background: '#0e0e0e', color: '#606060', fontSize: 13,
      }}>
        <div style={{ fontSize: 32 }}>⟳</div>
        <div>Starting FileForge…</div>
      </div>
    )
  }

  return <>{children}</>
}

function AppShell() {
  const { state, dispatch, toast } = useApp()

  useEffect(() => {
    if (!window.fileforge) return
    async function init() {
      const watched = await window.fileforge.watchList()
      dispatch({ type: 'SET_WATCHED', paths: watched.map((w: any) => w.path) })
      const tags = await window.fileforge.listTags()
      dispatch({ type: 'SET_TAGS', tags })
      if (watched.length > 0) {
        dispatch({ type: 'SET_PATH', path: watched[0].path })
      }
    }
    init().catch(console.error)
  }, [])

  useEffect(() => {
    if (!window.fileforge) return
    const unsub = window.fileforge.onFsChange((event: any) => {
      if (!state.currentPath) return
      if (event.path.startsWith(state.currentPath)) {
        dispatch({ type: 'SET_LOADING', loading: true })
      }
    })
    return unsub
  }, [state.currentPath])

  useEffect(() => {
    const handler = async (e: KeyboardEvent) => {
      if (!window.fileforge) return
      const mod = e.metaKey || e.ctrlKey
      if (mod && e.key === 'z' && !e.shiftKey) {
        e.preventDefault()
        const r = await window.fileforge.undo()
        if (r.success) toast(`Undone: ${r.data?.type}`, 'success')
        else toast(r.error || 'Nothing to undo', 'info')
      }
      if (mod && (e.key === 'y' || (e.key === 'z' && e.shiftKey))) {
        e.preventDefault()
        const r = await window.fileforge.redo()
        if (r.success) toast(`Redone: ${r.data?.type}`, 'success')
        else toast(r.error || 'Nothing to redo', 'info')
      }
      if (mod && e.key === 'f') { e.preventDefault(); dispatch({ type: 'SET_TAB', tab: 'search' }) }
      if (mod && e.key === 'a') { e.preventDefault(); dispatch({ type: 'SELECT_ALL' }) }
      if (e.key === 'Escape') dispatch({ type: 'CLEAR_SELECTION' })
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [toast])

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh' }}>
      <Titlebar />
      <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
        <Sidebar />
        <main style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', background: 'var(--bg-app)' }}>
          {state.activeTab === 'browser' && <FileBrowser />}
          {state.activeTab === 'reorg'   && <ReorgCanvas />}
          {state.activeTab === 'search'  && <SearchPage />}
          {state.activeTab === 'history' && <HistoryPage />}
        </main>
      </div>
      <StatusBar />
      <ToastContainer />
    </div>
  )
}

export default function App() {
  return (
    <ErrorBoundary>
      <PreloadGate>
        <AppProvider>
          <ErrorBoundary>
            <AppShell />
          </ErrorBoundary>
        </AppProvider>
      </PreloadGate>
    </ErrorBoundary>
  )
}
