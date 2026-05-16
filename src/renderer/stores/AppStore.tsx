import React, { createContext, useContext, useReducer, useCallback } from 'react'
import { FileEntry, Tag, Toast, ToastType } from '../types'

interface AppState {
  currentPath: string
  entries: FileEntry[]
  selectedPaths: Set<string>
  watchedPaths: string[]
  tags: Tag[]
  toasts: Toast[]
  canUndo: boolean
  canRedo: boolean
  isLoading: boolean
  sidebarWidth: number
  view: 'list' | 'grid'
  sortBy: 'name' | 'size' | 'mtime' | 'ext'
  sortDir: 'asc' | 'desc'
  activeTab: 'browser' | 'reorg' | 'search' | 'history'
  reorgPending: Array<{src: string; dest: string; name: string}>
}

type Action =
  | { type: 'SET_PATH'; path: string }
  | { type: 'SET_ENTRIES'; entries: FileEntry[] }
  | { type: 'SET_LOADING'; loading: boolean }
  | { type: 'SELECT'; path: string; multi?: boolean; range?: boolean }
  | { type: 'SELECT_ALL' }
  | { type: 'CLEAR_SELECTION' }
  | { type: 'SET_WATCHED'; paths: string[] }
  | { type: 'SET_TAGS'; tags: Tag[] }
  | { type: 'ADD_TOAST'; toast: Toast }
  | { type: 'REMOVE_TOAST'; id: string }
  | { type: 'SET_CAN_UNDO'; can: boolean }
  | { type: 'SET_CAN_REDO'; can: boolean }
  | { type: 'SET_VIEW'; view: 'list' | 'grid' }
  | { type: 'SET_SORT'; by: AppState['sortBy']; dir: AppState['sortDir'] }
  | { type: 'SET_TAB'; tab: AppState['activeTab'] }
  | { type: 'ADD_REORG'; item: {src: string; dest: string; name: string} }
  | { type: 'REMOVE_REORG'; src: string }
  | { type: 'CLEAR_REORG' }
  | { type: 'REFRESH_ENTRY'; entry: FileEntry }
  | { type: 'REMOVE_ENTRY'; path: string }

function reducer(state: AppState, action: Action): AppState {
  switch (action.type) {
    case 'SET_PATH':
      return { ...state, currentPath: action.path, selectedPaths: new Set(), entries: [] }
    case 'SET_ENTRIES':
      return { ...state, entries: action.entries }
    case 'SET_LOADING':
      return { ...state, isLoading: action.loading }
    case 'SELECT': {
      const s = new Set(state.selectedPaths)
      if (action.multi) {
        s.has(action.path) ? s.delete(action.path) : s.add(action.path)
      } else {
        s.clear(); s.add(action.path)
      }
      return { ...state, selectedPaths: s }
    }
    case 'SELECT_ALL':
      return { ...state, selectedPaths: new Set(state.entries.map(e => e.path)) }
    case 'CLEAR_SELECTION':
      return { ...state, selectedPaths: new Set() }
    case 'SET_WATCHED':
      return { ...state, watchedPaths: action.paths }
    case 'SET_TAGS':
      return { ...state, tags: action.tags }
    case 'ADD_TOAST':
      return { ...state, toasts: [...state.toasts, action.toast] }
    case 'REMOVE_TOAST':
      return { ...state, toasts: state.toasts.filter(t => t.id !== action.id) }
    case 'SET_CAN_UNDO':
      return { ...state, canUndo: action.can }
    case 'SET_CAN_REDO':
      return { ...state, canRedo: action.can }
    case 'SET_VIEW':
      return { ...state, view: action.view }
    case 'SET_SORT':
      return { ...state, sortBy: action.by, sortDir: action.dir }
    case 'SET_TAB':
      return { ...state, activeTab: action.tab }
    case 'ADD_REORG':
      if (state.reorgPending.some(r => r.src === action.item.src)) return state
      return { ...state, reorgPending: [...state.reorgPending, action.item] }
    case 'REMOVE_REORG':
      return { ...state, reorgPending: state.reorgPending.filter(r => r.src !== action.src) }
    case 'CLEAR_REORG':
      return { ...state, reorgPending: [] }
    case 'REFRESH_ENTRY': {
      const idx = state.entries.findIndex(e => e.path === action.entry.path)
      if (idx === -1) return { ...state, entries: [action.entry, ...state.entries] }
      const next = [...state.entries]
      next[idx] = action.entry
      return { ...state, entries: next }
    }
    case 'REMOVE_ENTRY':
      return { ...state, entries: state.entries.filter(e => e.path !== action.path) }
    default:
      return state
  }
}

const initialState: AppState = {
  currentPath: '',
  entries: [],
  selectedPaths: new Set(),
  watchedPaths: [],
  tags: [],
  toasts: [],
  canUndo: false,
  canRedo: false,
  isLoading: false,
  sidebarWidth: 220,
  view: 'list',
  sortBy: 'name',
  sortDir: 'asc',
  activeTab: 'browser',
  reorgPending: [],
}

const AppContext = createContext<{
  state: AppState
  dispatch: React.Dispatch<Action>
  toast: (message: string, type?: ToastType) => void
  navigate: (path: string) => void
  refresh: () => void
} | null>(null)

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = useReducer(reducer, initialState)

  const toast = useCallback((message: string, type: ToastType = 'info') => {
    const id = Math.random().toString(36).slice(2)
    dispatch({ type: 'ADD_TOAST', toast: { id, message, type } })
    setTimeout(() => dispatch({ type: 'REMOVE_TOAST', id }), 3500)
  }, [])

  const navigate = useCallback((path: string) => {
    dispatch({ type: 'SET_PATH', path })
  }, [])

  const refresh = useCallback(() => {
    dispatch({ type: 'SET_ENTRIES', entries: [] })
    dispatch({ type: 'SET_LOADING', loading: true })
  }, [])

  return (
    <AppContext.Provider value={{ state, dispatch, toast, navigate, refresh }}>
      {children}
    </AppContext.Provider>
  )
}

export function useApp() {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error('useApp must be inside AppProvider')
  return ctx
}
