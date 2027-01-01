// Pictures for everything else a program can make: text art, printed words,
// tables of data, and objects that point to each other.
import { motion } from 'framer-motion'
import { useMemo } from 'react'
import { formatValue } from '../lang/interpreter'
import { Curve, Frame, Heap, isDict, ObjValue, Value } from '../lang/types'
import { ansi, bare } from '../python/terminal'

const clip = (s: string, n: number) => (s.length <= n ? s : s.slice(0, n - 1) + '…')

// Removes the empty rows around a text picture and the empty space on its left.
export function trimArt(text: string): string[] {
  const rows = text.replace(/\t/g, '    ').split('\n').map((r) => r.trimEnd())
  while (rows.length && !rows[0].trim()) rows.shift()
  while (rows.length && !rows[rows.length - 1].trim()) rows.pop()
  const pad = Math.min(...rows.filter((r) => r.trim()).map((r) => /^ */.exec(r)![0].length))
  return rows.map((r) => r.slice(pad))
}
const letters = (rows: string[]) => Math.max(1, ...rows.map((r) => bare(r).length))

// A picture made of letters, drawn row by row.
export function Art({ name, rows, hot }: { name?: string; rows: string[]; hot?: boolean }) {
  const size = Math.max(9, Math.min(26, 330 / rows.length, 760 / letters(rows)))
  return (
    <section className={`cx-card cx-art ${hot ? 'hot' : ''}`} data-var={name}>
      {name && <header><b>{name}</b></header>}
      <pre style={{ fontSize: size }}>
        {rows.map((r, i) => <span key={`${i}${r}`} style={{ '--i': i, '--h': 195 + (i / Math.max(1, rows.length - 1)) * 125 } as React.CSSProperties}><Ink line={r || ' '} />{'\n'}</span>)}
      </pre>
    </section>
  )
}

export function Ink({ line }: { line: string }) {
  return <>{ansi(line).map((p, i) => (p.color || p.bold || p.back ? <b key={i} className="ink" style={{ color: p.color, background: p.back, fontWeight: p.bold ? 800 : undefined }}>{p.text}</b> : p.text))}</>
}

// A program that only prints: the newest words stand in the middle, big.
export function Spotlight({ frames, index }: { frames: Frame[]; index: number }) {
  const frame = frames[index]
  // The last thing it printed, even when that was a few steps ago.
  let at = index
  while (at > 0 && !(frames[at].output.length > frames[at - 1].output.length && frames[at].output.slice(frames[at - 1].output.length).some((l) => bare(l).trim()))) at--
  const fresh = at > 0 ? frames[at].output.slice(frames[at - 1].output.length) : frame.output.slice(-1)
  const rows = fresh.length > 60 ? fresh.slice(-60) : fresh
  if (rows.length > 1 || /^\s{2,}/.test(rows[0] ?? '')) return <Art key={at} rows={trimArt(rows.join('\n'))} />
  const text = rows[0] ?? ''
  const older = frame.output.slice(Math.max(0, frame.output.length - 1 - 3), frame.output.length - 1)
  const size = Math.max(20, Math.min(72, 980 / Math.max(8, bare(text).length)))
  return (
    <div className="cx-spot">
      {older.map((l, i) => <p key={`${frame.output.length - older.length + i}`} style={{ '--o': 0.2 + i * 0.16 } as React.CSSProperties}>{clip(bare(l), 60) || ' '}</p>)}
      <motion.b key={`${frame.output.length}${text}`} style={{ fontSize: size }} initial={{ opacity: 0, y: 26, scale: 0.8 }} animate={{ opacity: 1, y: 0, scale: 1 }}><Ink line={text || ' '} /></motion.b>
    </div>
  )
}

