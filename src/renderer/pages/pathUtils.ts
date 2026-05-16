// Browser-safe path utilities (no Node.js path module in renderer)
const path = {
  basename(p: string): string {
    return p.replace(/\\/g, '/').split('/').pop() || p
  },
  dirname(p: string): string {
    const normalized = p.replace(/\\/g, '/')
    const idx = normalized.lastIndexOf('/')
    if (idx <= 0) return '/'
    return normalized.slice(0, idx)
  },
  join(...parts: string[]): string {
    return parts
      .map(p => p.replace(/\\/g, '/'))
      .join('/')
      .replace(/\/+/g, '/')
  },
  extname(p: string): string {
    const base = path.basename(p)
    const dot = base.lastIndexOf('.')
    return dot > 0 ? base.slice(dot) : ''
  },
}

export default path
