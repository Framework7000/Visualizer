// Looks at a whole run once and decides how each list or dictionary is drawn,
// so a picture never changes kind half-way through.
import { DictValue, Frame, isDict, Value } from '../lang/types'

export type Shape = 'graph' | 'pegs' | 'dict' | 'grid' | 'shelves' | 'lights' | 'bars' | 'chips'
export interface Look { shape: Shape; most: number; top: number; low: number }

const isNum = (v: Value): v is number => typeof v === 'number'
const plain = (v: Value) => v !== null && typeof v !== 'object'

// Where an entry points: "B", ["B", "C"] or {"B": 95}. Null when it is not a link.
export function targets(d: DictValue, v: Value): { to: string; label?: string }[] | null {
  const keys = new Set(d.entries.map(([k]) => k))
  if (v === null) return []
  if (Array.isArray(v)) return v.every((x) => plain(x) && keys.has(String(x))) ? v.map((x) => ({ to: String(x) })) : null
  if (isDict(v)) return v.entries.every(([k, x]) => keys.has(k) && isNum(x)) ? v.entries.map(([k, x]) => ({ to: k, label: String(x) })) : null
  return keys.has(String(v)) ? [{ to: String(v) }] : null
}

const linked = (d: DictValue) => {
  if (d.typeName) return false
  const all = d.entries.map(([, v]) => targets(d, v))
  return all.every((t) => t !== null) && all.reduce((n, t) => n + t!.length, 0) >= 2
}

export function looks(frames: Frame[]): Record<string, Look> {
  const seen = new Map<string, Value[]>()
  for (const f of frames) for (const [n, v] of Object.entries(f.vars)) if (Array.isArray(v) || isDict(v)) {
    const all = seen.get(n)
    if (!all) seen.set(n, [v])
    else if (all[all.length - 1] !== v) all.push(v)
  }
  const out: Record<string, Look> = {}
  for (const [name, all] of seen) {
    const lists = all.filter(Array.isArray) as Value[][]
    const dicts = all.filter(isDict)
    const look: Look = { shape: 'chips', most: Math.max(0, ...lists.map((l) => l.length)), top: 1, low: 0 }
    if (dicts.length) {
      const big = dicts.filter((d) => d.entries.length >= 2)
      const last = dicts[dicts.length - 1]
      look.shape = last.entries.length >= 3 && last.entries.length <= 16 && linked(last) && big.every((d) => d.entries.every(([, v]) => targets(d, v))) ? 'graph'
        : last.entries.length <= 5 && dicts.every((d) => !d.typeName && d.entries.length >= 2 && d.entries.every(([, v]) => Array.isArray(v) && v.every((x, i) => isNum(x) && x > 0 && x < 9 && (i === 0 || x < (v[i - 1] as number))))) && dicts.some((d) => d.entries.some(([, v]) => (v as Value[]).length > 1)) ? 'pegs'
        : 'dict'
    } else {
      const items = lists.flat()
      if (items.length && items.every(Array.isArray)) {
        const cols = (items[0] as Value[]).length
        look.shape = cols > 0 && cols <= 14 && (items as Value[][]).every((r) => r.length === cols && r.every((x) => !Array.isArray(x))) ? 'grid' : 'shelves'
      } else if (look.most > 0 && items.every(isNum)) {
        const nums = items as number[]
        look.top = Math.max(0, ...nums) || 1
        look.low = Math.min(0, ...nums)
        look.shape = look.most > 5 && nums.every((x) => x === 0 || x === 1) ? 'lights' : look.most > 1 ? 'bars' : 'chips'
        if (/^(stack|queue)$/.test(name)) look.shape = 'chips'
      }
    }
    out[name] = look
  }
  return out
}
