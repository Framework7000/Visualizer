// The Learn engine: walks the AST and records a "movie frame" after every small
// step so the UI can replay the program like a video. It runs instantly and
// offline, covers the Python that school-age learners use, and can never freeze
// the browser. Python it does not know is reported as `unsupported`, and the UI
// hands that program to the full Python engine instead.

import { DefStmt, Expr, parse, ParseError, parseExpression, Stmt, Target } from './parser'
import { Access, AccessKind, DictValue, Frame, isDict, isObj, RunResult, StepKind, TreeNode, TurtleLine, Value } from './types'

class RuntimeError extends Error {
  line: number
  unsupported: boolean
  constructor(message: string, line: number, unsupported = false) {
    super(message)
    this.line = line
    this.unsupported = unsupported
  }
}

type Signal = 'normal' | 'break' | 'continue' | 'return'
type Env = Map<string, Value>

interface Scope {
  fn: DefStmt | null
  env: Env
  decimals: Set<string> // names holding a decimal, so 87.0 is not shown as 87
  node: number
}

export interface RunOptions {
  java?: boolean // Java rules: whole division cuts off, negative positions fail
  maxSteps?: number // give up sooner, when only trying something out
  record?: boolean // false = just run it, without building frames
  overrides?: Record<string, Value> // replace the first value given to these variables
  probes?: string[] // extra expressions to work out after the program ends
}

const MAX_STEPS = 200000
const MAX_FRAMES = 1500
const MAX_DEPTH = 180
const MAX_ITEMS = 100000

// Tuples behave like lists here; this remembers which ones print with ( ).
// JavaScript has one kind of number. Lists and dictionaries where every number
// is a decimal are remembered here; single values use Interpreter.decimal.
const decimalBoxes = new WeakSet<object>()
const tuples = new WeakSet<object>()
const sets = new WeakSet<object>() // sets shown by the full Python engine
export const kindOf = (v: Value) => (typeof v !== 'object' || v === null ? '' : tuples.has(v) ? 'tuple' : sets.has(v) ? 'set' : '')
export function markAs(v: Value[], kind: string): Value[] {
  if (kind === 'tuple') tuples.add(v)
  if (kind === 'set') sets.add(v)
  return v
}
function tuple(items: Value[]): Value[] {
  tuples.add(items)
  return items
}

class Interpreter {
  frames: Frame[] = []
  tree: TreeNode[] = []
  output: string[] = []
  truncated = false
  private partial = false // the last output line has no line-break yet
  private globals: Env = new Map()
  private funcs = new Map<string, DefStmt>()
  private scopes: Scope[] = [{ fn: null, env: this.globals, decimals: new Set(), node: -1 }]
  private decimal = false // was the last number worked out a decimal, like 87.0?
  private java = false
  private pending: Access[] = []
  private changed: string[] = []
  private accessMode: AccessKind = 'read'
  private trace: Map<Expr, Value> | null = null
  private steps = 0
  private note = ''
  private line = 0
  private loop: Frame['loop']
  private retVal: Value = null
  private retDecimal = false
  private record: boolean
  private overrides: Map<string, Value>

  private turtle = { x: 0, y: 0, angle: 90, penDown: true, color: '#22d3ee', width: 3, hidden: false }
  private lines: TurtleLine[] = []
  private fills: { points: [number, number][]; color: string }[] = []
  private filling: [number, number][] | null = null
  private usedTurtle = false

  private maxSteps: number

  constructor(opts: RunOptions) {
    this.maxSteps = opts.maxSteps ?? MAX_STEPS
    this.record = opts.record !== false
    this.java = opts.java === true
    this.overrides = new Map(Object.entries(opts.overrides ?? {}))
  }

  run(program: Stmt[], usesTurtleModule: boolean): void {
    if (usesTurtleModule) this.turtle.angle = 0 // real Python turtles start facing right
    this.snap(program[0]?.line ?? 0, 'Ready! Press play to watch your code.', 'start')
    this.execBlock(program)
    this.finish()
  }

  finish(): void {
    const keep = this.record
    this.record = true
    this.truncated = this.truncated && keep
    this.loop = undefined
    this.pushFrame(0, this.truncated ? 'Finished! (Only the first part is shown step by step.)' : 'All done!', 'done')
    this.record = keep
  }

  probe(source: string): Value {
    return this.eval(parseExpression(source))
  }

  // ---- Frames ---------------------------------------------------------------

  private get scope(): Scope {
    return this.scopes[this.scopes.length - 1]
  }

  private snap(line: number, note: string, kind: StepKind, extra?: Partial<Frame>): void {
    if (this.record) {
      if (this.frames.length < MAX_FRAMES) this.pushFrame(line, note, kind, extra)
      else {
        this.truncated = true
      }
    }
    this.pending = []
    this.changed = []
  }

  private pushFrame(line: number, note: string, kind: StepKind, extra?: Partial<Frame>): void {
    const vars: Record<string, Value> = {}
    const local = this.scope.env
    if (this.scope.fn) for (const [k, v] of local) vars[k] = copyValue(v)
    for (const [k, v] of this.globals) if (!(k in vars)) vars[k] = copyValue(v)
    this.frames.push({
      line,
      vars,
      output: [...this.output],
      note,
      accesses: this.pending,
      kind,
      stack: this.scopes.filter((s) => s.fn).map((s) => s.fn!.name),
      nodeId: this.scope.node,
      changed: this.changed,
      loop: this.loop,
      decimals: [...this.scopes[0].decimals, ...this.scope.decimals],
      turtle: this.usedTurtle ? { ...this.turtle, lines: [...this.lines], fills: [...this.fills] } : undefined,
      ...extra,
    })
  }

  private fail(message: string): never {
    throw new RuntimeError(message, this.line)
  }

  private unsupported(what: string): never {
    throw new RuntimeError(`${what} needs the full Python engine.`, this.line, true)
  }

  private tick(): void {
    if (++this.steps > this.maxSteps) this.fail('This program never stops. Check that your loop has a way to end.')
  }

  private print(text: string): void {
    const parts = text.split('\n')
    if (this.partial) this.output[this.output.length - 1] += parts.shift()
    this.output.push(...parts)
    this.partial = true
    if (this.output[this.output.length - 1] === '') {
      this.output.pop()
      this.partial = false
    }
    if (this.output.length > 5000) this.fail('This program prints too many lines.')
  }

  // ---- Statements -------------------------------------------------------------

  private execBlock(stmts: Stmt[]): Signal {
    for (const stmt of stmts) {
      const sig = this.exec(stmt)
      if (sig !== 'normal') return sig
    }
    return 'normal'
  }

