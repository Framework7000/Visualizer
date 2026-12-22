// The pictures on the stage: bars, chips, grids, dictionaries, variables,
// the call tree and the turtle.
import { AnimatePresence, motion } from 'framer-motion'
import { useMemo } from 'react'
import { formatValue } from '../lang/interpreter'
import { Access, DictValue, Frame, TreeNode, TurtleState, Value } from '../lang/types'
import { layoutTree } from '../python/tree'

export interface Pointer { name: string; index: number; color: number }

const clip = (s: string, n: number) => (s.length <= n ? s : s.slice(0, n - 1) + '…')
export const shown = (v: Value, n = 60) => clip(typeof v === 'string' ? v.replace(/^(DataFrame|Series|ndarray): /, '') : formatValue(v), n)

function touch(accesses: Access[], name: string, i: number): string {
  const kinds = accesses.filter((a) => a.name === name && a.index === i).map((a) => a.kind)
  return kinds.includes('write') ? 'write' : kinds.includes('compare') ? 'compare' : kinds.includes('read') ? 'read' : ''
}

function Pointers({ pointers, count }: { pointers: Pointer[]; count: number }) {
  const rows = new Map<number, number>()
  return (
    <div className="cx-pointers">
      {pointers.map((p) => {
        const row = rows.get(p.index) ?? 0
        rows.set(p.index, row + 1)
        return (
          <span key={p.name} className={`cx-pointer c${p.color % 4}`} style={{ left: `${((p.index + 0.5) * 100) / count}%`, top: row * 21 }}>
            <i>▲</i>{p.name}
          </span>
        )
      })}
    </div>
  )
}

export function Bars({ name, values, ids, before, accesses, pointers, hot, check, finale }: {
  name: string; values: number[]; ids: number[]; before?: number[]; accesses: Access[]; pointers: Pointer[]; hot: boolean
  check?: { text: string; ok: boolean }; finale?: boolean
}) {
  const n = values.length
  const top = Math.max(1, ...values.map(Math.abs))
  const min = Math.min(...values)
  const span = Math.max(...values) - min || 1
  const stacked = Math.max(0, ...pointers.map((p) => pointers.filter((q) => q.index === p.index).length))
  const compared = [...new Set(accesses.filter((a) => a.name === name && a.kind === 'compare').map((a) => a.index))].sort((a, b) => a - b)
  const bridge = check && compared.length === 2 ? compared : null
  const pointed = new Set(pointers.map((p) => p.index))
  return (
    <section className={`cx-card cx-bars ${hot ? 'hot' : ''} ${finale ? 'finale' : ''}`} data-var={name}>
      <header><b>{name}</b><small>array [{n}]</small></header>
      <div className="cx-tubes">
        <div className={`cx-bars-area ${n > 24 ? 'dense' : ''}`}>
          {bridge && (
            <div key={bridge.join()} className={`cx-bridge ${check!.ok ? 'yes' : 'no'}`} style={{ left: `${((bridge[0] + 0.5) * 100) / n}%`, width: `${((bridge[1] - bridge[0]) * 100) / n}%` }}>
              <span>{check!.text}</span>
            </div>
          )}
          {values
            .map((v, i) => ({ v, i, id: ids[i] ?? i }))
            .sort((a, b) => a.id - b.id) // a fixed order lets the browser glide each bar
            .map(({ v, i, id }) => {
              const hue = 200 + ((v - min) / span) * 115
              const from = before ? before.indexOf(id) : i
              const moved = from < 0 || from === i ? '' : from < i ? 'over' : 'under'
              const kind = touch(accesses, name, i)
              return (
                <div key={id} className={`cx-bar ${kind} ${moved} ${pointed.has(i) ? 'pointed' : ''}`} style={{ left: `${(i * 100) / n}%`, width: `${100 / n}%`, '--h': hue, '--i': i } as React.CSSProperties}>
                  {kind === 'write' && !bridge && <em className="cx-tag">{moved ? 'SWAP' : 'SET'}</em>}
                  <span className="cx-bar-value">{shown(v, 7)}</span>
                  <div className="cx-tube"><div className="cx-bar-fill" style={{ height: `${6 + (Math.abs(v) / top) * 94}%` }} /></div>
                </div>
              )
            })}
        </div>
        <div className="cx-indexes">{values.map((_, i) => <span key={i}>{n > 30 && i % 5 ? '' : i}</span>)}</div>
        <div style={{ height: Math.max(1, stacked) * 21 + 4 }} className="cx-pointer-space"><Pointers pointers={pointers} count={n} /></div>
      </div>
    </section>
  )
}