// The first rows of a table of data (a pandas DataFrame).
export function DataTable({ name, value, hot }: { name: string; value: ObjValue; hot: boolean }) {
  const t = value.table!
  return (
    <section className={`cx-card cx-table ${hot ? 'hot' : ''}`} data-var={name}>
      <header><b>{name}</b><small>{value.text}</small></header>
      <table>
        <thead><tr><th />{t.cols.map((c, i) => <th key={i}>{clip(c, 16)}</th>)}</tr></thead>
        <tbody>{t.rows.map((r, i) => <tr key={`${i}${r.join()}`} style={{ '--i': i } as React.CSSProperties}>{r.map((c, j) => (j ? <td key={j}>{c}</td> : <th key={j}>{c}</th>))}</tr>)}</tbody>
      </table>
      {t.more > 0 && <small className="more">and {t.more} more rows</small>}
    </section>
  )
}

// ---- Objects that point to each other: linked lists, trees, friends ------------
type Ref = { ref: number; typeName: string }
type Entry = Heap[string]['entries'][number]
const isRef = (v: Entry[1]): v is Ref => typeof v === 'object' && v !== null && 'ref' in v
const BACK = /^(prev|previous|parent|back|up|father|owner)$/

interface Plan { order: Map<string, number>; kinds: Set<string>; tree: boolean }

// Looks at the whole run once, so every node keeps its place while links change.
export function planOf(frames: Frame[]): Plan | null {
  const order = new Map<string, number>()
  const kinds = new Set<string>()
  const branches = new Set<string>()
  let last: Heap | undefined
  const heaps: Heap[] = []
  for (const f of frames) if (f.heap && f.heap !== last) heaps.push((last = f.heap))
  if (!heaps.length) return null
  for (const h of heaps) for (const o of Object.values(h)) for (const [k, v] of o.entries) if (isRef(v) && v.typeName === o.typeName) { kinds.add(o.typeName); if (!BACK.test(k)) branches.add(k.replace(/\[\d+\]$/, '[]')) }
  if (!kinds.size) for (const h of heaps) for (const o of Object.values(h)) { kinds.add(o.typeName) }
  for (const h of heaps) for (const [id, o] of Object.entries(h)) if (kinds.has(o.typeName) && !order.has(id)) order.set(id, order.size)
  return { order, kinds, tree: branches.size > 1 || [...branches].some((b) => b.endsWith('[]')) }
}

export function Linked({ heap, plan, vars, hot }: { heap: Heap; plan: Plan; vars: Record<string, Value>; hot: string[] }) {
  const nodes = Object.entries(heap).filter(([, o]) => plan.kinds.has(o.typeName))
  const here = new Set(nodes.map(([id]) => id))
  const links = nodes.flatMap(([id, o]) => o.entries.filter((e): e is [string, Ref] => isRef(e[1])).filter(([k, v]) => here.has(String(v.ref)) && !(plan.tree && BACK.test(k))).map(([k, v]) => ({ from: id, to: String(v.ref), name: k })))
  const spot = useMemo(() => (plan.tree ? treeSpots(nodes.map(([id]) => id), links, plan) : rowSpots(nodes.map(([id]) => id), plan)), [heap, plan]) // eslint-disable-line react-hooks/exhaustive-deps
  // Names that stand for a node: variables, and fields like head or root.
  const tags = new Map<string, { text: string; hot: boolean }[]>()
  const tag = (id: string, text: string, isHot: boolean) => { if (here.has(id)) tags.set(id, [...(tags.get(id) ?? []), { text, hot: isHot }]) }
  for (const [n, v] of Object.entries(vars)) if (isDict(v) && v.id !== undefined) tag(String(v.id), n, hot.includes(n))
  for (const [id, o] of Object.entries(heap)) if (!here.has(id)) for (const [k, v] of o.entries) if (isRef(v)) tag(String(v.ref), k, false)
  const xs = [...spot.values()].map((p) => p[0]), ys = [...spot.values()].map((p) => p[1])
  const w = Math.max(320, Math.max(...xs) + 70), h = Math.max(...ys) + 74
  return (
    <section className="cx-card cx-linked">
      <svg viewBox={`0 0 ${w} ${h}`} style={{ maxHeight: h * 1.7 }}>
        <defs><marker id="cx-tip" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0 1L9 5L0 9z" /></marker></defs>
        {links.map((l) => {
          const a = spot.get(l.from)!, b = spot.get(l.to)!
          return <path key={`${l.from}${l.name}`} className={BACK.test(l.name) ? 'back' : ''} style={{ d: `path("${curve(a, b, plan.tree, BACK.test(l.name))}")` } as React.CSSProperties} d={curve(a, b, plan.tree, BACK.test(l.name))} markerEnd="url(#cx-tip)" />
        })}
        {nodes.map(([id, o]) => {
          const [x, y] = spot.get(id)!
          const plain = o.entries.filter(([, v]) => !isRef(v) && v !== null && !Array.isArray(v)) as [string, Value][]
          const [main, ...more] = plain
          const name = main ? (typeof main[1] === 'string' ? main[1] : formatValue(main[1])) : o.typeName
          const my = tags.get(id) ?? []
          return (
            <g key={id} className={`node ${my.length ? 'here' : ''}`} style={{ transform: `translate(${x}px, ${y}px)` }}>
              <circle r={24} />
              <text y={6} textAnchor="middle" style={{ fontSize: name.length > 4 ? 13 : 19 }}>{clip(name, 7)}</text>
              {my.length > 0 && <text className="tag" y={-32} textAnchor="middle">{my.slice(0, 3).map((t, i) => <tspan key={t.text} className={t.hot ? 'hot' : ''}>{i ? ', ' : ''}{t.text}</tspan>)}</text>}
              {more.length > 0 && <text className="more" y={41} textAnchor="middle">{clip(more.slice(0, 2).map(([k, v]) => `${k} ${typeof v === 'string' ? v : formatValue(v)}`).join(' · '), 20)}</text>}
            </g>
          )
        })}
      </svg>
    </section>
  )
}