  private exec(stmt: Stmt): Signal {
    this.tick()
    this.line = stmt.line
    switch (stmt.kind) {
      case 'assign':
        this.execAssign(stmt.targets, stmt.value, stmt.line)
        return 'normal'
      case 'augassign': {
        const { target, op, value, line } = stmt
        if (target.kind === 'tuple') this.fail(`"${op}=" works on one variable at a time.`)
        const before = this.eval(target)
        const wasDecimal = this.decimal
        const right = this.eval(value)
        this.decimal = op === '/' || wasDecimal || this.decimal
        this.line = line
        let after: Value
        if (op === '+' && Array.isArray(before) && Array.isArray(right)) {
          before.push(...right)
          after = before
        } else {
          after = this.binary(op, before, right)
        }
        this.store(target, after)
        const label = this.targetLabel(target)
        this.snap(line, `${label} goes from ${show(before === after ? null : before, '…')} to ${show(after)}`, 'assign')
        return 'normal'
      }
      case 'expr': {
        this.note = ''
        const e = stmt.expr
        const outBefore = this.output.length
        const value = this.eval(e)
        this.line = stmt.line
        if (e.kind === 'call' && e.name === 'print' && !this.funcs.has('print')) {
          const shown = this.output.slice(Math.max(0, outBefore)).join(' ')
          this.snap(stmt.line, shown ? `Print “${clip(shown, 60)}”` : 'Print on the screen', 'print')
        } else {
          this.snap(stmt.line, this.note || (value === null ? 'Done with this line' : `This gives ${show(value)}`), 'update')
        }
        return 'normal'
      }
      case 'if':
        return this.execIf(stmt)
      case 'while':
        for (let round = 1; ; round++) {
          this.tick()
          this.line = stmt.line
          const { ok, text } = this.check(stmt.cond)
          this.loop = undefined
          this.snap(stmt.line, ok ? `Yes, go around again (round ${round})` : 'No, so the loop stops', 'check', { check: { text, ok } })
          if (!ok) return 'normal'
          const sig = this.execBlock(stmt.body)
          if (sig === 'break') return 'normal'
          if (sig === 'return') return sig
        }
      case 'for':
        return this.execFor(stmt)
      case 'def':
        this.funcs.set(stmt.name, stmt)
        this.snap(stmt.line, `Learn a new command: ${stmt.name}()`, 'assign')
        return 'normal'
      case 'return':
        this.retVal = stmt.value ? this.eval(stmt.value) : null
        this.retDecimal = this.decimal
        this.line = stmt.line
        this.snap(stmt.line, stmt.value ? `Give back ${show(this.retVal)}` : 'Leave the function', 'return')
        return 'return'
      case 'del': {
        const t = stmt.target
        if (t.kind === 'name') {
          if (!this.scope.env.delete(t.name)) this.fail(`I don't know a variable called "${t.name}" yet.`)
          this.snap(stmt.line, `Delete ${t.name}`, 'update')
        } else if (t.kind === 'index') {
          const box = this.eval(t.target)
          const key = this.eval(t.index)
          if (Array.isArray(box)) box.splice(this.position(key, box.length, describe(t.target)), 1)
          else if (isDict(box)) this.dictRemove(box, key)
          else this.fail('I can only delete from a list or a dictionary.')
          this.snap(stmt.line, `Remove ${show(key)} from ${describe(t.target)}`, 'update')
        }
        return 'normal'
      }
      case 'break':
        this.snap(stmt.line, 'Break: jump out of the loop', 'loop')
        return 'break'
      case 'continue':
        this.snap(stmt.line, 'Continue: skip to the next round', 'loop')
        return 'continue'
      case 'import':
      case 'global':
      case 'pass':
        return 'normal'
    }
  }

  private execAssign(targets: Target[], valueExpr: Expr, line: number): void {
    const first = targets[0]
    if (!this.scope.fn && first.kind === 'name' && this.overrides.has(first.name)) {
      const value = this.overrides.get(first.name)!
      this.decimal = typeof value === 'number' && !Number.isInteger(value)
      this.overrides.delete(first.name)
      targets.forEach((t) => this.store(t, value))
      this.snap(line, `Put ${show(value)} into ${this.targetLabel(first)}`, 'assign')
      return
    }
    const { value, text } = this.traced(valueExpr)
    this.line = line
    const isDecimal = this.decimal
    for (const t of targets) this.store(t, value, isDecimal)
    const label = targets.map((t) => this.targetLabel(t)).join(' and ')
    const result = show(value)
    const worked = valueExpr.kind === 'binary' && text !== result && text.length < 40
    if (first.kind === 'tuple') this.snap(line, `Set ${label} to ${result}`, 'assign')
    else this.snap(line, worked ? `${label} = ${text} = ${result}` : `Put ${result} into ${label}`, 'assign')
  }

  // Keeps the "all decimals" mark of a list or dictionary right.
  private marks(box: object, value: Value, isDecimal: boolean, wasEmpty: boolean): void {
    if (typeof value === 'number' && isDecimal) { if (wasEmpty) decimalBoxes.add(box) } else decimalBoxes.delete(box)
  }

  private store(target: Target, value: Value, isDecimal = this.decimal): void {
    if (target.kind === 'name') {
      const { fn, env } = this.scope
      const outer = fn && fn.globals.has(target.name)
      const box = outer ? this.globals : env
      box.set(target.name, value)
      const names = outer ? this.scopes[0].decimals : this.scope.decimals
      if (isDecimal && typeof value === 'number') names.add(target.name)
      else names.delete(target.name)
      this.changed.push(target.name)
      return
    }
    if (target.kind === 'tuple') {
      const items = this.items(value)
      if (items.length !== target.items.length) {
        this.fail(`There are ${target.items.length} names on the left but ${items.length} values on the right.`)
      }
      const all = decimalBoxes.has(items)
      target.items.forEach((t, i) => this.store(t, items[i], all || (typeof items[i] === 'number' && !Number.isInteger(items[i]))))
      return
    }
    const box = this.eval(target.target)
    const key = this.eval(target.index)
    const name = target.target.kind === 'name' ? target.target.name : null
    if (Array.isArray(box)) {
      if (tuples.has(box)) this.fail('A tuple ( ) cannot be changed. Use a list [ ] instead.')
      const idx = this.position(key, box.length, describe(target.target))
      box[idx] = value
      this.marks(box, value, isDecimal, box.length === 1)
      this.pending = this.pending.filter((a) => !(a.name === name && a.index === idx))
      if (name) this.pending.push({ name, index: idx, kind: 'write' })
    } else if (isDict(box)) {
      this.dictSet(box, key, value)
      this.marks(box, value, isDecimal, box.entries.length === 1)
    } else {
      this.fail(`I can't put a value inside ${describe(target.target)} because it is not a list or dictionary.`)
    }
    if (name) this.changed.push(name)
  }

  private targetLabel(t: Target): string {
    if (t.kind === 'name') return t.name
    if (t.kind === 'tuple') return t.items.map((x) => this.targetLabel(x)).join(', ')
    const i = t.index.kind === 'name' || t.index.kind === 'binary' ? show(this.quiet(t.index)) : exprText(t.index)
    return `${exprText(t.target)}[${i}]`
  }

  // Evaluate without highlighting list cells.
  private quiet(e: Expr): Value {
    const saved = this.pending
    this.pending = []
    const v = this.eval(e)
    this.pending = saved
    return v
  }

  private execIf(stmt: Extract<Stmt, { kind: 'if' }>): Signal {
    for (const branch of stmt.branches) {
      this.line = branch.line
      const { ok, text } = this.check(branch.cond)
      this.snap(branch.line, ok ? 'True! Do the lines inside' : 'False, so skip these lines', 'check', { check: { text, ok } })
      if (ok) return this.execBlock(branch.body)
    }
    if (!stmt.elseBody) return 'normal'
    this.snap(stmt.elseLine, 'Nothing above was true, so do the else part', 'check')
    return this.execBlock(stmt.elseBody)
  }

