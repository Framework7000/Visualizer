// Which lessons this learner has watched to the end.
import { useSyncExternalStore } from 'react'
const KEY = 'gradenext:lessons'
const read = (): string[] => {
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? '[]'); return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [] } catch { return [] }
}
let seen = read()
const listeners = new Set<() => void>()
export function markWatched(id: string) {
  if (seen.includes(id)) return
  seen = [...seen, id]
  try { localStorage.setItem(KEY, JSON.stringify(seen)) } catch { /* private mode */ }
  listeners.forEach((f) => f())
}
export const useWatched = () => useSyncExternalStore((f) => { listeners.add(f); return () => listeners.delete(f) }, () => seen)
