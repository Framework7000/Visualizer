// Turns the raw events recorded by the Python tracer into the same frames the
// Learn engine makes. Python reports a line just BEFORE it runs, so each step
// here pairs a line with the state recorded right after it finished.

import { plain as inWords } from '../lib/plain'
import { formatValue, markAs } from '../lang/interpreter'
import { Access, Curve, Frame, Heap, isDict, isObj, StepKind, TreeNode, TurtleLine, TurtleState, Value } from '../lang/types'
import { bare, Terminal } from './terminal'
import type { Look, Press } from './ui'

type Vars = Record<string, Value>
type Pen = [number, number, number, number, number, boolean, string, number, boolean, number, string | null]

export interface RawEvent {
  k: 'line' | 'call' | 'return' | 'exc' | 'jump'
  line: number
  inner: boolean // the part after the colon in "if x: do this"
  fid: number // which function call this belongs to
  vars: Vars
  out: number // characters printed so far
  stack: string[]
  node: number
  val: Value
  pen: Pen | null
  heap: number // which picture of the linked objects, or -1
  ui: number
  slept: number // seconds waited so far
  whole: string[]
  // a jump over many rounds of a loop
  round?: number
  total?: number | null
  marks?: Record<string, number>
  past?: [number, Record<string, number>][]
}

export interface RawTrace {
  files?: { name: string; size: number }[] // what the program wrote
  events: RawEvent[]
  tree: TreeNode[]
  output: string
  error: { text: string; line: number | null; at?: [string, number] } | null
  truncated: boolean
  still: boolean // it was still going, so we stopped it
  ask: string | null
  heaps: Heap[]
  uis: string[] // pictures of the program's own window
  ui: number // the last one
  waits: boolean
  play: boolean
  words: ([number, number, string, string, number, string] | null)[]
  images: string[]
  source: string // the program as it ran, with paste mistakes repaired
  wrong?: { text: string; line: number | null }[]
  lines: ([number, number, number, number, string, number] | null)[]
  fills: ({ points: [number, number][]; color: string } | null)[]
}