  private execFor(stmt: Extract<Stmt, { kind: 'for' }>): Signal {
    const source = this.eval(stmt.iter)
    const items = [...this.items(source, 'A "for" loop needs a list, text or range to walk through.')]
    const listName = stmt.iter.kind === 'name' && Array.isArray(source) ? stmt.iter.name : null
    const outer = this.loop
    const allDecimal = typeof source === 'object' && source !== null && decimalBoxes.has(source)
    for (let i = 0; i < items.length; i++) {
      this.tick()
      this.line = stmt.line
      this.loop = { round: i + 1, total: items.length, ...(listName && stmt.vars.length === 1 ? { over: listName, item: stmt.vars[0] } : {}) }
      if (stmt.vars.length === 1) this.store({ kind: 'name', name: stmt.vars[0] }, items[i], allDecimal || !Number.isInteger(items[i]))
      else this.store({ kind: 'tuple', items: stmt.vars.map((name) => ({ kind: 'name', name })) }, items[i])
      if (listName) this.pending.push({ name: listName, index: i, kind: 'read' })
      this.snap(stmt.line, `Round ${i + 1}: ${stmt.vars.join(', ')} is ${show(items[i])}`, 'loop')
      const sig = this.execBlock(stmt.body)
      if (sig === 'break') break
      if (sig === 'return') return sig
    }
    this.loop = outer
    return 'normal'
  }

  // ---- Expressions ----------------------------------------------------------------

  // Evaluate an expression and also write it out with its real values filled in.
  private traced(expr: Expr): { value: Value; text: string } {
    const saved = this.trace
    const seen = new Map<Expr, Value>()
    this.trace = seen
    try {
      const value = this.eval(expr)
      return { value, text: filledText(expr, seen) }
    } finally {
      this.trace = saved
    }
  }

  private check(expr: Expr): { ok: boolean; text: string } {
    const prev = this.accessMode
    this.accessMode = 'compare'
    try {
      const { value, text } = this.traced(expr)
      return { ok: truthy(value), text: clip(text, 44) }
    } finally {
      this.accessMode = prev
    }
  }

  private eval(expr: Expr): Value {
    const v = this.evalInner(expr)
    if (typeof v === 'number' && !Number.isFinite(v)) this.fail('This number got too big.')
    if (typeof v !== 'number') this.decimal = false
    else if (!Number.isInteger(v)) this.decimal = true
    this.trace?.set(expr, v)
    return v
  }

  private evalInner(expr: Expr): Value {
    switch (expr.kind) {
      case 'num':
        this.decimal = !!expr.decimal
        return expr.value
      case 'str':
      case 'bool':
        return expr.value
      case 'none':
        return null
      case 'name':
        return this.lookup(expr.name)
      case 'list':
        return this.many(expr.elements)
      case 'tuple':
        return tuple(this.many(expr.elements))
      case 'dict': {
        const d = newDict()
        for (const [k, v] of expr.pairs) {
          const key = this.eval(k)
          const value = this.eval(v)
          this.dictSet(d, key, value)
          this.marks(d, value, this.decimal, d.entries.length === 1)
        }
        return d
      }
      case 'fstr':
        return expr.parts.map((p) => (typeof p === 'string' ? p : this.format(this.eval(p.expr), p.spec, this.decimal))).join('')
      case 'index': {
        const box = this.eval(expr.target)
        const key = this.eval(expr.index)
        if (isDict(box)) {
          const v = dictGet(box, key)
          if (v === undefined) this.fail(`${describe(expr.target)} has no key ${show(key)}.`)
          this.decimal = decimalBoxes.has(box)
          return v
        }
        if (typeof box !== 'string' && !Array.isArray(box)) this.fail('Only lists, text and dictionaries can use [ ].')
        const idx = this.position(key, box.length, describe(expr.target))
        if (expr.target.kind === 'name' && Array.isArray(box)) {
          this.pending.push({ name: expr.target.name, index: idx, kind: this.accessMode })
        }
        this.decimal = typeof box === 'object' && decimalBoxes.has(box)
        return box[idx]
      }
      case 'slice': {
        const box = this.eval(expr.target)
        if (typeof box !== 'string' && !Array.isArray(box)) this.fail('Only lists and text can be sliced with [ : ].')
        const num = (e: Expr | null) => {
          const v = e ? this.eval(e) : null
          return v === null ? null : this.whole(v)
        }
        const step = num(expr.step) ?? 1
        if (step === 0) this.fail('A slice step cannot be zero.')
        const n = box.length
        const fix = (v: number | null, dflt: number) => {
          if (v === null) return dflt
          if (v < 0) v += n
          return step > 0 ? Math.min(Math.max(v, 0), n) : Math.min(Math.max(v, -1), n - 1)
        }
        const from = fix(num(expr.start), step > 0 ? 0 : n - 1)
        const to = fix(num(expr.stop), step > 0 ? n : -1)
        const out: Value[] = []
        for (let i = from; step > 0 ? i < to : i > to; i += step) out.push(box[i])
        if (typeof box === 'object' && decimalBoxes.has(box)) decimalBoxes.add(out)
        return typeof box === 'string' ? out.join('') : out
      }
      case 'unary': {
        const v = this.eval(expr.operand)
        return expr.op === 'not' ? !truthy(v) : -this.num(v)
      }
      case 'binary': {
        const left = this.eval(expr.left)
        if (expr.op === 'and') return truthy(left) ? this.eval(expr.right) : left
        if (expr.op === 'or') return truthy(left) ? left : this.eval(expr.right)
        const leftDecimal = this.decimal
        const right = this.eval(expr.right)
        const v = this.binary(expr.op, left, right)
        this.decimal = expr.op === '/' || leftDecimal || this.decimal || (expr.op === '**' && typeof right === 'number' && right < 0)
        if (Array.isArray(v) && [left, right].some((x) => Array.isArray(x) && decimalBoxes.has(x)) && [left, right].every((x) => !Array.isArray(x) || !x.length || decimalBoxes.has(x))) decimalBoxes.add(v)
        return v
      }
      case 'compare': {
        let left = this.eval(expr.first)
        for (const { op, right } of expr.rest) {
          const r = this.eval(right)
          if (!this.compare(op, left, r)) return false
          left = r
        }
        return true
      }
      case 'ifexp':
        return truthy(this.eval(expr.cond)) ? this.eval(expr.then) : this.eval(expr.other)
      case 'comp': {
        const source = this.eval(expr.iter)
        const items = [...this.items(source)]
        const names = this.scope.decimals
        const hadDecimal = expr.vars.filter((v) => names.has(v))
        expr.vars.forEach((v) => (typeof source === 'object' && source !== null && decimalBoxes.has(source) ? names.add(v) : names.delete(v)))
        let allDecimal = true
        const env = this.scope.env
        const saved = expr.vars.map((v) => [v, env.get(v)] as const)
        const changed = this.changed
        const out: Value[] = []
        for (const item of items) {
          this.tick()
          const values = expr.vars.length === 1 ? [item] : this.items(item)
          expr.vars.forEach((v, i) => env.set(v, values[i]))
          if (!expr.cond || truthy(this.eval(expr.cond))) {
            out.push(this.eval(expr.element))
            allDecimal &&= this.decimal
          }
        }
        if (out.length && allDecimal) decimalBoxes.add(out)
        expr.vars.forEach((v) => names.delete(v))
        hadDecimal.forEach((v) => names.add(v))
        saved.forEach(([v, old]) => (old === undefined ? env.delete(v) : env.set(v, old)))
        this.changed = changed
        return out
      }
      case 'call':
        return this.call(expr)
      case 'method':
        return this.method(expr)
    }
  }

  private many(list: Expr[]): Value[] {
    let all = list.length > 0
    const out = list.map((e) => { const v = this.eval(e); all &&= this.decimal; return v })
    if (all) decimalBoxes.add(out)
    return out
  }