export function Chips({ name, values, ids, accesses, pointers, hot }: {
  name: string; values: Value[]; ids: number[]; accesses: Access[]; pointers: Pointer[]; hot: boolean
}) {
  return (
    <section className={`cx-card cx-chips ${hot ? 'hot' : ''}`} data-var={name}>
      <header><b>{name}</b><small>{values.length === 0 ? 'empty' : `${values.length} item${values.length === 1 ? '' : 's'}`}</small></header>
      <div className="cx-chip-row">
        <AnimatePresence initial={false} mode="popLayout">
          {values.map((v, i) => (
            <motion.div
              key={ids[i] ?? i} layout="position" className={`cx-chip ${touch(accesses, name, i)}`}
              initial={{ opacity: 0, y: -14, scale: 0.7 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 12, scale: 0.7 }}
            >
              <span>{shown(v, 18)}</span>
              <small>{pointers.filter((p) => p.index === i).map((p) => <em key={p.name} className={`c${p.color % 4}`}>{p.name}</em>)}{i}</small>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </section>
  )
}

export function Grid({ name, rows, hot }: { name: string; rows: Value[][]; hot: boolean }) {
  return (
    <section className={`cx-card cx-grid ${hot ? 'hot' : ''}`} data-var={name}>
      <header><b>{name}</b><small>{rows.length} rows</small></header>
      <div className="cx-grid-cells" style={{ gridTemplateColumns: `repeat(${rows[0].length}, minmax(26px, 52px))` }}>
        {rows.flatMap((row, r) => row.map((v, c) => (
          <motion.span key={`${r}-${c}-${formatValue(v)}`} initial={{ scale: 0.6 }} animate={{ scale: 1 }} className={v === 0 || v === '' || v === ' ' || v === '.' ? 'zero' : ''}>
            {shown(v, 6)}
          </motion.span>
        )))}
      </div>
    </section>
  )
}

export function Dict({ name, dict, hot }: { name: string; dict: DictValue; hot: boolean }) {
  return (
    <section className={`cx-card cx-dict ${hot ? 'hot' : ''}`} data-var={name}>
      <header><b>{name}</b><small>{dict.typeName ?? (dict.entries.length ? `${dict.entries.length} keys` : 'empty')}</small></header>
      <div className="cx-dict-rows">
        <AnimatePresence initial={false}>
          {dict.entries.map(([k, v]) => (
            <motion.div key={k} layout="position" initial={{ opacity: 0, scale: 0.7 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.7 }}>
              <span>{clip(k, 16)}</span>
              <motion.b key={formatValue(v)} initial={{ y: -8, opacity: 0 }} animate={{ y: 0, opacity: 1 }}>{shown(v, 22)}</motion.b>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </section>
  )
}

const OBJECT = /^([A-Za-z_]\w*): /
const typeOf = (v: Value) =>
  v === null ? 'none' : typeof v === 'boolean' ? 'bool' : typeof v === 'number' ? (Number.isInteger(v) ? 'int' : 'float') : OBJECT.test(String(v)) && String(v).length > 20 ? 'object' : 'str'

export function Vars({ items, before, step, hot, pointerColor }: {
  items: [string, Value][]; before: Record<string, Value>; step: number; hot: string[]; pointerColor: (n: string) => number | null
}) {
  return (
    <div className="cx-vars">
      <AnimatePresence initial={false} mode="popLayout">
        {items.map(([name, v]) => {
          const type = typeOf(v)
          const pc = pointerColor(name)
          const old = before[name]
          const isHot = hot.includes(name)
          const gain = isHot && typeof v === 'number' && typeof old === 'number' && v !== old ? Math.round((v - old) * 100) / 100 : 0
          return (
            <motion.div
              key={name} layout="position" data-var={name} className={`cx-var ${type} ${isHot ? 'hot' : ''}`}
              initial={{ opacity: 0, scale: 0.5, y: 14 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.5 }}
            >
              {isHot && <i key={`r${step}`} className="cx-ripple" />}
              <div className="cx-var-top"><span className={pc === null ? '' : `c${pc % 4}`}>{name}</span><small>{type === 'object' ? OBJECT.exec(String(v))![1] : type}</small></div>
              <div className="cx-var-value">
                <AnimatePresence initial={false} mode="popLayout">
                  <motion.b key={formatValue(v)} initial={{ y: 22, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -22, opacity: 0 }}>
                    {type === 'object' ? shown(v, 230) : shown(v, 28)}
                  </motion.b>
                </AnimatePresence>
              </div>
              {gain !== 0 && <em key={`g${step}`} className={`cx-gain ${gain < 0 ? 'down' : ''}`}>{gain > 0 ? '+' : ''}{gain}</em>}
            </motion.div>
          )
        })}
      </AnimatePresence>
    </div>
  )
}

export function Tree({ nodes, index, active }: { nodes: TreeNode[]; index: number; active: number }) {
  // Lay out the finished tree once, so branches never jump while it grows.
  const full = useMemo(() => layoutTree(nodes.slice(0, 160), Infinity, -1), [nodes])
  const info = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes])
  const wide = Math.min(124, Math.max(46, ...full.nodes.map((n) => n.label.length * 8.400 + 6)))
  const X = (x: number) => x * (wide + 10) + wide / 2 + 6
  const Y = (d: number) => d * 70 + 18
  const at = new Map(full.nodes.map((n) => [n.id, n]))
  const width = full.cols * (wide + 10) + 16
  const height = (full.rows - 1) * 70 + 48
  return (
    <section className="cx-card cx-tree">
      <header><b>recursion tree</b><small>{full.nodes.filter((n) => info.get(n.id)!.born <= index).length} calls</small></header>
      <svg viewBox={`0 0 ${width} ${height}`} style={{ maxHeight: height * 1.25 }}>
        {full.nodes.map((n) => {
          const me = info.get(n.id)!
          const parent = at.get(n.parent)
          const on = me.born <= index
          return parent && <path key={n.id} className={on ? 'on' : ''} pathLength={1} d={`M${X(parent.x)},${Y(parent.depth) + 28} C${X(parent.x)},${Y(n.depth) - 18} ${X(n.x)},${Y(parent.depth) + 34} ${X(n.x)},${Y(n.depth) - 13}`} />
        })}
        {full.nodes.map((n) => {
          // The answer travels back up the branch when a call returns.
          const me = info.get(n.id)!
          const parent = at.get(n.parent)
          return parent && me.dead === index && me.result && me.result !== 'None' && (
            <g key={`f${n.id}-${index}`} className="cx-carry" style={{ offsetPath: `path("M${X(n.x)},${Y(n.depth) - 15} C${X(n.x)},${Y(parent.depth) + 24} ${X(parent.x)},${Y(n.depth) - 24} ${X(parent.x)},${Y(parent.depth) + 15}")` }}>
              <circle r={11} /><text y={4} textAnchor="middle">{clip(me.result, 4)}</text>
            </g>
          )
        })}
        {full.nodes.map((n) => {
          const me = info.get(n.id)!
          const done = me.dead >= 0 && me.dead <= index
          return (
            <g key={n.id} className={`${me.born <= index ? 'on' : ''} ${done ? 'done' : ''} ${n.id === active ? 'active' : ''}`} style={{ transform: `translate(${X(n.x)}px, ${Y(n.depth)}px)` }}>
              <text y={5} textAnchor="middle">{clip(n.label, 14)}</text>
              {done && me.result && me.result !== 'None' && <text className="result" y={23} textAnchor="middle">{clip(me.result, 8)}</text>}
            </g>
          )
        })}
      </svg>
    </section>
  )
}

const path = (ls: TurtleState['lines']) => {
  let d = ''
  ls.forEach((l, i) => {
    const p = ls[i - 1]
    if (!p || p.x2 !== l.x1 || p.y2 !== l.y1) d += `M${l.x1},${-l.y1}`
    d += `L${l.x2},${-l.y2}`
  })
  return d
}

export function TurtleView({ frames, index }: { frames: Frame[]; index: number }) {
  // Zoom so the finished drawing fits.
  const view = useMemo(() => {
    const xs = [0], ys = [0]
    for (const f of frames.length ? [frames[Math.floor(frames.length / 2)], frames[frames.length - 1]] : []) {
      f.turtle?.lines.forEach((l) => { xs.push(l.x1, l.x2); ys.push(-l.y1, -l.y2) })
      f.turtle?.fills?.forEach((p) => p.points.forEach(([x, y]) => { xs.push(x); ys.push(-y) }))
    }
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
    const pad = Math.max(24, (Math.max(x1 - x0, y1 - y0)) * 0.12)
    return { x: x0 - pad, y: y0 - pad, w: Math.max(x1 - x0 + pad * 2, 120), h: Math.max(y1 - y0 + pad * 2, 100) }
  }, [frames])
  const t = frames[index]?.turtle
  const before = frames[index - 1]?.turtle?.lines.length ?? 0
  const lines = t?.lines ?? []
  const old = before <= lines.length ? lines.slice(0, before) : lines
  const fresh = lines.slice(old.length)
  const groups = useMemo(() => {
    const out: { color: string; width: number; d: string }[] = []
    let run: typeof old = []
    old.forEach((l, i) => {
      run.push(l)
      const next = old[i + 1]
      if (!next || next.color !== l.color || next.width !== l.width) {
        out.push({ color: l.color, width: l.width, d: path(run) })
        run = []
      }
    })
    return out
  }, [frames, index]) // eslint-disable-line react-hooks/exhaustive-deps
  const size = Math.max(view.w, view.h)
  const s = size / 260
  return (
    <section className="cx-card cx-turtle">
      <header><b>turtle canvas</b>{t && <small>x {Math.round(t.x)} · y {Math.round(t.y)} · {((Math.round(t.angle) % 360) + 360) % 360}°</small>}</header>
      <svg viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`} preserveAspectRatio="xMidYMid meet">
        {t?.fills?.map((f, i) => <polygon key={i} points={f.points.map(([x, y]) => `${x},${-y}`).join(' ')} fill={f.color} opacity={0.75} />)}
        <g fill="none" strokeLinecap="round" strokeLinejoin="round">
          {groups.map((g, i) => <path key={i} d={g.d} stroke={g.color} strokeWidth={g.width * Math.max(0.8, s * 0.55)} />)}
          {fresh.length > 0 && (
            <path key={index} className="cx-draw" pathLength={1} d={path(fresh)} stroke={fresh[0].color} strokeWidth={fresh[0].width * Math.max(0.8, s * 0.55)} />
          )}
        </g>
        {t && !t.hidden && (
          <g className="cx-turtle-body" style={{ transform: `translate(${t.x}px, ${-t.y}px) rotate(${-t.angle}deg) scale(${s * 1.15})` }}>
            <ellipse cx="-6" cy="-7" rx="4" ry="2.6" transform="rotate(-35 -6 -7)" /><ellipse cx="-6" cy="7" rx="4" ry="2.6" transform="rotate(35 -6 7)" />
            <ellipse cx="6" cy="-7" rx="4" ry="2.6" transform="rotate(35 6 -7)" /><ellipse cx="6" cy="7" rx="4" ry="2.6" transform="rotate(-35 6 7)" />
            <circle cx="11.5" cy="0" r="4" /><path d="M-9,0 L-13,0" strokeWidth="2.4" stroke="#86EFAC" />
            <ellipse cx="0" cy="0" rx="9.5" ry="7.8" className="shell" /><path className="lines" d="M-4,-4 L4,-4 L6,0 L4,4 L-4,4 L-6,0 Z" />
            <circle cx="13" cy="-1.6" r=".9" className="eye" /><circle cx="13" cy="1.6" r=".9" className="eye" />
          </g>
        )}
      </svg>
    </section>
  )
}