export function buildFrames(raw: RawTrace, source: string, press?: Press): { frames: Frame[]; tree: TreeNode[] } {
  const src = source.replace(/\r\n/g, '\n').split('\n')
  revive(raw)
  const chars = Array.from(raw.output)
  const { events } = raw
  const frames: Frame[] = []
  const frameAt: number[] = [] // event index -> first frame made from it
  const waiting = new Map<number, RawEvent>() // lines paused while they call a function
  const rounds = new Map<string, number>() // loop header -> times around
  let shownOut = 0

  const screen = new Terminal()
  let fed = 0
  const linesUntil = (n: number) => {
    if (n > fed) { screen.feed(chars.slice(fed, n).join('')); fed = n }
    return screen.get()
  }
  const looks: (Look | undefined)[] = []
  const uiAt = (n: number) => (n < 0 || n === undefined ? undefined : (looks[n] ??= JSON.parse(raw.uis[n]) as Look))
  const turtleAt = (pen: Pen | null): TurtleState | undefined => {
    if (!pen) return undefined
    const since = <T,>(list: (T | null)[], n: number) => {
      const seen = list.slice(0, n)
      return seen.slice(seen.lastIndexOf(null) + 1) as T[]
    }
    const lines: TurtleLine[] = since(raw.lines, pen[0]).map(([x1, y1, x2, y2, color, width]) => ({ x1, y1, x2, y2, color, width }))
    return { x: pen[2], y: pen[3], angle: pen[4], penDown: pen[5], color: pen[6], hidden: pen[8], lines, fills: since(raw.fills, pen[1]), paper: pen[10] ?? undefined, words: since(raw.words, pen[9]).map(([x, y, text, color, size, align]) => ({ x, y, text, color, size, align })) }
  }
  const push = (at: RawEvent, state: RawEvent, step: Partial<Frame> & { note: string; kind: StepKind }) => {
    frames.push({
      line: at.line,
      vars: state.vars,
      output: linesUntil(state.out),
      accesses: [],
      stack: at.stack,
      nodeId: at.node,
      turtle: turtleAt(state.pen),
      heap: raw.heaps[state.heap],
      ui: uiAt(state.ui),
      decimals: state.whole.length ? state.whole : undefined,
      ...step,
    })
    shownOut = state.out
  }

  const finishLine = (at: RawEvent, after: RawEvent) => {
    const text = (src[at.line - 1] ?? '').trim()
    const { changed, writes, said } = diff(at.vars, after.vars)
    const inBody = after.k !== 'return' && (after.line === at.line ? after.inner : isInside(src, at.line, after.line))
    if (after.k === 'exc') return push(at, after, { note: clip(inWords(String(after.val), text), 90), kind: 'oops', changed })
    const waited = after.slept - at.slept
    const inline = at.inner ? /^(?:if|elif|else|while|for|try|except|with)\b.*?:\s+(.*)$/.exec(text)?.[1] ?? text : text
    if (at.inner) return plain(at, after, inline, changed, writes, said, waited)

    if (/^(if|elif|while)\b/.test(text)) {
      const word = /^\w+/.exec(text)![0]
      const cond = text.slice(word.length).replace(/:\s*(#.*)?$/, '').trim()
      const reads: Access[] = []
      const filled = fillIn(cond, at.vars, reads)
      const note = word === 'while'
        ? inBody ? 'Yes, go around again' : 'No, so the loop stops'
        : inBody ? 'True! Do the lines inside' : 'False, so skip these lines'
      return push(at, after, { note, kind: 'check', check: { text: filled, ok: inBody }, accesses: reads, changed })
    }
    if (/^for\b/.test(text)) {
      const key = `${at.fid}:${at.line}`
      const names = /^for\s+(.+?)\s+in\b/.exec(text)?.[1].split(',').map((n) => n.trim()) ?? []
      if (!inBody) {
        rounds.delete(key)
        return push(at, after, { note: 'No more items, so the loop is done', kind: 'loop' })
      }
      const round = (rounds.get(key) ?? 0) + 1
      rounds.set(key, round)
      const values = names.filter((n) => n in after.vars).map((n) => `${n} is ${short(after.vars[n])}`)
      return push(at, after, { note: `Round ${round}: ${values.join(', ') || 'next item'}`, kind: 'loop', changed: names, loop: { round, total: 0 } })
    }
    if (/^return\b/.test(text) && after.k === 'return') {
      return push(at, after, { note: `Give back ${short(after.val)}`, kind: 'return' })
    }
    const def = /^(def|class)\s+(\w+)/.exec(text)
    if (def) {
      return push(at, after, { note: def[1] === 'def' ? `Learn a new command: ${def[2]}()` : `Learn a new kind of thing: ${def[2]}`, kind: 'assign' })
    }
    plain(at, after, text, changed, writes, said, waited)
  }

  const plain = (at: RawEvent, after: RawEvent, text: string, changed: string[], writes: Access[], said: string, waited: number) => {
    const mod = /^(?:import|from)\s+(\w+)/.exec(text)
    if (mod) return push(at, after, { note: `Get the ${mod[1]} toolbox ready`, kind: 'assign' })
    if (after.out > shownOut) {
      const fresh = bare(chars.slice(shownOut, after.out).join(''))
      const printed = fresh.trim().replace(/\s+/g, ' ')
      if (/\binput\s*\(/.test(text)) return push(at, after, { note: said || 'Ask a question and wait', kind: 'assign', changed, accesses: writes })
      const art = fresh.trimEnd().split('\n').length
      return push(at, after, { note: !printed ? 'Print an empty line' : art > 2 && !/[A-Za-z0-9]{3}/.test(printed) ? `Print the picture, ${art} lines` : `Print “${clip(printed, 60)}”`, kind: 'print', changed, accesses: writes })
    }
    if (waited > 0 && !changed.length) return push(at, after, { note: `Wait ${waited < 1 ? 'a moment' : `${Math.round(waited * 10) / 10} second${waited === 1 ? '' : 's'}`}`, kind: 'update' })
    const word = /^(\w+)\b/.exec(text)?.[1] ?? ''
    const fixed = SIMPLE[word]
    if (fixed && !changed.length) return push(at, after, { note: fixed(text), kind: 'update' })
    push(at, after, { note: said || clip(text, 70), kind: writes.length ? 'update' : changed.length ? 'assign' : 'update', changed, accesses: writes })
  }

  if (events.length > 0) {
    push({ ...events[0], stack: [] }, { ...events[0], vars: press ? events[0].vars : {} }, { note: press ? press.label ?? 'You clicked' : 'Ready! Press play to watch your code.', kind: 'start' })
  }
  const results = new Map<number, string>()
  let curve: { line: number; points: Curve['points'] } | null = null
  events.forEach((ev, i) => {
    if (ev.k === 'return' && ev.node >= 0) results.set(ev.node, clip(formatValue(ev.val), 10))
    const paused = waiting.get(ev.fid)
    if (paused && ev.k !== 'call') {
      waiting.delete(ev.fid)
      finishLine(paused, ev)
    }
    frameAt[i] = frames.length
    if (ev.k === 'jump') {
      const best = Object.entries(ev.marks ?? {})
      const point = (at: number, m: Record<string, number>) => { if (Object.keys(m).length) curve!.points.push({ at, ...m }) }
      if (!curve || curve.line !== ev.line || (curve.points[curve.points.length - 1]?.at ?? 0) >= (ev.round ?? 0)) curve = { line: ev.line, points: [] }
      for (const [at, m] of ev.past ?? []) point(at, m)
      point(ev.round ?? 0, ev.marks ?? {})
      rounds.set(`${ev.fid}:${ev.line}`, ev.round ?? 0)
      push(ev, ev, { note: `Round ${ev.round}${best.length ? `: ${best[0][0]} is ${best[0][1]}` : ''}`, kind: 'loop', changed: [], loop: { round: ev.round ?? 0, total: ev.total ?? 0 }, curve: curve.points.length > 1 || (ev.past === undefined && curve.points.length) ? { points: [...curve.points], total: ev.total ?? 0 } : undefined })
    } else if (ev.k === 'call') {
      const label = raw.tree.find((n) => n.id === ev.node)?.label ?? `${ev.stack[ev.stack.length - 1]}()`
      push(ev, ev, { note: `Jump into ${label}`, kind: 'call', changed: [] })
    } else if (ev.k === 'line') {
      const next = events[i + 1]
      if (!next) push(ev, ev, { note: clip((src[ev.line - 1] ?? '').trim(), 70), kind: 'update' })
      else if (next.fid === ev.fid && next.k !== 'call') finishLine(ev, next)
      else waiting.set(ev.fid, ev)
    }
  })

  if (frames.length > 0 && !raw.error) {
    const last = events[events.length - 1]
    if (raw.ask !== null) {
      push(last, { ...last, out: chars.length }, { note: 'Your turn! Type an answer.', kind: 'ask', ask: raw.ask })
    } else {
      push({ ...last, line: 0, stack: [], node: -1 }, { ...last, out: chars.length, ui: raw.ui, pen: last.pen && ([raw.lines.length, raw.fills.length, ...last.pen.slice(2, 9), raw.words.length, last.pen[10]] as Pen) }, {
        note: raw.play ? 'Now play it yourself!' : raw.waits && !raw.still ? 'Your turn! Try it.' : raw.still ? 'This program goes on and on, so we stop here.' : raw.truncated ? 'Finished! (Only the first part is shown step by step.)' : 'All done!',
        kind: 'done',
      })
    }
  }
  const toFrame = (i: number) => (i < 0 ? -1 : frameAt[i] ?? frames.length - 1)
  return { frames, tree: raw.tree.map((n) => ({ ...n, born: toFrame(n.born), dead: toFrame(n.dead), result: results.get(n.id) })) }
}

// ---- Helpers ------------------------------------------------------------------

const rest = (t: string) => clip(t.replace(/^\w+\s*/, '').replace(/:\s*(#.*)?$/, ''), 40)
const SIMPLE: Record<string, (text: string) => string> = {
  try: () => 'Try this part carefully',
  except: (t) => (rest(t) ? `Catch the problem: ${rest(t).replace(/ as \w+$/, '')}` : 'Catch the problem'),
  finally: () => 'Always do this part',
  with: (t) => `Open ${rest(t).replace(/ as \w+$/, '')}`,
  break: () => 'Stop the loop right here',
  continue: () => 'Skip to the next round',
  pass: () => 'Do nothing here',
  match: (t) => `Look at ${rest(t)}`,
  case: (t) => `Is it ${rest(t)}?`,
  raise: (t) => `Report a problem: ${rest(t)}`,
  assert: (t) => `Make sure ${rest(t)}`,
  yield: (t) => `Hand over ${rest(t) || 'a turn'}`,
  global: (t) => `Use the shared ${rest(t)}`,
  nonlocal: (t) => `Use the outer ${rest(t)}`,
  del: (t) => `Remove ${rest(t)}`,
  await: () => 'Wait for it to finish',
}

// Tuples, sets and huge numbers arrive in a small wrapper; this opens it.
function revive(raw: RawTrace) {
  const open = (v: unknown): Value => {
    if (typeof v !== 'object' || v === null) return v as Value
    if (Array.isArray(v)) { for (let i = 0; i < v.length; i++) v[i] = open(v[i]); return v as Value }
    const o = v as { __seq__?: string; v?: unknown; __kind__?: string; entries?: [string, unknown][] }
    if (o.__seq__) return markAs(open(o.v) as Value[], o.__seq__)
    if (o.entries) for (const e of o.entries) e[1] = open(e[1])
    return o as unknown as Value
  }
  for (const ev of raw.events) {
    for (const k of Object.keys(ev.vars)) ev.vars[k] = open(ev.vars[k])
    ev.val = open(ev.val)
  }
  for (const h of raw.heaps) for (const o of Object.values(h)) for (const e of o.entries) e[1] = open(e[1]) as (typeof e)[1]
}

const clip = (s: string, n: number) => (s.length <= n ? s : s.slice(0, n - 1) + '…')
const short = (v: Value) => (typeof v === 'string' && v.includes('\n') ? 'a text picture' : isObj(v) && v.table ? 'a table' : isObj(v) && v.typeName === 'int' ? 'a huge number' : isDict(v) && v.typeName ? `a ${v.typeName}` : clip(formatValue(v), 32))
const indentOf = (line: string) => /^\s*/.exec(line)![0].replace(/\t/g, '    ').length

// Is `line` part of the indented block that starts at `header`?
function isInside(src: string[], header: number, line: number): boolean {
  if (line <= header) return false
  const base = indentOf(src[header - 1] ?? '')
  for (let i = header; i < line; i++) {
    if (src[i].trim() && !src[i].trim().startsWith('#') && indentOf(src[i]) <= base) return false
  }
  return true
}

function diff(before: Vars, after: Vars): { changed: string[]; writes: Access[]; said: string } {
  const changed: string[] = []
  const writes: Access[] = []
  const said: string[] = []
  for (const [name, now] of Object.entries(after)) {
    const old = before[name]
    if (old !== undefined && JSON.stringify(old) === JSON.stringify(now)) continue
    changed.push(name)
    if (Array.isArray(old) && Array.isArray(now)) {
      const cells: number[] = []
      now.forEach((v, i) => JSON.stringify(v) !== JSON.stringify(old[i]) && cells.push(i))
      cells.slice(0, 12).forEach((index) => writes.push({ name, index, kind: 'write' }))
      if (now.length > old.length) said.push(`Add ${short(now[now.length - 1])} to ${name}`)
      else if (now.length < old.length) said.push(`Take something out of ${name}`)
      else if (cells.length === 2) said.push(`Swap ${name}[${cells[0]}] and ${name}[${cells[1]}]`)
      else said.push(`Change ${name}`)
    } else if (old === undefined || isDict(now) || typeof now !== 'number' || typeof old !== 'number') {
      said.push(old !== undefined && isDict(now) ? `Update ${name}` : `Put ${short(now)} into ${name}`)
    } else {
      said.push(`${name} goes from ${short(old)} to ${short(now)}`)
    }
  }
  return { changed, writes, said: clip(said.slice(0, 2).join(', '), 80) }
}

// Writes a rule with real values in place of simple names: "nums[j] > 3" -> "8 > 3".
function fillIn(cond: string, vars: Vars, reads: Access[]): string {
  const simple = (v: Value | undefined) => (v !== undefined && !isDict(v ?? 0) && !isObj(v) && !Array.isArray(v) ? short(v) : null)
  const indexed = cond.replace(/\b([A-Za-z_]\w*)\[([\w\s+-]+)\]/g, (all, name: string, index: string) => {
    const list = vars[name]
    if (!Array.isArray(list)) return all
    let at = 0
    for (const m of index.replace(/\s/g, '').matchAll(/([+-]?)(\w+)/g)) {
      const n = /^\d+$/.test(m[2]) ? Number(m[2]) : vars[m[2]]
      if (typeof n !== 'number') return all
      at += m[1] === '-' ? -n : n
    }
    if (at < 0) at += list.length
    const shown = simple(list[at])
    if (shown === null) return all
    reads.push({ name, index: at, kind: 'compare' })
    return `\u0001${shown}\u0002`
  })
  const filled = indexed.replace(/\u0001[^\u0002]*\u0002|"[^"]*"|'[^']*'|(?<![.\w])[A-Za-z_]\w*(?![\w([.])/g, (word) => {
    if (word[0] === '\u0001') return word.slice(1, -1)
    return (/^[A-Za-z_]/.test(word) && simple(vars[word])) || word
  })
  return clip(filled, 44)
}
