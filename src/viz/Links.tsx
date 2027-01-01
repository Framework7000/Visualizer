// Dictionaries that point at themselves: linked lists, trees, maps and state
// machines, plus the Hanoi pegs.
import { useMemo } from 'react'
import { DictValue, Value } from '../lang/types'
import { targets } from './shapes'

type Spot = Record<string, [number, number]>
interface Edge { from: string; to: string; label?: string }

const edgesOf = (d: DictValue): Edge[] => d.entries.flatMap(([from, v]) => (targets(d, v) ?? []).map((t) => ({ from, ...t })))

function layout(d: DictValue): { at: Spot; w: number; h: number; ring?: boolean } {
  const names = d.entries.map(([k]) => k)
  const edges = edgesOf(d)
  const out = (n: string) => edges.filter((e) => e.from === n).map((e) => e.to)
  const parents = (n: string) => new Set(edges.filter((e) => e.to === n).map((e) => e.from)).size
  const wide = Math.max(92, ...names.map((n) => n.length * 12 + 30))
  const at: Spot = {}
  const roots = names.filter((n) => parents(n) === 0)

  // Everyone points at one other and nobody is first: a circle.
  if (roots.length === 0 && names.every((n) => out(n).length === 1)) {
    let n = names[0]
    names.forEach((_, i) => { const a = (i / names.length) * 2 * Math.PI - Math.PI / 2; at[n] = [170 + Math.cos(a) * 120, 100 + Math.sin(a) * 78]; n = out(n)[0] })
    return { at, w: 340, h: 215, ring: true }
  }
  // A chain: one row, following the arrows. Loose items wait below.
  if (names.every((n) => out(n).length <= 1 && parents(n) <= 2) && edges.length >= names.length - 2) {
    const start = roots.sort((a, b) => names.indexOf(a) - names.indexOf(b))[0] ?? names[0]
    let n: string | undefined = start
    let i = 0
    while (n !== undefined && !at[n]) { at[n] = [wide / 2 + i++ * wide, 34]; n = out(n)[0] }
    for (const loose of names) if (!at[loose]) at[loose] = [wide * 1.5, 104]
    return { at, w: wide * names.length, h: 142 }
  }
  // A tree: parents centred above their children.
  if (roots.length === 1 && names.every((n) => parents(n) <= 1)) {
    let leaf = 0
    let deep = 0
    const place = (n: string, depth: number): number => {
      deep = Math.max(deep, depth)
      const xs: number[] = out(n).map((k) => place(k, depth + 1))
      const x = xs.length ? (xs[0] + xs[xs.length - 1]) / 2 : leaf++
      at[n] = [wide / 2 + x * wide, 24 + depth * 76]
      return x
    }
    place(roots[0], 0)
    return { at, w: Math.max(1, leaf) * wide, h: deep * 76 + 58 }
  }
  // Any other map: columns by how many steps away a place is.
  const depth: Record<string, number> = { [roots[0] ?? names[0]]: 0 }
  const line = [roots[0] ?? names[0]]
  for (const n of line) for (const k of out(n)) if (!(k in depth)) { depth[k] = depth[n] + 1; line.push(k) }
  names.forEach((n) => { depth[n] ??= 0 })
  const cols = Math.max(...Object.values(depth)) + 1
  const tall = Math.max(...Array.from({ length: cols }, (_, c) => names.filter((n) => depth[n] === c).length))
  for (let c = 0; c < cols; c++) {
    const here = names.filter((n) => depth[n] === c)
    here.forEach((n, i) => { at[n] = [wide / 2 + c * (wide + 44), 30 + ((i + 0.5) * tall * 92) / here.length - 24] })
  }
  return { at, w: cols * wide + (cols - 1) * 44, h: tall * 92 + 12 }
}

