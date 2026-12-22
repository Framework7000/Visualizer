// Turns the raw events recorded by the Python tracer into the same frames the
// Learn engine makes. Python reports a line just BEFORE it runs, so each step
// here pairs a line with the state recorded right after it finished.

import { formatValue } from '../lang/interpreter'
import { Access, Frame, isDict, StepKind, TreeNode, TurtleLine, TurtleState, Value } from '../lang/types'

type Vars = Record<string, Value>
type Pen = [number, number, number, number, number, boolean, string, number, boolean]

export interface RawEvent {
  k: 'line' | 'call' | 'return'
  line: number
  fid: number // which function call this belongs to
  vars: Vars
  out: number // characters printed so far
  stack: string[]
  node: number
  val: Value
  pen: Pen | null
}

export interface RawTrace {
  events: RawEvent[]
  tree: TreeNode[]
  output: string
  error: string | null
  truncated: boolean
  lines: ([number, number, number, number, string, number] | null)[]
  fills: ({ points: [number, number][]; color: string } | null)[]
}

export function buildFrames(raw: RawTrace, source: string): { frames: Frame[]; tree: TreeNode[] } {
  const src = source.replace(/\r\n/g, '\n').split('\n')
  const chars = Array.from(raw.output)
  const { events } = raw
  const frames: Frame[] = []
  const frameAt: number[] = [] // event index -> first frame made from it
  const waiting = new Map<number, RawEvent>() // lines paused while they call a function
  const rounds = new Map<string, number>() // loop header -> times around
  let shownOut = 0

  const linesUntil = (n: number) => {
    const lines = chars.slice(0, n).join('').split('\n')
    if (lines[lines.length - 1] === '') lines.pop()
    return lines
  }
  const turtleAt = (pen: Pen | null): TurtleState | undefined => {
    if (!pen) return undefined
    const since = <T,>(list: (T | null)[], n: number) => {
      const seen = list.slice(0, n)
      return seen.slice(seen.lastIndexOf(null) + 1) as T[]
    }
    const lines: TurtleLine[] = since(raw.lines, pen[0]).map(([x1, y1, x2, y2, color, width]) => ({ x1, y1, x2, y2, color, width }))
    return { x: pen[2], y: pen[3], angle: pen[4], penDown: pen[5], color: pen[6], hidden: pen[8], lines, fills: since(raw.fills, pen[1]) }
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
      ...step,
    })
    shownOut = state.out
  }

  const finishLine = (at: RawEvent, after: RawEvent) => {
    const text = (src[at.line - 1] ?? '').trim()
    const { changed, writes, said } = diff(at.vars, after.vars)
    const inBody = after.k !== 'return' && isInside(src, at.line, after.line)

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
    const mod = /^(?:import|from)\s+(\w+)/.exec(text)
    if (mod) return push(at, after, { note: `Get the ${mod[1]} toolbox ready`, kind: 'assign' })
    if (after.out > shownOut) {
      const printed = chars.slice(shownOut, after.out).join('').trim().replace(/\s+/g, ' ')
      return push(at, after, { note: printed ? `Print “${clip(printed, 60)}”` : 'Print on the screen', kind: 'print', changed, accesses: writes })
    }
    push(at, after, { note: said || clip(text, 70), kind: writes.length ? 'update' : changed.length ? 'assign' : 'update', changed, accesses: writes })
  }

  if (events.length > 0) {
    push({ ...events[0], stack: [] }, { ...events[0], vars: {} }, { note: 'Ready! Press play to watch your code.', kind: 'start' })
  }
  const results = new Map<number, string>()
  events.forEach((ev, i) => {
    if (ev.k === 'return' && ev.node >= 0) results.set(ev.node, clip(formatValue(ev.val), 10))
    const paused = waiting.get(ev.fid)
    if (paused && ev.k !== 'call') {
      waiting.delete(ev.fid)
      finishLine(paused, ev)
    }
    frameAt[i] = frames.length
    if (ev.k === 'call') {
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
    push({ ...last, line: 0, stack: [], node: -1 }, { ...last, out: chars.length, pen: last.pen && ([raw.lines.length, raw.fills.length, ...last.pen.slice(2)] as Pen) }, {
      note: raw.truncated ? 'Finished! (Only the first part is shown step by step.)' : 'All done!',
      kind: 'done',
    })
  }
  const toFrame = (i: number) => (i < 0 ? -1 : frameAt[i] ?? frames.length - 1)
  return { frames, tree: raw.tree.map((n) => ({ ...n, born: toFrame(n.born), dead: toFrame(n.dead), result: results.get(n.id) })) }
}

// ---- Helpers ------------------------------------------------------------------

const clip = (s: string, n: number) => (s.length <= n ? s : s.slice(0, n - 1) + '…')
const short = (v: Value) => clip(formatValue(v), 32)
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
    } else if (old === undefined || isDict(now) || typeof now !== 'number') {
      said.push(old !== undefined && isDict(now) ? `Update ${name}` : `Put ${short(now)} into ${name}`)
    } else {
      said.push(`${name} goes from ${short(old)} to ${short(now)}`)
    }
  }
  return { changed, writes, said: clip(said.slice(0, 2).join(', '), 80) }
}

// Writes a rule with real values in place of simple names: "nums[j] > 3" -> "8 > 3".
function fillIn(cond: string, vars: Vars, reads: Access[]): string {
  const simple = (v: Value | undefined) => (v !== undefined && !isDict(v ?? 0) && !Array.isArray(v) ? short(v) : null)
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