  private lookup(name: string): Value {
    const { fn, env } = this.scope
    const own = env.get(name)
    if (own !== undefined) {
      this.decimal = this.scope.decimals.has(name)
      return own
    }
    if (fn && fn.locals.has(name) && !fn.globals.has(name)) {
      this.fail(
        this.globals.has(name)
          ? `"${name}" lives outside this function. Add "global ${name}" to change it here.`
          : `"${name}" does not have a value yet.`,
      )
    }
    const outer = this.globals.get(name)
    if (outer !== undefined) {
      this.decimal = this.scopes[0].decimals.has(name)
      return outer
    }
    if (this.funcs.has(name) || BUILTINS.has(name)) this.unsupported(`Using ${name} without ( )`)
    this.fail(`I don't know a variable called "${name}" yet.`)
  }

  private binary(op: string, l: Value, r: Value): Value {
    if (op === '+') {
      if (this.java && (l === null || r === null) && (typeof l === 'string' || typeof r === 'string')) return `${l ?? 'null'}${r ?? 'null'}`
      if (typeof l === 'string' && typeof r === 'string') return l + r
      if (Array.isArray(l) && Array.isArray(r)) return tuples.has(l) ? tuple([...l, ...r]) : [...l, ...r]
      if (typeof l === 'string' || typeof r === 'string') {
        this.fail('Text and numbers cannot be added together. Turn the number into text with str( ).')
      }
    }
    if (op === '*') {
      const [box, times] = typeof l === 'number' ? [r, l] : [l, r]
      if (typeof box === 'string' || Array.isArray(box)) {
        const n = Math.max(0, this.whole(times))
        if (box.length * n > MAX_ITEMS) this.fail('That would be too big.')
        return typeof box === 'string' ? box.repeat(n) : Array.from({ length: n }, () => box).flat(1)
      }
    }
    if (op === '%' && typeof l === 'string') this.unsupported('Text with %')
    if ('&|^<<>>'.includes(op)) {
      if (typeof l === 'boolean' && typeof r === 'boolean' && op.length === 1) return op === '&' ? l && r : op === '|' ? l || r : l !== r
      const [x, y] = [BigInt(this.whole(l)), BigInt(this.whole(r))]
      if (op.length === 2 && (y < 0n || y > 200n)) this.fail('That is too far to shift.')
      return Number(op === '&' ? x & y : op === '|' ? x | y : op === '^' ? x ^ y : op === '<<' ? x << y : x >> y)
    }
    const a = this.num(l)
    const b = this.num(r)
    if (b === 0 && (op === '/' || op === '//' || op === '%')) this.fail('You cannot divide by zero.')
    // Python counts exactly, however big; here that stops at 9 quadrillion.
    if (!this.java && '+-**'.includes(op) && Number.isInteger(a) && Number.isInteger(b) && Math.abs(op === '+' ? a + b : op === '-' ? a - b : op === '*' ? a * b : a ** b) > Number.MAX_SAFE_INTEGER) this.unsupported('A number this big')
    switch (op) {
      case '+':
        return a + b
      case '-':
        return a - b
      case '*':
        return a * b
      case '/':
        return a / b
      case '//':
        return this.java ? Math.trunc(a / b) : Math.floor(a / b)
      case '%':
        if (this.java) return a % b
        return a - b * Math.floor(a / b)
      default:
        return a ** b
    }
  }

  private compare(op: string, l: Value, r: Value): boolean {
    switch (op) {
      case '==':
      case 'is':
        return same(l, r)
      case '!=':
      case 'is not':
        return !same(l, r)
      case 'in':
      case 'not in': {
        let found: boolean
        if (typeof r === 'string') {
          if (typeof l !== 'string') this.fail('Only text can be looked for inside text.')
          found = r.includes(l)
        } else if (isDict(r)) found = dictGet(r, l) !== undefined
        else found = this.items(r).some((x) => same(x, l))
        return op === 'in' ? found : !found
      }
    }
    const c = this.order(l, r)
    return op === '<' ? c < 0 : op === '<=' ? c <= 0 : op === '>' ? c > 0 : c >= 0
  }

  private order(a: Value, b: Value): number {
    if (typeof a === 'string' && typeof b === 'string') return a < b ? -1 : a > b ? 1 : 0
    if (Array.isArray(a) && Array.isArray(b)) {
      for (let i = 0; i < Math.min(a.length, b.length); i++) if (!same(a[i], b[i])) return this.order(a[i], b[i])
      return a.length - b.length
    }
    const isNum = (v: Value) => typeof v === 'number' || typeof v === 'boolean'
    if (!isNum(a) || !isNum(b)) this.fail('I can only compare numbers with numbers, or text with text.')
    return Number(a) - Number(b)
  }

  // ---- Calls -------------------------------------------------------------------------

  private call(expr: Extract<Expr, { kind: 'call' }>): Value {
    const flags: boolean[] = []
    const v = this.callInner(expr, flags)
    if (!this.funcs.has(expr.name) && BUILTINS.has(expr.name)) {
      const n = expr.name
      this.decimal = n === 'float' || n === 'sqrt' || n === 'random' || (n === 'abs' && flags[0]) || (n === 'round' && flags.length > 1 && flags[0])
        || (n === 'pow' && flags.some(Boolean)) || (/^(sum|min|max|choice)$/.test(n) && flags.length > 0 && flags.every(Boolean))
      if (Array.isArray(v) && /^(sorted|list|tuple|reversed)$/.test(n) && flags[0]) decimalBoxes.add(v)
    }
    return v
  }