type Spot = [number, number]
function rowSpots(ids: string[], plan: Plan): Map<string, Spot> {
  const per = plan.order.size > 9 ? Math.min(9, Math.ceil(Math.sqrt(plan.order.size * 2.6))) : 9
  return new Map(ids.map((id) => { const i = plan.order.get(id) ?? 0; return [id, [46 + (i % per) * 104, 62 + Math.floor(i / per) * 118]] }))
}
function treeSpots(ids: string[], links: { from: string; to: string; name: string }[], plan: Plan): Map<string, Spot> {
  const kids = new Map<string, { to: string; name: string }[]>()
  const under = new Set<string>()
  for (const l of links) if (!under.has(l.to) && l.to !== l.from) { under.add(l.to); kids.set(l.from, [...(kids.get(l.from) ?? []), l]) }
  const out = new Map<string, Spot>()
  let next = 0
  const place = (id: string, depth: number): number => {
    if (out.has(id)) return out.get(id)![0]
    out.set(id, [0, 0]) // stops circles
    const mine = kids.get(id) ?? []
    let x: number
    const binary = mine.every((k) => /^(left|right|l|r)$/i.test(k.name))
    if (binary && mine.length) {
      const left = mine.find((k) => /^l/i.test(k.name)), right = mine.find((k) => /^r/i.test(k.name))
      if (left) place(left.to, depth + 1)
      x = next++
      if (right) place(right.to, depth + 1)
    } else if (mine.length) {
      const xs = mine.map((k) => place(k.to, depth + 1))
      x = (Math.min(...xs) + Math.max(...xs)) / 2
    } else x = next++
    out.set(id, [x, depth])
    return x
  }
  const sorted = [...ids].sort((a, b) => (plan.order.get(a) ?? 0) - (plan.order.get(b) ?? 0))
  for (const id of sorted) if (!under.has(id)) place(id, 0)
  for (const id of sorted) place(id, 0)
  return new Map([...out].map(([id, [x, d]]) => [id, [46 + x * 70, 54 + d * 92]]))
}
// An arrow from the edge of one circle to the edge of the other.
function curve([x1, y1]: Spot, [x2, y2]: Spot, tree: boolean, back: boolean): string {
  if (x1 === x2 && y1 === y2) return `M${x1 + 14},${y1 - 20} C${x1 + 44},${y1 - 64} ${x1 - 44},${y1 - 64} ${x1 - 14},${y1 - 22}`
  const far = !tree && y1 === y2 && (Math.abs(x2 - x1) > 110 || x2 < x1 || back)
  if (!far) {
    const n = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / n, uy = (y2 - y1) / n
    const a = [x1 + ux * 25, y1 + uy * 25], b = [x2 - ux * 29, y2 - uy * 29]
    return `M${a[0]},${a[1]} C${(a[0] * 2 + b[0]) / 3},${(a[1] * 2 + b[1]) / 3} ${(a[0] + b[0] * 2) / 3},${(a[1] + b[1] * 2) / 3} ${b[0]},${b[1]}`
  }
  const lift = Math.min(46, 20 + Math.abs(x2 - x1) * 0.12), s = Math.sign(x2 - x1)
  return `M${x1 + s * 16},${y1 + 18} C${x1 + s * 30},${y1 + 18 + lift} ${x2 - s * 34},${y2 + 18 + lift} ${x2 - s * 18},${y2 + 23}`
}