export function Links({ name, dict, last, vars, step }: { name: string; dict: DictValue; last: DictValue; vars: Record<string, Value>; step: number }) {
  const final = useMemo(() => layout(last), [last])
  const chain = useMemo(() => final.h === 142 && !final.ring, [final])
  const now = chain ? layout(dict) : final
  const at = { ...final.at, ...now.at }
  const keys = new Set(dict.entries.map(([k]) => k))
  // Variables holding a place's name point at it; lists of names mark what is done.
  const here = new Map<string, string[]>()
  const done = new Set<string>()
  for (const [n, v] of Object.entries(vars)) {
    if (n === name || v === null) continue
    if (Array.isArray(v)) { if (/seen|visit|order|path|done/.test(n)) v.forEach((x) => done.add(String(x))) }
    else if (typeof v !== 'object' && typeof v !== 'boolean' && keys.has(String(v))) here.set(String(v), [...(here.get(String(v)) ?? []), n])
  }
  return (
    <section className="cx-card cx-links" data-var={name}>
      <header><b>{name}</b></header>
      <svg viewBox={`-10 -6 ${final.w + 20} ${final.h + 12}`} style={{ maxHeight: final.h * 1.5 }}>
        <defs><marker id="cx-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M1 1l8 4-8 4z" fill="context-stroke" /></marker></defs>
        {edgesOf(dict).map((e) => {
          const [x1, y1] = at[e.from]
          const [x2, y2] = at[e.to]
          const long = Math.hypot(x2 - x1, y2 - y1) || 1
          const [ux, uy] = [(x2 - x1) / long, (y2 - y1) / long]
          const gap = Math.abs(uy) > 0.5 ? (uy > 0 ? 44 : 18) : 20
          const end = Math.abs(uy) > 0.5 && uy < 0 ? 46 : 20
          const lit = here.has(e.from) && here.has(e.to)
          return (
            <g key={`${e.from}>${e.to}`} className={lit ? 'lit' : ''}>
              <path pathLength={1} d={`M${x1 + ux * gap},${y1 + uy * gap}L${x2 - ux * end},${y2 - uy * end}`} markerEnd="url(#cx-arrow)" />
              {e.label && <text className="far" x={(x1 + x2) / 2} y={(y1 + y2) / 2 - 8} textAnchor="middle">{e.label}</text>}
            </g>
          )
        })}
        {dict.entries.map(([k]) => (
          <g key={k} className={`spot ${here.has(k) ? 'here' : ''} ${done.has(k) ? 'done' : ''}`} style={{ transform: `translate(${at[k][0]}px, ${at[k][1]}px)` }}>
            {here.has(k) && <circle key={step} className="wave" r={11} />}
            <circle className="dot" r={11} />
            <text y={33} textAnchor="middle">{k}</text>
          </g>
        ))}
      </svg>
    </section>
  )
}

export function Pegs({ name, dict }: { name: string; dict: DictValue }) {
  const pegs = dict.entries.map(([k, v]) => [k, v as number[]] as const)
  const sizes = pegs.flatMap(([, v]) => v).sort((a, b) => a - b)
  const big = Math.max(3, ...sizes)
  const wide = 190
  const base = 26 + big * 24
  return (
    <section className="cx-card cx-pegs" data-var={name}>
      <header><b>{name}</b></header>
      <svg viewBox={`0 0 ${pegs.length * wide} ${base + 38}`} style={{ maxHeight: base * 2.2 }}>
        {pegs.map(([k], i) => <g key={k}><path d={`M${(i + 0.5) * wide} 14V${base}M${i * wide + 14} ${base}H${(i + 1) * wide - 14}`} /><text x={(i + 0.5) * wide} y={base + 28} textAnchor="middle">{k}</text></g>)}
        {sizes.map((s) => {
          const p = pegs.findIndex(([, v]) => v.includes(s))
          const w = 40 + (s / big) * 116
          return <rect key={s} x={-w / 2} y={-22} width={w} height={20} rx={10} fill={`hsl(${190 + (s * 130) / big} 88% 64%)`} style={{ transform: `translate(${(p + 0.5) * wide}px, ${base - pegs[p][1].indexOf(s) * 24}px)` }} />
        })}
      </svg>
    </section>
  )
}