  private callInner(expr: Extract<Expr, { kind: 'call' }>, flags: boolean[]): Value {
    const fn = this.funcs.get(expr.name)
    if (fn) return this.callUser(fn, expr)
    if (expr.name in TURTLE_ALIASES) return this.turtleCall(TURTLE_ALIASES[expr.name], expr.args.map((a) => this.eval(a)))
    if (!BUILTINS.has(expr.name)) {
      if (PYTHON_ONLY.has(expr.name)) this.unsupported(`${expr.name}()`)
      this.fail(`I don't know a command called "${expr.name}".`)
    }
    const args = expr.args.map((a) => {
      const v = this.eval(a)
      flags.push(typeof v === 'object' && v !== null ? decimalBoxes.has(v) : this.decimal)
      return v
    })
    const kw = new Map(expr.kwargs.map((k) => [k.name, this.eval(k.value)]))
    if (expr.name === 'print') {
      const sep = String(kw.get('sep') ?? ' ')
      const end = String(kw.get('end') ?? '\n')
      this.print(args.map((v, i) => (this.java && v === null ? 'null' : text(v, flags[i]))).join(sep) + end)
      return null
    }
    for (const k of kw.keys()) if (!(k === 'reverse' && expr.name === 'sorted')) this.unsupported(`${expr.name}(${k}=…)`)
    const count = (min: number, max = min) => {
      if (args.length < min || args.length > max) {
        this.fail(`${expr.name}() needs ${min === max ? min : `${min} to ${max}`} thing${max === 1 ? '' : 's'} inside the ( ).`)
      }
    }
    switch (expr.name) {
      case 'range': {
        count(1, 3)
        const n = args.map((a) => this.whole(a))
        const [start, stop, step] = n.length === 1 ? [0, n[0], 1] : [n[0], n[1], n[2] ?? 1]
        if (step === 0) this.fail('range() step cannot be zero.')
        if (Math.abs((stop - start) / step) > MAX_ITEMS) this.fail('That range is too big. Try a smaller number.')
        const out: number[] = []
        for (let i = start; step > 0 ? i < stop : i > stop; i += step) out.push(i)
        return out
      }
      case 'len':
        count(1)
        if (isDict(args[0])) return args[0].entries.length
        if (typeof args[0] === 'string' || Array.isArray(args[0])) return args[0].length
        return this.fail('len() works on lists, text and dictionaries.')
      case 'append': {
        count(2)
        const list = args[0]
        if (!Array.isArray(list)) this.fail('append() needs a list first.')
        list.push(args[1])
        this.marks(list, args[1], flags[1], list.length === 1)
        this.touched(expr.args[0], list.length - 1, `Add ${show(args[1])} to the end of ${describe(expr.args[0])}`)
        return null
      }
      case 'int':
      case 'float': {
        count(1)
        const v = args[0]
        if (typeof v === 'string') {
          const n = Number(v.trim())
          const ok = expr.name === 'int' ? /^\s*[-+]?\d+\s*$/.test(v) : v.trim() !== '' && !Number.isNaN(n)
          if (!ok) this.fail(`I can't turn ${show(v)} into a number.`)
          return n
        }
        return expr.name === 'int' ? Math.trunc(this.num(v)) : this.num(v)
      }
      case 'str':
        count(0, 1)
        return args.length ? text(args[0], flags[0]) : ''
      case 'bool':
        count(1)
        return truthy(args[0])
      case 'list':
      case 'tuple': {
        count(0, 1)
        const items = args.length ? [...this.items(args[0])] : []
        return expr.name === 'tuple' ? tuple(items) : items
      }
      case 'dict':
        if (args.length) this.unsupported('dict(…)')
        return newDict()
      case 'abs':
        count(1)
        return Math.abs(this.num(args[0]))
      case 'pow':
        count(2)
        return this.num(args[0]) ** this.num(args[1])
      case 'sqrt':
        count(1)
        if (this.num(args[0]) < 0) this.fail('sqrt() needs a number that is not negative.')
        return Math.sqrt(this.num(args[0]))
      case 'floor':
        count(1)
        return Math.floor(this.num(args[0]))
      case 'ceil':
        count(1)
        return Math.ceil(this.num(args[0]))
      case 'round': {
        count(1, 2)
        const digits = args.length > 1 ? this.whole(args[1]) : 0
        return roundEven(this.num(args[0]), digits)
      }
      case 'sum':
        count(1)
        return this.items(args[0]).reduce<number>((a, b) => a + this.num(b), 0)
      case 'min':
      case 'max': {
        const items = args.length === 1 ? this.items(args[0]) : args
        if (items.length === 0) this.fail(`${expr.name}() needs at least one value.`)
        const dir = expr.name === 'min' ? -1 : 1
        return items.reduce((best, x) => (this.order(x, best) * dir > 0 ? x : best))
      }
      case 'sorted': {
        count(1)
        const out = [...this.items(args[0])].sort((a, b) => this.order(a, b))
        return truthy(kw.get('reverse') ?? false) ? out.reverse() : out
      }
      case 'reversed':
        count(1)
        return [...this.items(args[0])].reverse()
      case 'enumerate': {
        count(1, 2)
        const from = args.length > 1 ? this.whole(args[1]) : 0
        return this.items(args[0]).map((v, i) => tuple([i + from, v]))
      }
      case 'zip': {
        const lists = args.map((a) => this.items(a))
        const n = lists.length ? Math.min(...lists.map((l) => l.length)) : 0
        return Array.from({ length: n }, (_, i) => tuple(lists.map((l) => l[i])))
      }
      case 'any':
        count(1)
        return this.items(args[0]).some(truthy)
      case 'all':
        count(1)
        return this.items(args[0]).every(truthy)
      case 'ord':
        count(1)
        if (typeof args[0] !== 'string' || args[0].length !== 1) this.fail('ord() needs one letter.')
        return args[0].charCodeAt(0)
      case 'chr':
        count(1)
        return String.fromCharCode(this.whole(args[0]))
      case 'random':
        return Math.random()
      case 'randint':
      case 'randrange': {
        count(expr.name === 'randint' ? 2 : 1, 2)
        const [a, b] = args.length === 1 ? [0, this.whole(args[0])] : [this.whole(args[0]), this.whole(args[1])]
        const hi = expr.name === 'randint' ? b : b - 1
        if (hi < a) this.fail(`${expr.name}() needs the smaller number first.`)
        const v = a + Math.floor(Math.random() * (hi - a + 1))
        this.note = `Picked ${v}`
        return v
      }
      case 'choice': {
        count(1)
        const items = this.items(args[0])
        if (!items.length) this.fail('choice() needs a list with something in it.')
        return items[Math.floor(Math.random() * items.length)]
      }
      case 'shuffle': {
        count(1)
        const list = args[0]
        if (!Array.isArray(list)) this.fail('shuffle() needs a list.')
        for (let i = list.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1))
          ;[list[i], list[j]] = [list[j], list[i]]
        }
        this.note = 'Shuffle the list'
        return null
      }
    }
    return null
  }

  private callUser(fn: DefStmt, expr: Extract<Expr, { kind: 'call' }>): Value {
    const decimals = new Set<string>()
    const env: Env = new Map()
    const args = expr.args.map((a, i) => {
      const v = this.eval(a)
      if (this.decimal && fn.params[i]) decimals.add(fn.params[i].name)
      return v
    })
    if (args.length > fn.params.length) this.fail(`${fn.name}() takes ${fn.params.length} thing(s), but got ${args.length}.`)
    args.forEach((a, i) => env.set(fn.params[i].name, a))
    for (const k of expr.kwargs) {
      if (!fn.params.some((p) => p.name === k.name)) this.fail(`${fn.name}() has no input called "${k.name}".`)
      env.set(k.name, this.eval(k.value))
      if (this.decimal) decimals.add(k.name)
    }
    for (const p of fn.params) {
      if (env.has(p.name)) continue
      if (!p.fallback) this.fail(`${fn.name}() is missing a value for "${p.name}".`)
      env.set(p.name, this.eval(p.fallback))
      if (this.decimal) decimals.add(p.name)
    }
    if (this.scopes.length > MAX_DEPTH) this.fail(`${fn.name}() keeps calling itself and never stops.`)

    const callLine = this.line
    const saved = { trace: this.trace, mode: this.accessMode, loop: this.loop, pending: this.pending }
    const node = this.tree.length
    const label = `${fn.name}(${fn.params.map((p) => clip(show(env.get(p.name)!), 10)).join(', ')})`
    if (this.record && node < 400) {
      this.tree.push({ id: node, parent: this.scope.node, label, depth: this.scopes.length - 1, born: this.frames.length, dead: -1 })
    }
    this.trace = null
    this.accessMode = 'read'
    this.loop = undefined
    this.pending = []
    this.scopes.push({ fn, env, decimals, node: node < 400 ? node : -1 })
    this.changed = [...env.keys()]
    this.snap(fn.line, `Jump into ${label}`, 'call')
    this.retVal = null
    const sig = this.execBlock(fn.body)
    const result = sig === 'return' ? this.retVal : null
    this.decimal = this.retDecimal
    this.retVal = null
    this.scopes.pop()
    if (this.tree[node]) Object.assign(this.tree[node], { dead: this.frames.length, result: clip(show(result), 10) })
    this.trace = saved.trace
    this.accessMode = saved.mode
    this.loop = saved.loop
    this.pending = saved.pending
    this.changed = []
    this.line = callLine
    this.note = `Back from ${fn.name}()`
    return result
  }

  // Highlights the list cell a method just changed, and sets the narration.
  private touched(target: Expr, index: number, note: string): void {
    this.note = note
    if (target.kind !== 'name') return
    this.changed.push(target.name)
    if (index >= 0) this.pending.push({ name: target.name, index, kind: 'write' })
  }

  private method(expr: Extract<Expr, { kind: 'method' }>): Value {
    const box = this.eval(expr.target)
    const all = typeof box === 'object' && box !== null && decimalBoxes.has(box)
    const flags: boolean[] = []
    const args = expr.args.map((a) => { const v = this.eval(a); flags.push(this.decimal); return v })
    const v = this.methodInner(expr, box, args)
    const added = expr.name === 'append' ? 0 : expr.name === 'insert' ? 1 : -1
    if (added >= 0 && Array.isArray(box)) this.marks(box, args[added], flags[added], box.length === 1)
    if (all && Array.isArray(v) && /^(copy|values)$/.test(expr.name)) decimalBoxes.add(v)
    this.decimal = all && /^(pop|get)$/.test(expr.name)
    return v
  }

  private methodInner(expr: Extract<Expr, { kind: 'method' }>, box: Value, args: Value[]): Value {
    const name = expr.name
    const where = describe(expr.target)
    const kw = new Map(expr.kwargs.map((k) => [k.name, this.eval(k.value)]))
    for (const k of kw.keys()) if (!(name === 'sort' && k === 'reverse')) this.unsupported(`.${name}(${k}=…)`)
    const need = (min: number, max = min) => {
      if (args.length < min || args.length > max) this.fail(`.${name}() needs ${min === max ? min : `${min} to ${max}`} thing(s) inside the ( ).`)
    }
    const word = (i: number): string => {
      const v = args[i]
      return typeof v === 'string' ? v : this.fail(`.${name}() needs text inside the ( ).`)
    }

    if (Array.isArray(box)) {
      switch (name) {
        case 'append':
          need(1)
          box.push(args[0])
          this.touched(expr.target, box.length - 1, `Add ${show(args[0])} to the end of ${where}`)
          return null
        case 'pop': {
          need(0, 1)
          if (box.length === 0) this.fail(`${where} is empty, so there is nothing to pop.`)
          const i = this.position(args[0] ?? box.length - 1, box.length, where)
          const [v] = box.splice(i, 1)
          this.touched(expr.target, -1, `Take ${show(v)} out of ${where}`)
          return v
        }
        case 'insert': {
          need(2)
          let i = this.whole(args[0])
          if (i < 0) i = Math.max(0, i + box.length)
          i = Math.min(i, box.length)
          box.splice(i, 0, args[1])
          this.touched(expr.target, i, `Squeeze ${show(args[1])} into ${where} at position ${i}`)
          return null
        }
        case 'remove': {
          need(1)
          const i = box.findIndex((x) => same(x, args[0]))
          if (i < 0) this.fail(`${show(args[0])} is not in ${where}.`)
          box.splice(i, 1)
          this.touched(expr.target, -1, `Remove ${show(args[0])} from ${where}`)
          return null
        }
        case 'extend':
          need(1)
          box.push(...this.items(args[0]))
          this.touched(expr.target, box.length - 1, `Add more items to ${where}`)
          return null
        case 'sort':
          box.sort((a, b) => this.order(a, b))
          if (truthy(kw.get('reverse') ?? false)) box.reverse()
          this.touched(expr.target, -1, `Sort ${where}`)
          return null
        case 'reverse':
          box.reverse()
          this.touched(expr.target, -1, `Flip ${where} around`)
          return null
        case 'clear':
          box.length = 0
          this.touched(expr.target, -1, `Empty ${where}`)
          return null
        case 'copy':
          return [...box]
        case 'count':
          need(1)
          return box.filter((x) => same(x, args[0])).length
        case 'index': {
          need(1)
          const i = box.findIndex((x) => same(x, args[0]))
          return i < 0 ? this.fail(`${show(args[0])} is not in ${where}.`) : i
        }
      }
    } else if (isDict(box)) {
      const keys = box.keys!
      switch (name) {
        case 'keys':
          return [...keys]
        case 'values':
          return box.entries.map(([, v]) => v)
        case 'items':
          return box.entries.map(([, v], i) => tuple([keys[i], v]))
        case 'get':
          need(1, 2)
          return dictGet(box, args[0]) ?? args[1] ?? null
        case 'pop': {
          need(1, 2)
          const v = dictGet(box, args[0])
          if (v === undefined) return args.length > 1 ? args[1] : this.fail(`${where} has no key ${show(args[0])}.`)
          this.dictRemove(box, args[0])
          this.touched(expr.target, -1, `Take ${show(args[0])} out of ${where}`)
          return v
        }
        case 'clear':
          box.entries.length = 0
          keys.length = 0
          this.touched(expr.target, -1, `Empty ${where}`)
          return null
      }
    } else if (typeof box === 'string') {
      switch (name) {
        case 'upper':
          return box.toUpperCase()
        case 'lower':
          return box.toLowerCase()
        case 'title':
          return box.toLowerCase().replace(/[a-z]+/g, (w) => w[0].toUpperCase() + w.slice(1))
        case 'capitalize':
          return box.charAt(0).toUpperCase() + box.slice(1).toLowerCase()
        case 'strip':
          if (args.length) break
          return box.trim()
        case 'split':
          need(0, 1)
          return args.length ? box.split(word(0)) : box.split(/\s+/).filter(Boolean)
        case 'join': {
          need(1)
          const items = this.items(args[0])
          if (items.some((x) => typeof x !== 'string')) this.fail('.join() needs a list where everything is text.')
          return (items as string[]).join(box)
        }
        case 'replace':
          need(2)
          return box.split(word(0)).join(word(1))
        case 'count':
          need(1)
          return word(0) === '' ? box.length + 1 : box.split(word(0)).length - 1
        case 'find':
          need(1)
          return box.indexOf(word(0))
        case 'index': {
          need(1)
          const i = box.indexOf(word(0))
          return i < 0 ? this.fail(`${show(args[0])} is not in this text.`) : i
        }
        case 'startswith':
          need(1)
          return box.startsWith(word(0))
        case 'endswith':
          need(1)
          return box.endsWith(word(0))
        case 'isdigit':
          return /^\d+$/.test(box)
        case 'isalpha':
          return /^[A-Za-z]+$/.test(box)
        case 'isupper':
          return /[A-Z]/.test(box) && box === box.toUpperCase()
        case 'islower':
          return /[a-z]/.test(box) && box === box.toLowerCase()
      }
    } else {
      this.fail(`${where} is ${box === null ? 'None' : 'a number'}, so it has no .${name}().`)
    }
    this.unsupported(`.${name}()`)
  }

  // ---- Turtle ------------------------------------------------------------------------------

  private moveTo(x: number, y: number): void {
    const t = this.turtle
    const r = (v: number) => Math.round(v * 100) / 100
    if (t.penDown) this.lines.push({ x1: r(t.x), y1: r(t.y), x2: r(x), y2: r(y), color: t.color, width: t.width })
    if (this.lines.length > 4000) this.fail('This drawing has too many lines.')
    t.x = x
    t.y = y
    this.filling?.push([r(x), r(y)])
  }

  private turtleCall(cmd: string, args: Value[]): Value {
    const t = this.turtle
    this.usedTurtle = true
    const n = (i: number) => (args[i] === undefined ? this.fail(`${cmd}() needs a number inside the ( ).`) : this.num(args[i]))
    const go = (dist: number) => {
      const rad = (t.angle * Math.PI) / 180
      this.moveTo(t.x + dist * Math.cos(rad), t.y + dist * Math.sin(rad))
    }
    switch (cmd) {
      case 'forward':
        go(n(0))
        this.note = `Move forward ${show(args[0])}`
        break
      case 'backward':
        go(-n(0))
        this.note = `Move backward ${show(args[0])}`
        break
      case 'left':
        t.angle += n(0)
        this.note = `Turn left ${show(args[0])}°`
        break
      case 'right':
        t.angle -= n(0)
        this.note = `Turn right ${show(args[0])}°`
        break
      case 'circle': {
        const radius = n(0)
        const sides = 36
        const step = (2 * Math.PI * Math.abs(radius)) / sides
        const turn = (360 / sides) * Math.sign(radius || 1)
        t.angle += turn / 2
        for (let i = 0; i < sides; i++) {
          go(step)
          t.angle += turn
        }
        t.angle -= turn / 2
        t.angle -= 360 * Math.sign(radius || 1)
        this.note = `Draw a circle, radius ${show(args[0])}`
        break
      }
      case 'goto':
        this.moveTo(n(0), n(1))
        this.note = `Go to (${show(args[0])}, ${show(args[1])})`
        break
      case 'home':
        this.moveTo(0, 0)
        this.note = 'Go back to the middle'
        break
      case 'setheading':
        t.angle = n(0)
        this.note = `Point to ${show(args[0])}°`
        break
      case 'penup':
        t.penDown = false
        this.note = 'Lift the pen up'
        break
      case 'pendown':
        t.penDown = true
        this.note = 'Put the pen down'
        break
      case 'color':
        if (typeof args[0] !== 'string') this.fail('color() needs a color name in quotes, like "red".')
        t.color = args[0]
        this.note = `Use the color ${args[0]}`
        break
      case 'width':
        t.width = Math.min(40, Math.max(1, n(0)))
        this.note = `Pen size ${t.width}`
        break
      case 'begin_fill':
        this.filling = [[t.x, t.y]]
        this.note = 'Start filling'
        break
      case 'end_fill':
        if (this.filling && this.filling.length > 2) this.fills.push({ points: this.filling, color: t.color })
        this.filling = null
        this.note = 'Fill the shape with color'
        break
      case 'hide':
        t.hidden = true
        this.note = 'Hide the turtle'
        break
      case 'show':
        t.hidden = false
        this.note = 'Show the turtle'
        break
      case 'clear':
        this.lines = []
        this.fills = []
        Object.assign(t, { x: 0, y: 0 })
        this.note = 'Clear the drawing'
        break
      default:
        this.note = 'Turtle setting'
    }
    return null
  }

  // ---- Small helpers -------------------------------------------------------------------------

  private items(v: Value, message = 'I expected a list here.'): Value[] {
    if (Array.isArray(v)) return v
    if (typeof v === 'string') return [...v]
    if (isDict(v)) return v.keys!
    return this.fail(message)
  }

  private num(v: Value): number {
    if (typeof v === 'number') return v
    if (typeof v === 'boolean') return v ? 1 : 0
    return this.fail(
      typeof v === 'string'
        ? `${show(v)} is text, not a number. Turn it into a number with int( ).`
        : v === null
          ? 'This value is None (nothing). Did a function forget to "return"?'
          : 'I expected a number here.',
    )
  }

  private whole(v: Value): number {
    const n = this.num(v)
    return Number.isInteger(n) ? n : this.fail('I need a whole number here, like 0, 1 or 2.')
  }

  private position(v: Value, length: number, name: string): number {
    const i = this.whole(v)
    const at = i < 0 && !this.java ? i + length : i
    if (at < 0 || at >= length) {
      this.fail(length ? `Position ${i} is outside ${name}. The last position is ${length - 1}.` : `${name} is empty.`)
    }
    return at
  }

  private dictSet(d: DictValue, key: Value, value: Value): void {
    if (typeof key === 'object' && key !== null && !tuples.has(key)) this.fail('A list or dictionary cannot be a key.')
    const i = d.keys!.findIndex((k) => same(k, key))
    if (i >= 0) d.entries[i][1] = value
    else {
      d.keys!.push(key)
      d.entries.push([typeof key === 'string' ? key : show(key), value])
    }
  }

  private dictRemove(d: DictValue, key: Value): void {
    const i = d.keys!.findIndex((k) => same(k, key))
    if (i < 0) this.fail(`There is no key ${show(key)}.`)
    d.keys!.splice(i, 1)
    d.entries.splice(i, 1)
  }

  private format(v: Value, spec: string, isDecimal: boolean): string {
    if (!spec) return text(v, isDecimal)
    const m = /^(?:(.)?([<>^]))?(0)?(\d+)?(,)?(?:\.(\d+))?([fds%])?$/.exec(spec)
    if (!m) this.unsupported(`The format ":${spec}"`)
    const [, fill, align, zero, width, comma, digits, type] = m
    let s: string
    if (type === 'f' || type === '%' || digits !== undefined || comma) {
      if (typeof v === 'string') this.unsupported(`The format ":${spec}"`)
      const n = this.num(v) * (type === '%' ? 100 : 1)
      if (digits !== undefined && !type) this.unsupported(`The format ":${spec}"`)
      s = type === 'f' || type === '%' ? n.toFixed(Number(digits ?? 6)) : text(n, isDecimal)
      if (comma) s = s.replace(/^(-?\d+)/, (x) => x.replace(/\B(?=(\d{3})+(?!\d))/g, ','))
      if (type === '%') s += '%'
    } else s = text(v, isDecimal)
    const pad = Number(width ?? 0) - s.length
    if (pad <= 0) return s
    if (zero && !align) return s.startsWith('-') ? '-' + '0'.repeat(pad) + s.slice(1) : '0'.repeat(pad) + s
    const f = fill ?? ' '
    const side = align ?? (typeof v === 'number' ? '>' : '<')
    if (side === '<') return s + f.repeat(pad)
    if (side === '>') return f.repeat(pad) + s
    return f.repeat(Math.floor(pad / 2)) + s + f.repeat(Math.ceil(pad / 2))
  }
}