// The place to type an answer when a program asks something.
export function Answer({ onSend }: { onSend: (text: string) => void }) {
  return (
    <form className="cx-answer" onSubmit={(e) => { e.preventDefault(); onSend(String(new FormData(e.currentTarget).get('a') ?? '')) }}>
      <input name="a" autoFocus autoComplete="off" autoCapitalize="off" spellCheck={false} placeholder="Type your answer" aria-label="Your answer" />
      <button aria-label="Send" title="Send (Enter)"><svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3 11.2h11.2L9.6 6.6l2-2L20 12l-8.400 7.4-2-2 4.600-4.600H3z" /></svg></button>
    </form>
  )
}

// A program that learns: the loss goes down, the score goes up.
const INKS = ['#FF6AC6', '#2DD4BF', '#FBBF24']
// The whole story of the training, for the last picture: rounds inside rounds become one line.
export function whole(frames: Frame[]): Curve | undefined {
  const all = frames.filter((f) => f.curve)
  if (!all.length) return undefined
  if (new Set(all.map((f) => f.curve!.points[0].at + f.line * 1e7)).size === 1) return all[all.length - 1].curve
  const points: Curve['points'] = []
  let was = NaN
  for (const f of all) {
    const p = f.curve!.points[f.curve!.points.length - 1], main = Object.keys(p).find((k) => k !== 'at')!
    if (p[main] !== was) points.push({ ...p, at: points.length + 1 })
    was = p[main]
  }
  return points.length > 1 ? { points, total: points.length } : all[all.length - 1].curve
}

export function Learning({ curve }: { curve: Curve }) {
  const { points, total } = curve, now = points[points.length - 1]
  const names = Object.keys(now).filter((k) => k !== 'at').slice(0, 3)
  const W = 760, H = 250, far = Math.max(total, now.at, 2)
  const x = (at: number) => 10 + ((at - 1) / (far - 1)) * (W - 20)
  return (
    <section className="cx-card cx-learning">
      <header>{names.map((n, i) => <span key={n} style={{ '--c': INKS[i] } as React.CSSProperties}><b>{n.replace(/_/g, ' ')}</b><em>{formatValue(Number(now[n].toPrecision(4)))}</em></span>)}</header>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={names.map((n) => `${n} is ${now[n]}`).join(', ')}>
        {[0.25, 0.5, 0.75].map((y) => <line key={y} x1="10" x2={W - 10} y1={H * y} y2={H * y} />)}
        {names.map((n, i) => {
          const all = points.map((p) => p[n]).filter((v) => v !== undefined), low = Math.min(0, ...all), high = Math.max(...all, low + 1e-9)
          const y = (v: number) => H - 14 - ((v - low) / (high - low)) * (H - 34)
          const spots = points.filter((p) => p[n] !== undefined).map((p) => [x(p.at), y(p[n])])
          const d = 'M' + spots.map((s) => s.map((v) => v.toFixed(1)).join(' ')).join('L'), end = spots[spots.length - 1]
          return <g key={n} style={{ color: INKS[i] }}>{i === 0 && spots.length > 1 && <path className="under" d={`${d}L${end[0].toFixed(1)} ${H}L${spots[0][0].toFixed(1)} ${H}Z`} />}<path d={d} /><circle cx={end[0]} cy={end[1]} r="7" /></g>
        })}
      </svg>
    </section>
  )
}
