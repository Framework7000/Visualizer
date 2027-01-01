// Turns the Java that school courses use into Python, statement by statement,
// so the same engine can run and animate it. `map` says which Java line every
// Python line came from. Java is typed, so types are followed all the way
// through: whole-number division, text joining and char maths behave as in Java.

export class JavaError extends Error {
  constructor(message: string, readonly line: number) { super(message) }
}

export interface Translation {
  python: string
  map: number[] // map[pythonLine - 1] = Java line (0 = added by us)
  full: boolean // uses classes, so the full Python engine has to run it
}

// ---- Tokens -------------------------------------------------------------------

interface Tok { t: 'id' | 'num' | 'str' | 'char' | 'op' | 'end'; v: string; line: number }

const OPS = ['>>>=', '<<=', '>>=', '>>>', '...', '->', '::', '++', '--', '&&', '||', '==', '!=', '<=', '>=', '+=', '-=', '*=', '/=', '%=', '<<', '&=', '|=', '^=']
const ESC: Record<string, string> = { n: '\n', t: '\t', '"': '"', "'": "'", '\\': '\\', '0': '\0', r: '' }

function tokens(src: string): Tok[] {
  const out: Tok[] = []
  let i = 0
  let line = 1
  while (i < src.length) {
    const c = src[i]
    if (c === '\n') { line++; i++; continue }
    if (/\s/.test(c)) { i++; continue }
    if (src.startsWith('//', i)) { while (i < src.length && src[i] !== '\n') i++; continue }
    if (src.startsWith('/*', i)) {
      const end = src.indexOf('*/', i + 2)
      if (end < 0) throw new JavaError('This comment is missing its */ at the end.', line)
      line += src.slice(i, end).split('\n').length - 1
      i = end + 2
      continue
    }
    if (c === '"' || c === "'") {
      if (src.startsWith('"""', i)) throw new JavaError('Text blocks with """ are not supported here yet.', line)
      let s = ''
      let j = i + 1
      while (j < src.length && src[j] !== c && src[j] !== '\n') {
        if (src[j] === '\\') { if (!(src[j + 1] in ESC)) throw new JavaError(`I don't know the code \\${src[j + 1]}.`, line); s += ESC[src[j + 1]]; j += 2 } else s += src[j++]
      }
      if (src[j] !== c) throw new JavaError('This text is missing a closing quote.', line)
      if (c === "'" && s.length !== 1) throw new JavaError("Single quotes hold exactly one letter, like 'a'. Use \" \" for text.", line)
      out.push({ t: c === '"' ? 'str' : 'char', v: s, line })
      i = j + 1
      continue
    }
    const num = /^(?:0[xX][\da-fA-F_]+|0[bB][01_]+|(?:\d[\d_]*)?\.?\d[\d_]*(?:\.(?!\w))?(?:[eE][-+]?\d+)?)[lLdDfF]?/.exec(src.slice(i))
    if (num && (/\d/.test(c) || (c === '.' && /\d/.test(src[i + 1] ?? '')))) { out.push({ t: 'num', v: num[0], line }); i += num[0].length; continue }
    const id = /^[A-Za-z_$][\w$]*/.exec(src.slice(i))
    if (id) { out.push({ t: 'id', v: id[0], line }); i += id[0].length; continue }
    const op = OPS.find((o) => src.startsWith(o, i)) ?? c
    if (op.length === 1 && !'(){}[];,.=+-*/%<>!&|^~?:@'.includes(op)) throw new JavaError(`I don't understand the symbol ${op}`, line)
    // ">>" is split so that List<List<Integer>> reads as two brackets.
    out.push({ t: 'op', v: op, line })
    i += op.length
  }
  out.push({ t: 'end', v: 'the end of the program', line })
  return out
}

// ---- Types ----------------------------------------------------------------------

type Type = { k: 'int' | 'double' | 'boolean' | 'char' | 'String' | 'void' | 'null' | 'any' } | { k: 'arr' | 'list'; of: Type } | { k: 'map'; key: Type; of: Type; sorted: boolean } | { k: 'obj'; name: string }
const INT: Type = { k: 'int' }
const DOUBLE: Type = { k: 'double' }
const BOOL: Type = { k: 'boolean' }
const CHAR: Type = { k: 'char' }
const STR: Type = { k: 'String' }
const VOID: Type = { k: 'void' }
const ANY: Type = { k: 'any' }
const SIMPLE: Record<string, Type> = {
  int: INT, long: INT, short: INT, byte: INT, Integer: INT, Long: INT, double: DOUBLE, float: DOUBLE, Double: DOUBLE,
  boolean: BOOL, Boolean: BOOL, char: CHAR, Character: CHAR, String: STR, void: VOID, Object: ANY, var: ANY,
}
const PRIMITIVE = new Set(['int', 'long', 'short', 'byte', 'double', 'float', 'boolean', 'char'])
const MODIFIERS = new Set(['public', 'private', 'protected', 'static', 'final', 'abstract'])
const RESERVED = new Set(['print', 'len', 'range', 'str', 'int', 'float', 'list', 'sum', 'min', 'max', 'abs', 'math', 'random', 'and', 'or', 'not', 'is', 'in', 'def', 'del', 'from', 'pass', 'lambda', 'None', 'True', 'False', 'elif', 'global', 'with', 'as', 'dict', 'set', 'ord', 'chr', 'round', 'pow', 'bool', 'left', 'right', 'forward', 'back', 'color', 'circle', 'up', 'down', 'clear', 'width', 'home', 'speed', 'done', 'sorted', 'append', 'tuple', 'floor', 'ceil', 'sqrt', 'yield', 'raise', 'except', 'nonlocal', 'choice', 'shape'])
const name = (t: Type): string => (t.k === 'arr' ? `${name(t.of)}[]` : t.k === 'list' ? 'ArrayList' : t.k === 'map' ? 'Map' : t.k === 'obj' ? t.name : t.k)
const zero = (t: Type) => (t.k === 'int' ? '0' : t.k === 'double' ? '0.0' : t.k === 'boolean' ? 'False' : t.k === 'char' ? '" "' : 'None')

interface Ex { py: string; type: Type; p: number; literal?: number }
interface Member { type: Type; isStatic: boolean; params?: { name: string; type: Type }[]; body?: number; line: number; init?: number; isAbstract?: boolean }
interface Class { name: string; parent: string | null; faces: string[]; fields: Map<string, Member>; methods: Map<string, Member>; ctor: Member | null; line: number; isInterface: boolean }

const P = { tern: 0, or: 1, and: 2, not: 3, cmp: 4, bor: 5, xor: 6, band: 7, shift: 8, add: 9, mul: 10, unary: 11, atom: 13 }
const wrap = (e: Ex, need: number) => (e.p < need ? `(${e.py})` : e.py)
const quote = (s: string) => JSON.stringify(s).replace(/\\u0000/g, '\\0')