const TURTLE_ALIASES: Record<string, string> = {
  forward: 'forward', fd: 'forward', backward: 'backward', back: 'backward', bk: 'backward',
  left: 'left', lt: 'left', right: 'right', rt: 'right', circle: 'circle',
  goto: 'goto', setpos: 'goto', setposition: 'goto', home: 'home', setheading: 'setheading', seth: 'setheading',
  pen_up: 'penup', penup: 'penup', pu: 'penup', up: 'penup', pen_down: 'pendown', pendown: 'pendown', pd: 'pendown', down: 'pendown',
  color: 'color', pencolor: 'color', fillcolor: 'color', width: 'width', pensize: 'width',
  begin_fill: 'begin_fill', end_fill: 'end_fill', hideturtle: 'hide', ht: 'hide', showturtle: 'show', st: 'show',
  clear: 'clear', speed: 'noop', done: 'noop', mainloop: 'noop', bgcolor: 'noop', shape: 'noop',
}

const BUILTINS = new Set([
  'print', 'range', 'len', 'append', 'int', 'float', 'str', 'bool', 'list', 'tuple', 'dict', 'abs', 'pow', 'sqrt',
  'floor', 'ceil', 'round', 'sum', 'min', 'max', 'sorted', 'reversed', 'enumerate', 'zip', 'any', 'all', 'ord', 'chr',
  'random', 'randint', 'randrange', 'choice', 'shuffle',
])

