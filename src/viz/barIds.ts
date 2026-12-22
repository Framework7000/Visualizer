// Gives every list item a lasting identity across frames, so when two values
// swap places the bars really slide past each other.
import { Frame, Value } from '../lang/types'

export type IdMap = Record<string, number[]>

export function trackIds(frames: Frame[]): IdMap[] {
  let nextId = 0
  const before = new Map<string, { values: Value[]; ids: number[] }>()
  return frames.map((f) => {
    const out: IdMap = {}
    for (const [name, v] of Object.entries(f.vars)) {
      if (!Array.isArray(v) || v.length > 80) continue
      const old = before.get(name)
      const ids = old ? match(old.values, old.ids, v, () => nextId++) : v.map(() => nextId++)
      out[name] = ids
      before.set(name, { values: v, ids })
    }
    return out
  })
}

const eq = (a: Value, b: Value) => a === b || (typeof a === 'object' && JSON.stringify(a) === JSON.stringify(b))

export function match(old: Value[], oldIds: number[], now: Value[], fresh: () => number): number[] {
  const ids: (number | null)[] = now.map(() => null)
  let start = 0
  while (start < Math.min(old.length, now.length) && eq(old[start], now[start])) ids[start] = oldIds[start++]
  let end = 0
  while (end < Math.min(old.length, now.length) - start && eq(old[old.length - 1 - end], now[now.length - 1 - end])) {
    ids[now.length - 1 - end] = oldIds[old.length - 1 - end]
    end++
  }
  if (start === now.length && start === old.length) return ids as number[]
  const free = new Set<number>()
  for (let i = start; i < old.length - end; i++) free.add(i)
  const claim = (i: number, from: number) => {
    ids[i] = oldIds[from]
    free.delete(from)
  }
  for (let i = start; i < now.length - end; i++) if (free.has(i) && eq(old[i], now[i])) claim(i, i)
  for (let i = start; i < now.length - end; i++) {
    if (ids[i] !== null) continue
    for (const from of free) if (eq(old[from], now[i])) { claim(i, from); break }
  }
  // Same length: a cell got a brand-new value, so it changes in place.
  if (old.length === now.length) for (let i = start; i < now.length - end; i++) if (ids[i] === null && free.has(i)) claim(i, i)
  return ids.map((id) => id ?? fresh())
}