export function translate(source: string): Translation {
  const toks = tokens(source)
  let at = 0
  const out: string[] = []
  const map: number[] = []
  const classes = new Map<string, Class>()
  let main: Class | null = null
  let here: Class | null = null // class being written
  let inStatic = true
  let returns: Type = VOID
  let depth = 0
  const scopes: Map<string, Type>[] = []
  const loops: { update: [string, number][] }[] = []
  let globalsUsed = new Set<string>()
  let full = false
  const needs = new Set<string>()

  // ---- Reading ------------------------------------------------------------------
  const peek = (n = 0) => toks[Math.min(at + n, toks.length - 1)]
  const is = (v: string, n = 0) => peek(n).v === v && peek(n).t !== 'str' && peek(n).t !== 'char'
  const line = () => peek().line
  const fail = (m: string, l = line()): never => { throw new JavaError(m, l) }
  const take = (v: string) => { if (is(v)) { at++; return true } return false }
  const expect = (v: string) => {
    if (take(v)) return
    const before = toks[at - 1]
    if (v === ';') fail(`This line needs a ; at the end.`, before?.line)
    if (peek().t === 'end') fail(`A ${v} is missing. Check that every { has its own }.`, before?.line)
    fail(`I expected ${v} here, but found ${peek().v}`)
  }
  const ident = (what = 'a name') => { const k = peek(); if (k.t !== 'id') fail(`I expected ${what} here, but found ${k.v}`); at++; return k.v }
  const py = (n: string) => (RESERVED.has(n) ? `${n}_` : n)
  const emit = (text: string, l: number) => { out.push('    '.repeat(depth) + text); map.push(l) }

  // Reads a type, or returns null and stays put.
  function type(): Type | null {
    const start = at
    if (peek().t !== 'id') return null
    const n = peek().v
    at++
    let t: Type | null = SIMPLE[n] ?? null
    if (/^(ArrayList|List|LinkedList|Stack|Queue|Set|HashSet|TreeSet|Map|HashMap|TreeMap)$/.test(n)) {
      const args: Type[] = []
      if (take('<')) {
        while (!is('>')) { const a = type(); if (!a) { at = start; return null } args.push(a); if (!take(',')) break }
        if (!take('>')) { at = start; return null }
      }
      if (/Set|Stack|Queue|LinkedList/.test(n)) return fail(`${n} is not supported here yet. Try ArrayList.`)
      t = /Map/.test(n) ? { k: 'map', key: args[0] ?? ANY, of: args[1] ?? ANY, sorted: n === 'TreeMap' } : { k: 'list', of: args[0] ?? ANY }
    } else if (!t && classes.has(n)) t = { k: 'obj', name: n }
    if (!t) { at = start; return null }
    while (is('[') && is(']', 1)) { at += 2; t = { k: 'arr', of: t } }
    return t
  }
  const declares = () => { const s = at; const t = type(); const ok = !!t && peek().t === 'id' && (['=', ';', ',', ':', '['].some((v) => is(v, 1))); at = s; return ok }

  // ---- Names --------------------------------------------------------------------
  const field = (c: Class | null | undefined, n: string): [Class, Member] | null => { for (; c; c = c.parent ? classes.get(c.parent) : null) { const f = c.fields.get(n); if (f) return [c, f] } return null }
  const method = (c: Class | null | undefined, n: string): [Class, Member] | null => {
    if (!c) return null
    const m = c.methods.get(n)
    if (m) return [c, m]
    for (const up of [c.parent, ...c.faces]) { const r = up ? method(classes.get(up), n) : null; if (r) return r }
    return null
  }
  const local = (n: string) => { for (let i = scopes.length - 1; i >= 0; i--) { const t = scopes[i].get(n); if (t) return t } return null }
  const declare = (n: string, t: Type) => { if (local(n)) fail(`"${n}" already exists. Pick another name, or leave out the type to change it.`); scopes[scopes.length - 1].set(n, t) }

  function variable(n: string, l: number): Ex {
    const t = local(n)
    if (t) return { py: py(n), type: t, p: P.atom }
    const f = field(here, n)
    if (f) {
      if (f[1].isStatic) {
        if (f[0] === main) { globalsUsed.add(py(n)); return { py: py(n), type: f[1].type, p: P.atom } }
        return { py: `${f[0].name}.${py(n)}`, type: f[1].type, p: P.atom }
      }
      if (inStatic) fail(`"${n}" belongs to an object, so a static method cannot use it.`, l)
      return { py: `self.${py(n)}`, type: f[1].type, p: P.atom }
    }
    return fail(`I don't know a variable called "${n}". Declare it first, like: int ${n} = 0;`, l)
  }

  // ---- Values -------------------------------------------------------------------
  const isInt = (t: Type) => t.k === 'int' || t.k === 'char'
  const isNum = (t: Type) => isInt(t) || t.k === 'double'
  const number = (e: Ex): Ex => (e.type.k === 'char' ? { py: `ord(${e.py})`, type: INT, p: P.atom } : e)
  // Java writes things its own way: true, [Ana, Ben], 3.0
  function words(e: Ex): string {
    const t = e.type
    if (t.k === 'String' || t.k === 'char') return e.py
    if (t.k === 'boolean') return `("true" if ${e.py} else "false")`
    if (t.k === 'null') return '"null"'
    if (t.k === 'arr') return fail('Printing an array shows its address in Java. Use Arrays.toString(…).')
    if (t.k === 'map') { if (!t.sorted) noOrder(); return `"{" + ", ".join([${words({ py: 'k', type: t.key, p: P.atom })} + "=" + ${words({ py: `${wrap(e, P.atom)}[k]`, type: t.of, p: P.atom })} for k in sorted(${e.py})]) + "}"` }
    if (t.k === 'list') return listWords(e, t.of)
    return `str(${e.py})`
  }
  const listWords = (e: Ex, of: Type) => (of.k === 'int' || of.k === 'double' ? `str(${e.py})` : `"[" + ", ".join([${words({ py: 'x', type: of, p: P.atom })} for x in ${e.py}]) + "]"`)
  const noOrder = (): never => fail('A HashMap has no fixed order. Use a TreeMap to go through the keys in order.')

  function fits(e: Ex, want: Type, l: number): string {
    const have = e.type
    if (want.k === 'any' || have.k === 'any') return e.py
    if (want.k === 'double' && isInt(have)) return e.literal !== undefined ? `${e.literal}.0` : `float(${number(e).py})`
    if (want.k === 'int' && have.k === 'char') return `ord(${e.py})`
    if (want.k === 'char' && have.k === 'int' && e.literal !== undefined) return quote(String.fromCharCode(e.literal))
    if (want.k === have.k) {
      if (want.k === 'obj' && have.k === 'obj' && !extendsFrom(have.name, want.name)) fail(`A ${have.name} is not a ${want.name}.`, l)
      return e.py
    }
    if (have.k === 'null' && !PRIMITIVE.has(want.k)) return e.py
    if (want.k === 'int' && have.k === 'double') fail('A decimal does not fit in an int. Use double, or cast it with (int).', l)
    return fail(`This needs ${name(want)}, but the value is ${name(have)}.`, l)
  }
  const extendsFrom = (a: string, b: string): boolean => a === b || !!classes.get(a) && [classes.get(a)!.parent, ...classes.get(a)!.faces].some((x) => !!x && extendsFrom(x, b))

  const expr = (): Ex => {
    const c = orE()
    if (!is('?')) return c
    const l = line()
    at++
    if (c.type.k !== 'boolean') fail('The part before ? must be true or false.', l)
    const a = expr()
    expect(':')
    const b = expr()
    const t = a.type.k === 'null' ? b.type : isNum(a.type) && b.type.k === 'double' ? DOUBLE : a.type
    return { py: `${wrap({ ...a, py: fits(a, t, l) }, 1)} if ${wrap(c, 1)} else ${fits(b, t, l)}`, type: t, p: P.tern }
  }
  const bool = (e: Ex, l: number) => { if (e.type.k !== 'boolean') fail('&&, || and ! need true or false on both sides.', l) }
  const orE = (): Ex => { let a = andE(); while (is('||')) { const l = line(); at++; const b = andE(); bool(a, l); bool(b, l); a = { py: `${wrap(a, P.or)} or ${wrap(b, P.and)}`, type: BOOL, p: P.or } } return a }
  const andE = (): Ex => { let a = bits(0); while (is('&&')) { const l = line(); at++; const b = bits(0); bool(a, l); bool(b, l); a = { py: `${wrap(a, P.and)} and ${wrap(b, P.not)}`, type: BOOL, p: P.and } } return a }
  function bits(level: number): Ex {
    const op = ['|', '^', '&'][level]
    if (!op) return equal()
    let a = bits(level + 1)
    while (is(op)) {
      const l = line()
      at++
      const b = bits(level + 1)
      if (!(a.type.k === 'boolean' && b.type.k === 'boolean') && !(isInt(a.type) && isInt(b.type))) fail(`${op} needs whole numbers on both sides.`, l)
      const p = [P.bor, P.xor, P.band][level]
      a = { py: `${wrap(number(a), p)} ${op} ${wrap(number(b), p + 1)}`, type: a.type.k === 'boolean' ? BOOL : INT, p }
    }
    return a
  }
  function equal(): Ex {
    let a = order()
    while (is('==') || is('!=')) {
      const op = peek().v
      const l = line()
      at++
      const b = order()
      if (a.type.k === 'String' && b.type.k === 'String') fail('Compare text with .equals( ) in Java. == only checks if it is the same object.', l)
      if (isNum(a.type) !== isNum(b.type) && a.type.k !== 'any' && b.type.k !== 'any' && a.type.k !== 'null' && b.type.k !== 'null') fail(`I can't compare ${name(a.type)} with ${name(b.type)}.`, l)
      const [x, y] = a.type.k === 'char' && b.type.k === 'char' ? [a, b] : [number(a), number(b)]
      const isNull = a.type.k === 'null' || b.type.k === 'null'
      a = { py: `${wrap(x, P.bor)} ${isNull ? (op === '==' ? 'is' : 'is not') : op} ${wrap(y, P.bor)}`, type: BOOL, p: P.cmp }
    }
    return a
  }
  function order(): Ex {
    let a = shift()
    while (['<', '>', '<=', '>='].some((o) => is(o)) || is('instanceof')) {
      const op = peek().v
      const l = line()
      at++
      if (op === 'instanceof') { const c = ident(); a = { py: `isinstance(${a.py}, ${c})`, type: BOOL, p: P.atom }; continue }
      const b = shift()
      if (!isNum(a.type) || !isNum(b.type)) fail(`${op} compares numbers. For text, use .compareTo( ) in Java.`, l)
      const [x, y] = a.type.k === 'char' && b.type.k === 'char' ? [a, b] : [number(a), number(b)]
      a = { py: `${wrap(x, P.bor)} ${op} ${wrap(y, P.bor)}`, type: BOOL, p: P.cmp }
    }
    return a
  }
  const shift = (): Ex => {
    let a = add()
    while (is('<<') || (is('>') && is('>', 1) && !is('>', 2) && toks[at + 2]?.v !== '=')) {
      const op = is('<<') ? '<<' : '>>'
      at += op === '<<' ? 1 : 2
      const b = add()
      a = { py: `${wrap(number(a), P.shift)} ${op} ${wrap(number(b), P.add)}`, type: INT, p: P.shift }
    }
    return a
  }
  function math(op: string, a: Ex, b: Ex, l: number): Ex {
    if (op === '+' && (a.type.k === 'String' || b.type.k === 'String')) return { py: `${part(a)} + ${part(b)}`, type: STR, p: P.add }
    if (!isNum(a.type) || !isNum(b.type)) fail(`I can't use ${op} with ${name(isNum(a.type) ? b.type : a.type)}.`, l)
    const [x, y] = [number(a), number(b)]
    const t = x.type.k === 'double' || y.type.k === 'double' ? DOUBLE : INT
    if (op === '+' || op === '-') return { py: `${wrap(x, P.add)} ${op} ${wrap(y, P.mul)}`, type: t, p: P.add }
    if (t.k === 'int' && (op === '/' || op === '%')) {
      if (!full) return { py: `${wrap(x, P.mul)} ${op === '/' ? '//' : '%'} ${wrap(y, P.unary)}`, type: INT, p: P.mul }
      const q = `int(${wrap(x, P.mul)} / ${wrap(y, P.unary)})`
      return op === '/' ? { py: q, type: INT, p: P.atom } : { py: `${wrap(x, P.add)} - ${q} * ${wrap(y, P.unary)}`, type: INT, p: P.add }
    }
    if (op === '%') { needs.add('math'); return { py: `math.fmod(${x.py}, ${y.py})`, type: DOUBLE, p: P.atom } }
    return { py: `${wrap(x, P.mul)} ${op} ${wrap(y, P.unary)}`, type: t, p: P.mul }
  }
  const part = (e: Ex) => { const w = words(e); return w === e.py ? wrap(e, P.add) : w }
  const add = (): Ex => { let a = mul(); while (is('+') || is('-')) { const l = line(); const op = toks[at++].v; a = math(op, a, mul(), l) } return a }
  const mul = (): Ex => { let a = unary(); while (is('*') || is('/') || is('%')) { const l = line(); const op = toks[at++].v; a = math(op, a, unary(), l) } return a }

  function unary(): Ex {
    const l = line()
    if (take('!')) { const e = unary(); if (e.type.k !== 'boolean') fail('! works on true or false.', l); return { py: `not ${wrap(e, P.cmp)}`, type: BOOL, p: P.not } }
    if (take('-')) { const e = number(unary()); if (!isNum(e.type)) fail('- needs a number.', l); return e.literal !== undefined ? { py: `-${e.py}`, type: e.type, p: P.unary, literal: -e.literal } : { py: `-${wrap(e, P.unary)}`, type: e.type, p: P.unary } }
    if (take('+')) return unary()
    if (is('++') || is('--')) fail('Put ++ or -- on a line of its own here.')
    if (is('(') && peek(1).t === 'id' && (PRIMITIVE.has(peek(1).v) || /^(String|Integer|Double)$/.test(peek(1).v) || classes.has(peek(1).v)) && is(')', 2)) {
      const to = SIMPLE[peek(1).v] ?? { k: 'obj', name: peek(1).v } as Type
      at += 3
      const e = unary()
      if (to.k === 'int') return e.type.k === 'double' ? { py: `int(${e.py})`, type: INT, p: P.atom } : number(e)
      if (to.k === 'double') return e.type.k === 'double' ? e : { py: fits(e, DOUBLE, l), type: DOUBLE, p: P.atom }
      if (to.k === 'char' && e.type.k !== 'char') return { py: `chr(${e.type.k === 'double' ? `int(${e.py})` : e.py})`, type: CHAR, p: P.atom }
      return { ...e, type: to }
    }
    return postfix()
  }

  function args(params: { name: string; type: Type }[] | undefined, what: string): string {
    const l = line()
    expect('(')
    const list: string[] = []
    while (!is(')')) {
      const e = expr()
      list.push(params?.[list.length] ? fits(e, params[list.length].type, l) : e.py)
      if (!take(',')) break
    }
    expect(')')
    if (params && params.length !== list.length) fail(`${what} needs ${params.length} value${params.length === 1 ? '' : 's'}, but got ${list.length}.`, l)
    return list.join(', ')
  }
  const values = (): Ex[] => { expect('('); const list: Ex[] = []; while (!is(')')) { list.push(expr()); if (!take(',')) break } expect(')'); return list }

  function atom(): Ex {
    const k = peek()
    const l = k.line
    if (k.t === 'num') {
      at++
      const raw = k.v.replace(/_/g, '')
      const isHex = /^0[xXbB]/.test(raw)
      const dbl = !isHex && /[.eEdDfF]/.test(raw)
      const n = Number(raw.replace(isHex ? /[lL]$/ : /[lLdDfF]$/, ''))
      return { py: dbl ? (Number.isInteger(n) ? `${n}.0` : String(n)) : String(n), type: dbl ? DOUBLE : INT, p: P.atom, literal: dbl ? undefined : n }
    }
    if (k.t === 'str') { at++; return { py: quote(k.v), type: STR, p: P.atom } }
    if (k.t === 'char') { at++; return { py: quote(k.v), type: CHAR, p: P.atom } }
    if (take('(')) { const e = expr(); expect(')'); return { ...e, py: e.p < P.atom ? `(${e.py})` : e.py, p: P.atom } }
    if (k.t !== 'id') fail(k.t === 'end' ? 'The program stops too early here.' : `I did not expect ${k.v} here.`)
    if (take('true')) return { py: 'True', type: BOOL, p: P.atom }
    if (take('false')) return { py: 'False', type: BOOL, p: P.atom }
    if (take('null')) return { py: 'None', type: { k: 'null' }, p: P.atom }
    if (take('new')) return create(l)
    if (is('this')) { at++; if (!here || inStatic) fail('"this" only works inside an object.', l); return { py: 'self', type: { k: 'obj', name: here!.name }, p: P.atom } }
    if (is('super') && is('.', 1)) {
      at += 2
      const n = ident()
      const m = method(classes.get(here?.parent ?? ''), n)
      if (!m) fail(`The parent class has no method called ${n}.`, l)
      return { py: `super().${methodName(n)}(${args(m![1].params, `${n}( )`)})`, type: m![1].type, p: P.atom }
    }
    const n = ident()
    if (is('.') && !local(n) && !field(here, n)) {
      const lib = library(n, l)
      if (lib) return lib
      const c = classes.get(n)
      if (c) {
        at++
        const mem = ident()
        if (is('(')) { const m = method(c, mem); if (!m) fail(`${n} has no method called ${mem}.`, l); return { py: `${m![0] === main ? '' : `${m![0].name}.`}${methodName(mem)}(${args(m![1].params, `${mem}( )`)})`, type: m![1].type, p: P.atom } }
        const f = field(c, mem)
        if (!f) fail(`${n} has no variable called ${mem}.`, l)
        return { py: f![0] === main ? py(mem) : `${f![0].name}.${py(mem)}`, type: f![1].type, p: P.atom }
      }
    }
    if (is('(')) {
      const m = method(here, n)
      if (!m) fail(`I don't know a method called ${n}( ).`, l)
      const [owner, mem] = m!
      if (!mem.isStatic && inStatic) fail(`${n}( ) needs an object. Make it static, or call it on an object.`, l)
      const before = !mem.isStatic ? 'self.' : owner === main ? '' : `${owner.name}.`
      return { py: `${before}${methodName(n)}(${args(mem.params, `${n}( )`)})`, type: mem.type, p: P.atom }
    }
    return variable(n, l)
  }
  const methodName = (n: string) => (n === 'toString' ? '__str__' : py(n))

  // `new` things
  function create(l: number): Ex {
    const start = at
    const n = ident('a type')
    if (SIMPLE[n] || classes.has(n)) {
      if (is('[')) {
        let t: Type = SIMPLE[n] ?? { k: 'obj', name: n }
        const sizes: string[] = []
        let dims = 0
        while (take('[')) { if (!is(']')) sizes.push(number(expr()).py); expect(']'); dims++ }
        for (let i = 0; i < dims; i++) t = { k: 'arr', of: t }
        if (is('{')) return { py: braces(t), type: t, p: P.atom }
        if (!sizes.length) fail('An array needs a size, like new int[5].', l)
        let inner = `[${sizes.length < dims ? 'None' : zero(SIMPLE[n] ?? ANY)}] * ${/^[\w.]+$/.test(sizes[sizes.length - 1]) ? sizes[sizes.length - 1] : `(${sizes[sizes.length - 1]})`}`
        for (let i = sizes.length - 2; i >= 0; i--) inner = `[${inner} for _ in range(${sizes[i]})]`
        return { py: inner, type: t, p: sizes.length > 1 ? P.atom : P.mul }
      }
      const c = classes.get(n)
      if (!c) fail(`${n} cannot be made with new.`, l)
      if (c!.isInterface) fail(`${n} is an interface, so you cannot make one directly.`, l)
      return { py: `${n}(${args(c!.ctor?.params ?? [], `new ${n}( )`)})`, type: { k: 'obj', name: n }, p: P.atom }
    }
    at = start
    if (n === 'Scanner') fail('Reading input with Scanner does not work here. Put the value into a variable instead.', l)
    if (n === 'Random') fail('Use Math.random( ) here instead of new Random( ).', l)
    if (is('<', 1) && is('>', 2)) { // new ArrayList<>()
      at += 3
      const kind = /^(ArrayList|HashMap|TreeMap)$/.test(n) ? n : fail(`${n} is not supported here yet.`, l)
      const from = values()
      return kind === 'ArrayList' ? { py: from.length && from[0].type.k !== 'int' ? `list(${from[0].py})` : '[]', type: from[0]?.type.k === 'list' ? from[0].type : { k: 'list', of: ANY }, p: P.atom } : { py: '{}', type: { k: 'map', key: ANY, of: ANY, sorted: kind === 'TreeMap' }, p: P.atom }
    }
    const t = type()
    if (!t || (t.k !== 'list' && t.k !== 'map')) return fail(`I don't know what ${n} is.`, l)
    const from = values()
    return { py: t.k === 'map' ? '{}' : from.length && from[0].type.k !== 'int' ? `list(${from[0].py})` : '[]', type: t, p: P.atom }
  }
  function braces(t: Type): string {
    if (t.k !== 'arr') return fail('{ } can only fill an array here.')
    expect('{')
    const list: string[] = []
    while (!is('}')) { const l = line(); list.push(is('{') ? braces(t.of) : fits(expr(), t.of, l)); if (!take(',')) break }
    expect('}')
    return `[${list.join(', ')}]`
  }

  // Math., Integer., Arrays. and friends. `at` is on the dot.
  function library(n: string, l: number): Ex | null {
    const call = (text: string, t: Type): Ex => ({ py: text, type: t, p: P.atom })
    if (!/^(Math|Integer|Double|String|Character|Arrays|Boolean|Collections|List)$/.test(n)) return null
    at++
    const f = ident()
    if (!is('(')) {
      if (n === 'Math' && f === 'PI') { needs.add('math'); return call('math.pi', DOUBLE) }
      if (n === 'Integer' && f === 'MAX_VALUE') return call('2147483647', INT)
      if (n === 'Integer' && f === 'MIN_VALUE') return { py: '-2147483648', type: INT, p: P.unary }
      return fail(`I don't know ${n}.${f}.`, l)
    }
    const a = values()
    const nums = a.map(number)
    const dbl = a.some((x) => x.type.k === 'double')
    const both = () => nums.map((x) => (dbl ? fits(x, DOUBLE, l) : x.py)).join(', ')
    const key = `${n}.${f}`
    const listish = () => (a[0].type.k === 'arr' || a[0].type.k === 'list' ? a[0].type.of : fail('This needs a list or an array.', l))
    switch (key) {
      case 'Math.abs': return call(`abs(${nums[0].py})`, nums[0].type)
      case 'Math.max': case 'Math.min': return call(`${f}(${both()})`, dbl ? DOUBLE : INT)
      case 'Math.pow': return call(`float(${wrap(nums[0], P.atom)} ** ${wrap(nums[1], P.atom)})`, DOUBLE)
      case 'Math.sqrt': needs.add('math'); return call(`math.sqrt(${nums[0].py})`, DOUBLE)
      case 'Math.floor': case 'Math.ceil': needs.add('math'); return call(`float(math.${f}(${nums[0].py}))`, DOUBLE)
      case 'Math.round': needs.add('math'); return call(`math.floor(${wrap(nums[0], P.add)} + 0.5)`, INT)
      case 'Math.random': needs.add('random'); return call('random.random()', DOUBLE)
      case 'Integer.parseInt': return call(`int(${a[0].py})`, INT)
      case 'Double.parseDouble': return call(`float(${a[0].py})`, DOUBLE)
      case 'Integer.toString': case 'Double.toString': case 'String.valueOf': case 'Character.toString': return { py: words(a[0]), type: STR, p: words(a[0]).startsWith('"') ? P.add : P.atom }
      case 'Integer.toBinaryString': full = true; return call(`bin(${a[0].py})[2:]`, STR)
      case 'String.format': return { py: format(a, l), type: STR, p: P.add }
      case 'Character.isDigit': return call(`${wrap(a[0], P.atom)}.isdigit()`, BOOL)
      case 'Character.isLetter': return call(`${wrap(a[0], P.atom)}.isalpha()`, BOOL)
      case 'Character.isUpperCase': return call(`${wrap(a[0], P.atom)}.isupper()`, BOOL)
      case 'Character.toUpperCase': return call(`${wrap(a[0], P.atom)}.upper()`, CHAR)
      case 'Character.toLowerCase': return call(`${wrap(a[0], P.atom)}.lower()`, CHAR)
      case 'Arrays.toString': return { py: listWords(a[0], listish()), type: STR, p: P.add }
      case 'Arrays.deepToString': return call(`str(${a[0].py})`, STR)
      case 'Arrays.sort': case 'Collections.sort': return call(`${wrap(a[0], P.atom)}.sort()`, VOID)
      case 'Collections.max': case 'Collections.min': return call(`${f}(${a[0].py})`, listish())
      case 'Arrays.asList': case 'List.of': return call(`[${a.map((x) => x.py).join(', ')}]`, { k: 'list', of: a[0]?.type ?? ANY })
    }
    return fail(`${key}( ) is not supported here yet.`, l)
  }

  function format(a: Ex[], l: number): string {
    if (!a.length || a[0].type.k !== 'String' || !/^"/.test(a[0].py)) return fail('The first part must be text, like "%d points".', l)
    const text = JSON.parse(a[0].py) as string
    const rest = a.slice(1)
    const parts: string[] = []
    let i = 0
    for (const m of text.matchAll(/%(-)?(0)?(\d+)?(?:\.(\d+))?([a-zA-Z%])|[^%]+|%/g)) {
      const [all, minus, zeroPad, width, digits, kind] = m
      if (!kind) { parts.push(quote(all)); continue }
      if (kind === 'n' || kind === '%') { parts.push(quote(kind === 'n' ? '\n' : '%')); continue }
      const e = rest[i++] ?? fail(`"${text}" needs more values after it.`, l)
      if (kind === 'd' && !isInt(e.type)) fail('%d is for whole numbers. Use %.2f for decimals.', l)
      if (kind === 'f' && e.type.k !== 'double') fail('%f is for decimals. Use %d for whole numbers.', l)
      if (!/[dfsbc]/.test(kind)) fail(`%${kind} is not supported here yet.`, l)
      const spec = (minus ? '<' : width && !zeroPad ? '>' : '') + (zeroPad ?? '') + (width ?? '') + (kind === 'f' ? `.${digits ?? 6}f` : '')
      if (!spec) parts.push(part(e))
      else {
        const inner = kind === 'd' || kind === 'f' ? e.py : words(e)
        parts.push(inner.includes('"') ? fail('Put this value into a variable first, then format it.', l) : `f"{${inner}:${spec}}"`)
      }
    }
    return parts.join(' + ') || '""'
  }

  function postfix(): Ex {
    let e = atom()
    for (;;) {
      const l = line()
      if (take('[')) {
        const i = number(expr())
        expect(']')
        if (e.type.k !== 'arr') { fail(e.type.k === 'list' ? 'An ArrayList uses .get( ), not [ ].' : e.type.k === 'String' ? 'Text uses .charAt( ), not [ ].' : 'Only arrays use [ ].', l) } else {
          if (i.type.k !== 'int') fail('A position must be a whole number.', l)
          e = { py: `${wrap(e, P.atom)}[${i.py}]`, type: e.type.of, p: P.atom }
        }
      } else if (is('.') ) {
        at++
        const n = ident()
        e = is('(') ? invoke(e, n, l) : member(e, n, l)
      } else return e
    }
  }
  function member(e: Ex, n: string, l: number): Ex {
    if (n === 'length' && e.type.k === 'arr') return { py: `len(${e.py})`, type: INT, p: P.atom }
    if (n === 'length' && e.type.k === 'String') fail('For text, write .length( ) with brackets.', l)
    const f = e.type.k === 'obj' ? field(classes.get(e.type.name), n) : null
    if (!f) return fail(`${name(e.type)} has no variable called ${n}.`, l)
    return { py: `${wrap(e, P.atom)}.${py(n)}`, type: f[1].type, p: P.atom }
  }

  function invoke(e: Ex, n: string, l: number): Ex {
    const t = e.type
    const o = wrap(e, P.atom)
    const call = (text: string, ty: Type, p = P.atom): Ex => ({ py: text, type: ty, p })
    if (t.k === 'obj') {
      const m = method(classes.get(t.name), n)
      if (!m) { if (n === 'equals') { const a = values(); return call(`${o} is ${wrap(a[0], P.bor)}`, BOOL, P.cmp) } fail(`${t.name} has no method called ${n}( ).`, l) }
      return call(`${o}.${methodName(n)}(${args(m![1].params, `${n}( )`)})`, m![1].type)
    }
    const a = values()
    const num = (i: number) => (a[i] ? number(a[i]) : fail(`${n}( ) needs a value.`, l))
    if (t.k === 'String') {
      switch (n) {
        case 'length': return call(`len(${e.py})`, INT)
        case 'charAt': return call(`${o}[${num(0).py}]`, CHAR)
        case 'substring': return call(`${o}[${num(0).py}:${a[1] ? num(1).py : ''}]`, STR)
        case 'indexOf': return call(`${o}.find(${a[0].py})`, INT)
        case 'equals': return call(`${wrap(e, P.bor)} == ${wrap(a[0], P.bor)}`, BOOL, P.cmp)
        case 'equalsIgnoreCase': return call(`${o}.lower() == ${wrap(a[0], P.atom)}.lower()`, BOOL, P.cmp)
        case 'contains': return call(`${wrap(a[0], P.bor)} in ${wrap(e, P.bor)}`, BOOL, P.cmp)
        case 'isEmpty': return call(`len(${e.py}) == 0`, BOOL, P.cmp)
        case 'toUpperCase': return call(`${o}.upper()`, STR)
        case 'toLowerCase': return call(`${o}.lower()`, STR)
        case 'trim': case 'strip': return call(`${o}.strip()`, STR)
        case 'replace': return call(`${o}.replace(${a[0].py}, ${a[1].py})`, STR)
        case 'startsWith': return call(`${o}.startswith(${a[0].py})`, BOOL)
        case 'endsWith': return call(`${o}.endswith(${a[0].py})`, BOOL)
        case 'repeat': return call(`${o} * ${wrap(num(0), P.unary)}`, STR, P.mul)
        case 'toCharArray': return call(`list(${e.py})`, { k: 'arr', of: CHAR })
        case 'split': return /^"[^\\^$.|?*+()[\]{}]+"$/.test(a[0].py) ? call(`${o}.split(${a[0].py})`, { k: 'arr', of: STR }) : fail('split( ) works with simple text here, like split(" ").', l)
      }
      return fail(`${n}( ) for text is not supported here yet.`, l)
    }
    if (t.k === 'list') {
      const v = (i: number) => (a[i] ? fits(a[i], t.of, l) : fail(`${n}( ) needs a value.`, l))
      switch (n) {
        case 'size': return call(`len(${e.py})`, INT)
        case 'get': return call(`${o}[${num(0).py}]`, t.of)
        case 'add': return a.length > 1 ? call(`${o}.insert(${num(0).py}, ${v(1)})`, VOID) : call(`${o}.append(${v(0)})`, VOID)
        case 'set': return call(`${o}[${num(0).py}] = ${v(1)}`, VOID, -1)
        case 'remove': return a[0]?.type.k === 'int' ? call(`${o}.pop(${a[0].py})`, t.of) : call(`${o}.remove(${v(0)})`, VOID)
        case 'contains': return call(`${wrap(a[0], P.bor)} in ${wrap(e, P.bor)}`, BOOL, P.cmp)
        case 'indexOf': return call(`${o}.index(${v(0)}) if ${wrap(a[0], P.bor)} in ${wrap(e, P.bor)} else -1`, INT, P.tern)
        case 'isEmpty': return call(`len(${e.py}) == 0`, BOOL, P.cmp)
        case 'clear': return call(`${o}.clear()`, VOID)
        case 'addAll': return call(`${o}.extend(${a[0].py})`, VOID)
      }
      return fail(`${n}( ) for an ArrayList is not supported here yet.`, l)
    }
    if (t.k === 'map') {
      const k = () => (a[0] ? fits(a[0], t.key, l) : fail(`${n}( ) needs a key.`, l))
      switch (n) {
        case 'put': return call(`${o}[${k()}] = ${fits(a[1], t.of, l)}`, VOID, -1)
        case 'get': return call(`${o}[${k()}]`, t.of)
        case 'getOrDefault': return call(`${o}.get(${k()}, ${fits(a[1], t.of, l)})`, t.of)
        case 'containsKey': return call(`${wrap(a[0], P.bor)} in ${wrap(e, P.bor)}`, BOOL, P.cmp)
        case 'size': return call(`len(${e.py})`, INT)
        case 'remove': return call(`${o}.pop(${k()}, None)`, t.of)
        case 'isEmpty': return call(`len(${e.py}) == 0`, BOOL, P.cmp)
        case 'keySet': if (!t.sorted) noOrder(); return call(`sorted(${e.py})`, { k: 'list', of: t.key })
        case 'values': if (!t.sorted) noOrder(); return call(`[${o}[k] for k in sorted(${e.py})]`, { k: 'list', of: t.of })
      }
      return fail(`${n}( ) for a map is not supported here yet.`, l)
    }
    if (n === 'equals') return call(`${wrap(e, P.bor)} == ${wrap(a[0], P.bor)}`, BOOL, P.cmp)
    if (n === 'toString' && t.k === 'any') return call(`str(${e.py})`, STR)
    return fail(`${name(t)} has no method called ${n}( ).`, l)
  }

  // ---- Statements ---------------------------------------------------------------
  function body() { // one statement or a { block }, one level deeper
    depth++
    const start = out.length
    scopes.push(new Map())
    if (take('{')) { while (!is('}')) { if (peek().t === 'end') expect('}'); statement() } at++ } else statement()
    scopes.pop()
    if (out.length === start) emit('pass', toks[at - 1].line)
    depth--
  }

  // An assignment, ++ or a call, without its ending ;
  function simple(l: number): [string, number] {
    if (is('++') || is('--')) { const op = toks[at++].v; const e = postfix(); return [`${e.py} ${op[0]}= 1`, l] }
    if (is('System') && is('.', 1) && is('out', 2)) {
      at += 4
      const f = ident()
      if (!is('(')) fail(`System.out.${f} needs ( ) after it.`, l)
      const a = values()
      if (f === 'printf') { const s = format(a, l); return s.endsWith('"\\n"') ? [`print(${s.replace(/ \+ "\\n"$/, '').replace(/^"\\n"$/, '')})`, l] : [`print(${s}, end="")`, l] }
      if (f !== 'println' && f !== 'print') fail(`I don't know System.out.${f}. Try println.`, l)
      if (a.length > 1) fail(`${f}( ) prints one thing. Join text with +, not commas.`, l)
      const inner = a[0] ? (a[0].type.k === 'int' || a[0].type.k === 'double' || a[0].type.k === 'obj' ? a[0].py : words(a[0])) : ''
      return [f === 'println' ? `print(${inner})` : `print(${inner}, end="")`, l]
    }
    const e = unary()
    const op = peek().v
    if (take('++') || take('--')) { if (e.type.k === 'char') return [`${e.py} = chr(ord(${e.py}) ${op[0]} 1)`, l]; return [`${e.py} ${op[0]}= 1`, l] }
    if (take('=')) {
      const v = is('{') ? fail('Fill an array with { } only where you declare it.', l) : expr()
      if (is('=')) fail('Set one variable per line here.', l)
      return [`${e.py} = ${fits(v, e.type, l)}`, l]
    }
    if (/^[-+*/%&|^]=$/.test(op) && peek().t === 'op') {
      at++
      const v = expr()
      if (e.type.k === 'String') { if (op !== '+=') fail(`${op} does not work with text.`, l); return [`${e.py} += ${words(v)}`, l] }
      const x = math2(op[0], e, v, l)
      if (e.type.k === 'int' && x.type.k === 'double') return [`${e.py} = int(${x.py})`, l]
      if (e.type.k === 'char') return [`${e.py} = chr(${x.py})`, l]
      if ((op === '/=' || op === '%=') && e.type.k === 'int') return full ? [`${e.py} = ${x.py}`, l] : [`${e.py} ${op === '/=' ? '//=' : '%='} ${number(v).py}`, l]
      return [`${e.py} ${op} ${number(v).py}`, l]
    }
    if (!/\)$/.test(e.py) && e.p !== -1) fail(peek().t === 'id' || is(';') ? 'This line does nothing. Did you mean to use = or call a method?' : `I did not expect ${peek().v} here.`, l)
    return [e.py, l]
  }
  const math2 = (op: string, a: Ex, b: Ex, l: number): Ex => ('&|^'.includes(op) ? { py: `${number(a).py} ${op} ${number(b).py}`, type: INT, p: P.bor } : math(op, a, b, l))

  function declaration(l: number, want: Type) {
    do {
      const n = ident()
      let t = want
      while (is('[') && is(']', 1)) { at += 2; t = { k: 'arr', of: t } }
      if (take('=')) {
        const e: Ex = is('{') ? { py: braces(t), type: t, p: P.atom } : expr()
        if (t === ANY) t = e.type
        else if (e.type.k === 'void') fail('This method does not give anything back.', l)
        if (e.type.k === 'arr' && t.k === 'arr' && name(e.type) !== name(t)) fail(`This needs ${name(t)}, but the value is ${name(e.type)}.`, l)
        if (t.k === 'map' && e.type.k === 'map') t = { ...t, sorted: e.type.sorted }
        const value = fits(e, t, l)
        declare(n, t)
        emit(`${py(n)} = ${value}`, l)
      } else {
        declare(n, t)
        emit(`${py(n)} = ${zero(t)}`, l)
      }
    } while (take(','))
  }

  // Does the code from here to its end change `n`?
  function changes(from: number, to: number, n: string): boolean {
    for (let i = from; i < to; i++) {
      const k = toks[i]
      if (k.t !== 'id' || k.v !== n || toks[i - 1]?.v === '.') continue
      let j = i + 1
      if (/^(\+\+|--|[-+*/%&|^]?=)$/.test(toks[j].v) || /^(\+\+|--)$/.test(toks[i - 1]?.v ?? '')) return true
      if (toks[j].v === '.' && /^(add|remove|clear|addAll)$/.test(toks[j + 1]?.v ?? '')) return true
      while (toks[j].v === '[') j++
    }
    return false
  }
  function endOfStatement(from: number): number {
    let d = 0
    for (let i = from; i < toks.length; i++) {
      if (toks[i].t !== 'op') continue
      if ('({['.includes(toks[i].v)) d++
      if (')}]'.includes(toks[i].v)) { d--; if (d === 0 && toks[i].v === '}') return i }
      if (toks[i].v === ';' && d === 0) return i
    }
    return toks.length
  }

  function forLoop(l: number) {
    expect('(')
    scopes.push(new Map())
    if (declares()) {
      const s = at
      const t = type()!
      const n = ident()
      if (take(':')) {
        const e = expr()
        expect(')')
        if (e.type.k !== 'arr' && e.type.k !== 'list') fail('This loop needs an array or a list after the :', l)
        const of = (e.type as { of: Type }).of
        scopes[scopes.length - 1].set(n, t === ANY ? of : t)
        emit(`for ${py(n)} in ${e.py}:`, l)
        loops.push({ update: [] })
        body()
        loops.pop()
        scopes.pop()
        return
      }
      at = s
      if (rangeLoop(l)) { scopes.pop(); return }
      at = s
      const dt = type()!
      declaration(l, dt)
    } else if (!is(';')) emit(...simple(l))
    expect(';')
    const cond = is(';') ? 'True' : condition()
    expect(';')
    const update: [string, number][] = []
    while (!is(')')) { update.push(simple(l)); if (!take(',')) break }
    expect(')')
    emit(`while ${cond}:`, l)
    loops.push({ update })
    body()
    loops.pop()
    depth++
    update.forEach((u) => emit(...u))
    depth--
    scopes.pop()
  }

  // for (int i = a; i < b; i++) reads best as a Python range.
  function rangeLoop(l: number): boolean {
    if (type() !== INT) return false
    const n = ident()
    if (!take('=')) return false
    const from = expr()
    if (!take(';') || !(peek().v === n && ['<', '<=', '>', '>='].some((o) => is(o, 1)))) return false
    const op = peek(1).v
    at += 2
    const boundAt = at
    scopes[scopes.length - 1].set(n, INT)
    const to = expr()
    const boundEnd = at
    if (!take(';') || from.type.k !== 'int' || to.type.k !== 'int') { scopes[scopes.length - 1].delete(n); return false }
    let step = 0
    if (is(n) && (is('++', 1) || is('--', 1))) { step = is('++', 1) ? 1 : -1; at += 2 }
    else if ((is('++') || is('--')) && is(n, 1)) { step = is('++') ? 1 : -1; at += 2 }
    else if (is(n) && (is('+=', 1) || is('-=', 1)) && peek(2).t === 'num' && /^\d+$/.test(peek(2).v)) { step = Number(peek(2).v) * (is('+=', 1) ? 1 : -1); at += 3 }
    const good = step !== 0 && step > 0 === op.startsWith('<') && take(')')
    const end = endOfStatement(at)
    const names = toks.slice(boundAt, boundEnd).filter((k) => k.t === 'id').map((k) => k.v)
    if (!good || changes(at, end, n) || names.some((x) => x === n || changes(at, end, x)) || toks.slice(boundAt, boundEnd).some((k, i, all) => k.v === '(' && !/^(size|length|sqrt|abs|min|max)$/.test(all[i - 1]?.v ?? '(') && all[i - 1]?.t === 'id')) { scopes[scopes.length - 1].delete(n); return false }
    const extra = op === '<=' ? 1 : op === '>=' ? -1 : 0
    const stop = extra === 0 ? to.py : to.literal !== undefined ? String(to.literal + extra) : `${wrap(to, P.add)} ${extra > 0 ? '+' : '-'} 1`
    emit(`for ${py(n)} in range(${from.literal === 0 && step === 1 ? '' : `${from.py}, `}${stop}${step === 1 ? '' : `, ${step}`}):`, l)
    loops.push({ update: [] })
    body()
    loops.pop()
    return true
  }
  const condition = () => { const l = line(); const e = expr(); if (e.type.k !== 'boolean') fail(is('=') ? 'Use == to compare. A single = puts a value into a variable.' : 'This must be true or false.', l); return e.py }

  function ifElse(l: number, word: string) {
    expect('(')
    const c = condition()
    if (is('=')) fail('Use == to compare. A single = puts a value into a variable.', l)
    expect(')')
    if (is(';')) fail('Take away the ; after the if. It ends the if too early.', l)
    emit(`${word} ${c}:`, l)
    body()
    if (!is('else')) return
    const el = line()
    at++
    if (is('if')) { at++; ifElse(el, 'elif'); return }
    emit('else:', el)
    body()
  }

  function switchCase() {
    expect('(')
    const e = expr()
    expect(')')
    expect('{')
    let word = 'if'
    while (!take('}')) {
      const cl = line()
      const tests: string[] = []
      let other = false
      while (is('case') || is('default')) {
        if (take('default')) other = true
        else { at++; do tests.push(`${wrap(e, P.bor)} == ${fits(orE(), e.type, cl)}`); while (take(',')) }
        if (!take(':')) break
      }
      const arrow = take('->')
      if (!tests.length && !other) fail(`I expected case or default here, but found ${peek().v}`)
      if (other && word === 'if') fail('Put at least one case before default.', cl)
      emit(other ? 'else:' : `${word} ${tests.join(' or ')}:`, cl)
      word = 'elif'
      if (arrow) { body(); continue }
      depth++
      const start = out.length
      scopes.push(new Map())
      let stopped = false
      while (!is('case') && !is('default') && !is('}')) {
        if (peek().t === 'end') expect('}')
        if (is('break')) { at++; expect(';'); stopped = true; break }
        if (is('return')) stopped = true
        statement()
      }
      scopes.pop()
      if (out.length === start) emit('pass', cl)
      depth--
      if (!stopped && !is('}')) fail('Every case needs a break; at its end here.', cl)
    }
  }

  function statement() {
    const l = line()
    if (take(';')) return
    if (is('{')) { at++; scopes.push(new Map()); while (!is('}')) { if (peek().t === 'end') expect('}'); statement() } at++; scopes.pop(); return }
    if (take('if')) return ifElse(l, 'if')
    if (take('else')) fail('This else has no if before it.', l)
    if (take('for')) return forLoop(l)
    if (take('switch')) return switchCase()
    if (take('while')) {
      expect('(')
      const c = condition()
      expect(')')
      if (is(';')) fail('Take away the ; after the while. It makes the loop empty.', l)
      emit(`while ${c}:`, l)
      loops.push({ update: [] })
      body()
      loops.pop()
      return
    }
    if (take('do')) {
      emit('while True:', l)
      loops.push({ update: [['?', 0]] })
      body()
      loops.pop()
      const wl = line()
      expect('while')
      expect('(')
      const e = expr()
      expect(')')
      expect(';')
      depth++
      emit(`if not (${e.py}):`, wl)
      depth++
      emit('break', wl)
      depth -= 2
      return
    }
    if (take('break')) { expect(';'); if (!loops.length) fail('break only works inside a loop.', l); return emit('break', l) }
    if (take('continue')) {
      expect(';')
      const loop = loops[loops.length - 1] ?? fail('continue only works inside a loop.', l)
      if (loop.update[0]?.[0] === '?') fail('continue inside do … while is not supported here yet.', l)
      loop.update.forEach((u) => emit(...u))
      return emit('continue', l)
    }
    if (take('return')) {
      if (take(';')) return emit('return', l)
      const e = expr()
      expect(';')
      if (returns.k === 'void') fail('This method is void, so it cannot give a value back.', l)
      return emit(`return ${fits(e, returns, l)}`, l)
    }
    if (is('try') || is('throw')) fail(`${peek().v} is not supported here yet.`, l)
    if (is('super') && is('(', 1)) {
      at++
      const up = classes.get(here?.parent ?? '')
      emit(`super().__init__(${args(up?.ctor?.params ?? [], 'super( )')})`, l)
      return expect(';')
    }
    take('final')
    if (declares()) { const t = type()!; declaration(l, t); return expect(';') }
    if (peek().t === 'id' && peek(1).t === 'id' && !is('instanceof', 1)) fail(`I don't know a type called ${peek().v}.`, l)
    const s = simple(l)
    expect(';')
    emit(...s)
  }

  // ---- Classes ------------------------------------------------------------------
  function skipBlock() { let d = 0; do { if (peek().t === 'end') expect('}'); if (is('{')) d++; if (is('}')) d--; at++ } while (d > 0) }

  function readClass(): Class {
    const l = line()
    const isInterface = is('interface')
    at++
    const c: Class = { name: ident('a class name'), parent: null, faces: [], fields: new Map(), methods: new Map(), ctor: null, line: l, isInterface }
    if (take('extends')) c.parent = ident()
    if (take('implements')) do c.faces.push(ident()); while (take(','))
    classes.set(c.name, c)
    return c
  }
  function readMembers(c: Class) {
    expect('{')
    while (!take('}')) {
      if (peek().t === 'end') expect('}')
      if (take('@')) { ident(); continue }
      const l = line()
      let isStatic = false
      let isAbstract = c.isInterface
      while (MODIFIERS.has(peek().v)) { if (is('static')) isStatic = true; if (is('abstract')) isAbstract = true; at++ }
      if (is('class') || is('interface') || is('enum') || is('record')) { if (is('enum') || is('record')) fail(`${peek().v} is not supported here yet.`); at += 1; while (!is('{')) at++; skipBlock(); continue }
      const params = () => { expect('('); const ps: { name: string; type: Type }[] = []; while (!is(')')) { take('final'); const t = type() ?? fail(`I don't know a type called ${peek().v}.`); let n = ident(); if (is('[')) fail('Write the [ ] after the type, like int[] nums.'); ps.push({ name: n, type: t }); if (!take(',')) break; n = '' } expect(')'); return ps }
      if (is(c.name) && is('(', 1)) {
        at++
        if (c.ctor) fail('One constructor per class is supported here.', l)
        const ps = params()
        c.ctor = { type: VOID, isStatic: false, params: ps, body: at, line: l }
        skipBlock()
        continue
      }
      const t = type() ?? fail(peek().t === 'id' ? `I don't know a type called ${peek().v}.` : `I did not expect ${peek().v} here.`)
      const n = ident()
      if (is('(')) {
        const ps = params()
        if (c.methods.has(n)) fail(`There are two methods called ${n}. Give them different names here.`, l)
        c.methods.set(n, { type: t, isStatic, params: ps, body: is('{') ? at : undefined, line: l, isAbstract })
        if (is('{')) skipBlock()
        else expect(';')
        continue
      }
      let fieldName = n
      for (;;) {
        const m: Member = { type: t, isStatic, line: l }
        if (take('=')) { m.init = at; let d = 0; while (d > 0 || (!is(';') && !is(','))) { if (peek().t === 'end') expect(';'); if ('({['.includes(peek().v) && peek().t === 'op') d++; if (')}]'.includes(peek().v) && peek().t === 'op') d--; at++ } }
        c.fields.set(fieldName, m)
        if (!take(',')) break
        fieldName = ident()
      }
      expect(';')
    }
  }
  const initial = (m: Member): string => {
    if (m.init === undefined) return zero(m.type)
    at = m.init
    return is('{') ? braces(m.type) : fits(expr(), m.type, m.line)
  }
  function writeMethod(c: Class, n: string, m: Member, lead: () => void = () => {}) {
    at = m.body!
    inStatic = m.isStatic
    returns = m.type
    scopes.length = 0
    scopes.push(new Map((m.params ?? []).map((p) => [p.name, p.type])))
    globalsUsed = new Set()
    if (c !== main && m.isStatic) emit('@staticmethod', m.line)
    const names = [...(m.isStatic ? [] : ['self']), ...(m.params ?? []).map((p) => py(p.name))]
    emit(`def ${n}(${names.join(', ')}):`, m.line)
    const start = out.length
    depth++
    lead()
    depth--
    body()
    if (globalsUsed.size) { out.splice(start, 0, '    '.repeat(depth + 1) + `global ${[...globalsUsed].join(', ')}`); map.splice(start, 0, 0) }
  }
  function writeClass(c: Class) {
    here = c
    const ups = [c.parent, ...c.faces].filter((x): x is string => !!x)
    ups.forEach((u) => { if (!classes.has(u)) fail(`I don't know a class called ${u}.`, c.line) })
    emit(`class ${c.name}${ups.length ? `(${ups.join(', ')})` : ''}:`, c.line)
    depth++
    const start = out.length
    inStatic = true
    scopes.length = 0
    scopes.push(new Map())
    for (const [n, f] of c.fields) if (f.isStatic) emit(`${py(n)} = ${initial(f)}`, f.line)
    const own = [...c.fields].filter(([, f]) => !f.isStatic)
    const fields = () => own.forEach(([n, f]) => { const back = at; emit(`self.${py(n)} = ${initial(f)}`, f.line); at = back })
    if (c.ctor) {
      const callsSuper = toks[c.ctor.body! + 1].v === 'super' && toks[c.ctor.body! + 2].v === '('
      writeMethod(c, '__init__', c.ctor, () => { if (c.parent && !callsSuper) emit('super().__init__()', c.ctor!.line); fields() })
    } else if (own.length) {
      inStatic = false
      emit('def __init__(self):', c.line)
      depth++
      if (c.parent) emit('super().__init__()', c.line)
      fields()
      depth--
    }
    for (const [n, m] of c.methods) if (m.body !== undefined) writeMethod(c, methodName(n), m)
    if (out.length === start) emit('pass', c.line)
    depth--
  }

  // ---- The whole program ----------------------------------------------------------
  while (is('import') || is('package')) { while (!take(';')) { if (peek().t === 'end') expect(';'); at++ } }
  // First look at every class and its members, then write the code.
  const spots: [Class, number][] = []
  const begin = at
  while (peek().t !== 'end') {
    while (MODIFIERS.has(peek().v)) at++
    if (is('enum') || is('record')) fail(`${peek().v} is not supported here yet.`)
    if (!is('class') && !is('interface')) fail(peek().v === '}' ? 'There is one } too many.' : 'Java code lives inside a class, like: public class Main { … }')
    const c = readClass()
    spots.push([c, at])
    skipBlock()
  }
  if (at === begin) fail('Write a class first, like: public class Main { … }')
  // Classes written inside another class count too.
  for (let s = 0; s < spots.length; s++) {
    at = spots[s][1] + 1
    let d = 1
    while (d > 0) {
      if (d === 1 && (is('class') || is('interface')) && peek(1).t === 'id') { const c = readClass(); spots.push([c, at]); skipBlock(); continue }
      if (is('{')) d++
      if (is('}')) d--
      at++
    }
  }
  for (const [c, where] of spots) { at = where; readMembers(c) }
  for (const c of classes.values()) if (c.methods.get('main')?.isStatic) main = c
  if (!main) fail('Java starts at: public static void main(String[] args). Add it to your class.', 1)
  const mainClass = main!
  full = classes.size > 1

  for (const [c] of spots) if (c !== mainClass) writeClass(c)
  here = mainClass
  inStatic = true
  scopes.length = 0
  scopes.push(new Map())
  for (const [n, f] of mainClass.fields) if (f.isStatic) emit(`${py(n)} = ${initial(f)}`, f.line)
  for (const [n, m] of mainClass.methods) if (n !== 'main' && m.body !== undefined) writeMethod(mainClass, methodName(n), m)
  const m = mainClass.methods.get('main')!
  at = m.body! + 1
  inStatic = true
  returns = VOID
  scopes.length = 0
  scopes.push(new Map(m.params!.map((p) => [p.name, p.type])))
  while (!is('}')) { if (peek().t === 'end') expect('}'); statement() }

  const head = [...needs].map((n) => `import ${n}`)
  return { python: [...head, ...out].join('\n'), map: [...head.map(() => 0), ...map], full }
}