const PYTHON_ONLY = new Set([
  'input', 'type', 'isinstance', 'set', 'frozenset', 'map', 'filter', 'iter', 'next', 'open', 'repr', 'hex', 'bin', 'oct',
  'divmod', 'id', 'dir', 'hash', 'format', 'eval', 'exec', 'object', 'super', 'complex', 'bytes', 'callable', 'getattr', 'setattr',
  'hasattr', 'vars', 'help', 'slice', 'sample', 'uniform', 'seed', 'sin', 'cos', 'tan', 'log', 'log2', 'log10', 'gcd', 'lcm',
  'factorial', 'radians', 'degrees', 'hypot', 'exp', 'trunc', 'Turtle', 'Screen', 'write', 'dot', 'stamp', 'xcor', 'ycor', 'tracer', 'update',
])

// ---- Pure value helpers ----------------------------------------------------------------

function newDict(): DictValue {
  return { __kind__: 'dict', entries: [], keys: [] }
}

function dictGet(d: DictValue, key: Value): Value | undefined {
  const i = d.keys!.findIndex((k) => same(k, key))
  return i < 0 ? undefined : d.entries[i][1]
}

function truthy(v: Value): boolean {
  if (Array.isArray(v)) return v.length > 0
  if (isObj(v)) return true
  if (v !== null && typeof v === 'object') return v.entries.length > 0
  return Boolean(v)
}

function same(a: Value, b: Value): boolean {
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => same(x, b[i]))
  if (a !== null && b !== null && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a) && !Array.isArray(b) && !isObj(a) && !isObj(b)) {
    return a.keys!.length === b.keys!.length && a.keys!.every((k, i) => {
      const other = dictGet(b, k)
      return other !== undefined && same(a.entries[i][1], other)
    })
  }
  if (typeof a === 'boolean' && typeof b === 'number') return Number(a) === b
  if (typeof b === 'boolean' && typeof a === 'number') return Number(b) === a
  return a === b
}

export function copyValue(v: Value, depth = 0): Value {
  if (depth > 6) return '…'
  if (Array.isArray(v)) return v.map((x) => copyValue(x, depth + 1))
  if (isObj(v)) return v
  if (v !== null && typeof v === 'object') return { ...v, entries: v.entries.map(([k, x]) => [k, copyValue(x, depth + 1)]), keys: undefined }
  return v
}

function roundEven(n: number, digits: number): number {
  const f = 10 ** digits
  const x = n * f
  const r = Math.round(x)
  const isTie = Math.abs(x % 1) === 0.5 && digits === 0
  if (isTie) return 2 * Math.round(x / 2)
  return digits > 0 ? Number(n.toFixed(digits)) : r / f
}

function clip(s: string, n: number): string {
  return s.length <= n ? s : s.slice(0, n - 1) + '…'
}

// Short text for narration.
function show(v: Value, whenNull = 'None'): string {
  return v === null ? whenNull : clip(formatValue(v), 32)
}

function describe(e: Expr): string {
  return e.kind === 'name' ? e.name : e.kind === 'index' ? exprText(e) : 'the list'
}

function exprText(e: Expr): string {
  return filledText(e, null)
}

// Writes an expression as code. With `seen`, names and lookups become their values.
function filledText(e: Expr, seen: Map<Expr, Value> | null): string {
  const known = seen?.get(e)
  const go = (x: Expr) => filledText(x, seen)
  switch (e.kind) {
    case 'binary':
      return `${go(e.left)} ${e.op} ${go(e.right)}`
    case 'compare':
      return go(e.first) + e.rest.map((r) => ` ${r.op} ${go(r.right)}`).join('')
    case 'unary':
      return e.op === 'not' ? `not ${go(e.operand)}` : `-${go(e.operand)}`
    case 'num':
      return formatNumber(e.value)
    case 'str':
      return `"${e.value}"`
    case 'bool':
      return e.value ? 'True' : 'False'
    case 'none':
      return 'None'
  }
  if (known !== undefined) return clip(formatValue(known), 22)
  if (seen) return '…' // never needed (short-circuit)
  if (e.kind === 'name') return e.name
  if (e.kind === 'index') return `${go(e.target)}[${go(e.index)}]`
  return '…'
}

// Whole numbers stay whole; long decimals are trimmed so they stay readable.
function formatNumber(n: number): string {
  if (Number.isInteger(n)) return Math.abs(n) < 1e21 ? BigInt(n).toString() : String(n)
  return String(Math.round(n * 10000) / 10000)
}

// Java writes true and null where Python writes True and None.
let shownAs = { yes: 'True', no: 'False', none: 'None' }
export function valueWords(java: boolean): void {
  shownAs = java ? { yes: 'true', no: 'false', none: 'null' } : { yes: 'True', no: 'False', none: 'None' }
}

// How values look in the visualiser.
export function formatValue(v: Value): string {
  if (v === null) return shownAs.none
  if (typeof v === 'number') return formatNumber(v)
  if (typeof v === 'string') return `"${v}"`
  if (typeof v === 'boolean') return v ? shownAs.yes : shownAs.no
  if (Array.isArray(v)) return tuples.has(v) ? `(${v.map(formatValue).join(', ')}${v.length === 1 ? ',' : ''})` : sets.has(v) ? `{${v.map(formatValue).join(', ')}}` : `[${v.map(formatValue).join(', ')}]`
  if (isObj(v)) return v.text
  return `{${v.entries.map(([k, x]) => `${k}: ${formatValue(x)}`).join(', ')}}`
}

// How Python itself writes values inside a printed list or dictionary.
function pyRepr(v: Value, isDecimal = false): string {
  if (v === null) return 'None'
  if (typeof v === 'boolean') return v ? 'True' : 'False'
  if (typeof v === 'string') {
    const q = v.includes("'") && !v.includes('"') ? '"' : "'"
    return q + v.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').split(q).join('\\' + q) + q
  }
  if (Array.isArray(v)) return tuples.has(v) ? `(${v.map((x) => pyRepr(x, decimalBoxes.has(v))).join(', ')}${v.length === 1 ? ',' : ''})` : `[${v.map((x) => pyRepr(x, decimalBoxes.has(v))).join(', ')}]`
  if (isObj(v)) return v.text
  if (v !== null && typeof v === 'object') return `{${v.entries.map(([, x], i) => `${pyRepr(v.keys![i])}: ${pyRepr(x, decimalBoxes.has(v))}`).join(', ')}}`
  if (isDecimal && typeof v === 'number' && Number.isInteger(v)) return Math.abs(v) < 1e16 ? `${Object.is(v, -0) ? '-0' : formatNumber(v)}.0` : v.toExponential()
  // Printed decimals show every digit, as in Python; the pictures round them.
  if (typeof v === 'number' && !Number.isInteger(v) && Number.isFinite(v)) return String(v).replace(/e([+-])(\d)$/, 'e$10$2')
  return formatValue(v)
}

function text(v: Value, isDecimal = false): string {
  return typeof v === 'string' ? v : pyRepr(v, isDecimal)
}

// ---- Public entry point --------------------------------------------------------------

export function run(source: string, options: RunOptions = {}): RunResult {
  const result: RunResult = {
    frames: [], tree: [], output: [], error: null, errorLine: null, unsupported: false, truncated: false, probes: [],
  }
  const failed = (e: unknown) => {
    if (e instanceof ParseError || e instanceof RuntimeError) {
      result.error = e.message
      result.errorLine = e.line
      result.unsupported = e.unsupported
    } else if (e instanceof RangeError) {
      result.error = 'This program goes too deep. Check for a function that keeps calling itself.'
    } else {
      result.error = 'Something went wrong while running.'
      result.unsupported = true
    }
  }

  const engine = new Interpreter(options)
  try {
    const program = parse(source)
    engine.run(program, /^\s*(import|from)\s+turtle\b/m.test(source))
    result.probes = (options.probes ?? []).map((p) => engine.probe(p))
  } catch (e) {
    failed(e)
  }
  // Keep the steps recorded so far, so the learner can see where it stopped.
  return { ...result, frames: engine.frames, tree: engine.tree, output: engine.output, truncated: engine.truncated }
}
