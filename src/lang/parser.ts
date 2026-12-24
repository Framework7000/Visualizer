// A recursive-descent parser for the Learn engine's Python subset.
// Source -> indented logical lines -> abstract syntax tree (AST).

import { Token, tokenizeLine, TokenizeError, UnsupportedSyntax } from './tokenizer'

export class ParseError extends Error {
  line: number
  unsupported: boolean
  constructor(message: string, line: number, unsupported = false) {
    super(message)
    this.line = line
    this.unsupported = unsupported
  }
}

const unsupported = (what: string, line: number) =>
  new ParseError(`${what} needs the full Python engine.`, line, true)

// ---- AST -------------------------------------------------------------------

export interface KwArg {
  name: string
  value: Expr
}

export type Expr =
  | { kind: 'num'; value: number; decimal?: boolean }
  | { kind: 'str'; value: string }
  | { kind: 'fstr'; parts: (string | { expr: Expr; spec: string })[] }
  | { kind: 'bool'; value: boolean }
  | { kind: 'none' }
  | { kind: 'name'; name: string }
  | { kind: 'list'; elements: Expr[] }
  | { kind: 'tuple'; elements: Expr[] }
  | { kind: 'dict'; pairs: [Expr, Expr][] }
  | { kind: 'index'; target: Expr; index: Expr }
  | { kind: 'slice'; target: Expr; start: Expr | null; stop: Expr | null; step: Expr | null }
  | { kind: 'unary'; op: string; operand: Expr }
  | { kind: 'binary'; op: string; left: Expr; right: Expr }
  | { kind: 'compare'; first: Expr; rest: { op: string; right: Expr }[] }
  | { kind: 'ifexp'; cond: Expr; then: Expr; other: Expr }
  | { kind: 'comp'; element: Expr; vars: string[]; iter: Expr; cond: Expr | null }
  | { kind: 'call'; name: string; args: Expr[]; kwargs: KwArg[] }
  | { kind: 'method'; target: Expr; name: string; args: Expr[]; kwargs: KwArg[] }

export type Target =
  | { kind: 'name'; name: string }
  | { kind: 'index'; target: Expr; index: Expr }
  | { kind: 'tuple'; items: Target[] }

export interface Param {
  name: string
  fallback: Expr | null
}

export interface DefStmt {
  kind: 'def'
  name: string
  params: Param[]
  body: Stmt[]
  locals: Set<string>
  globals: Set<string>
  line: number
}

export type Stmt =
  | { kind: 'assign'; targets: Target[]; value: Expr; line: number }
  | { kind: 'augassign'; target: Target; op: string; value: Expr; line: number }
  | { kind: 'expr'; expr: Expr; line: number }
  | { kind: 'if'; branches: { cond: Expr; body: Stmt[]; line: number }[]; elseBody: Stmt[] | null; elseLine: number; line: number }
  | { kind: 'while'; cond: Expr; body: Stmt[]; line: number }
  | { kind: 'for'; vars: string[]; iter: Expr; body: Stmt[]; line: number }
  | DefStmt
  | { kind: 'return'; value: Expr | null; line: number }
  | { kind: 'del'; target: Target; line: number }
  | { kind: 'global'; names: string[]; line: number }
  | { kind: 'import'; line: number }
  | { kind: 'break' | 'continue' | 'pass'; line: number }

interface LogicalLine {
  indent: number
  tokens: Token[]
  lineNo: number
}

const MODULES = new Set(['random', 'math', 'turtle'])
const OPEN = new Set(['lparen', 'lbracket', 'lbrace'])
const CLOSE = new Set(['rparen', 'rbracket', 'rbrace'])

// ---- Entry points -----------------------------------------------------------

export function parse(source: string): Stmt[] {
  const lines = toLogicalLines(source)
  if (lines.length > 0 && lines[0].indent > 0) {
    throw new ParseError('The first line should not start with spaces.', lines[0].lineNo)
  }
  const parser = new Parser(lines)
  const program = parser.parseBlock(0)
  if (parser.pos < lines.length) {
    throw new ParseError('This line has the wrong number of spaces in front of it.', lines[parser.pos].lineNo)
  }
  return program
}

export function parseExpression(source: string): Expr {
  return new ExprParser(safeTokens(source, 1), 1).parseFull()
}

function safeTokens(raw: string, lineNo: number): Token[] {
  try {
    return tokenizeLine(raw)
  } catch (e) {
    if (e instanceof UnsupportedSyntax) throw unsupported(e.message, lineNo)
    throw new ParseError(e instanceof TokenizeError ? e.message : 'I could not read this line.', lineNo)
  }
}

function toLogicalLines(source: string): LogicalLine[] {
  const result: LogicalLine[] = []
  let open: LogicalLine | null = null // a line whose brackets are not closed yet
  let depth = 0

  source.replace(/\r\n/g, '\n').split('\n').forEach((raw, idx) => {
    const lineNo = idx + 1
    const tokens = safeTokens(raw, lineNo)
    if (tokens.length === 0) return
    for (const t of tokens) depth += OPEN.has(t.type) ? 1 : CLOSE.has(t.type) ? -1 : 0
    if (open) {
      open.tokens.push(...tokens)
    } else {
      let indent = 0
      for (const ch of raw) {
        if (ch === ' ') indent += 1
        else if (ch === '\t') indent += 4
        else break
      }
      open = { indent, tokens, lineNo }
    }
    if (depth <= 0) {
      result.push(open)
      open = null
      depth = 0
    }
  })
  if (open) throw new ParseError('A bracket was opened here but never closed.', (open as LogicalLine).lineNo)
  return result
}

// ---- Statements ---------------------------------------------------------------

class Parser {
  pos = 0
  private scopes: { locals: Set<string>; globals: Set<string> }[] = []
  constructor(private lines: LogicalLine[]) {}

  parseBlock(indent: number): Stmt[] {
    const stmts: Stmt[] = []
    while (this.pos < this.lines.length && this.lines[this.pos].indent === indent) {
      stmts.push(...this.parseStatement(indent))
    }
    if (this.pos < this.lines.length && this.lines[this.pos].indent > indent) {
      throw new ParseError('This line has too many spaces in front of it.', this.lines[this.pos].lineNo)
    }
    return stmts
  }

  private parseStatement(indent: number): Stmt[] {
    const line = this.lines[this.pos]
    const first = line.tokens[0]
    if (first.type === 'kw') {
      switch (first.value) {
        case 'if':
          return [this.parseIf(indent)]
        case 'while':
          return [this.parseWhile(indent)]
        case 'for':
          return [this.parseFor(indent)]
        case 'def':
          return [this.parseDef(indent)]
        case 'elif':
        case 'else':
          throw new ParseError(`"${first.value}" needs a matching "if" right above it.`, line.lineNo)
      }
    }
    this.pos++
    return [this.parseSimple(line.tokens, line.lineNo)]
  }

  private assigned(target: Target): Target {
    const scope = this.scopes[this.scopes.length - 1]
    if (scope) {
      if (target.kind === 'name') scope.locals.add(target.name)
      if (target.kind === 'tuple') target.items.forEach((t) => this.assigned(t))
    }
    return target
  }

  private parseSimple(tokens: Token[], line: number): Stmt {
    const first = tokens[0]
    const rest = tokens.slice(1)
    if (first.type === 'kw') {
      switch (first.value) {
        case 'break':
        case 'continue':
        case 'pass':
          if (rest.length) throw new ParseError(`"${first.value}" should be on its own.`, line)
          return { kind: first.value, line }
        case 'return':
          if (this.scopes.length === 0) throw new ParseError('"return" only works inside a function (def).', line)
          return { kind: 'return', value: rest.length ? new ExprParser(rest, line).parseTupleFull() : null, line }
        case 'global': {
          const names = rest.filter((t) => t.type === 'name').map((t) => t.value)
          const scope = this.scopes[this.scopes.length - 1]
          names.forEach((n) => scope?.globals.add(n))
          return { kind: 'global', names, line }
        }
        case 'del':
          return { kind: 'del', target: toTarget(new ExprParser(rest, line).parseFull(), line), line }
        case 'import':
        case 'from': {
          const name = rest[0]?.value ?? ''
          if (!MODULES.has(name) || tokens.some((t) => t.value === 'as')) throw unsupported(`import ${name}`, line)
          return { kind: 'import', line }
        }
      }
    }

    // Assignment (also a = b = 0, a, b = b, a and x += 1)
    const splits = topLevelAssigns(tokens)
    if (splits.length > 0) {
      const op = tokens[splits[0]].value
      const parts: Token[][] = []
      let from = 0
      for (const s of splits) {
        parts.push(tokens.slice(from, s))
        from = s + 1
      }
      parts.push(tokens.slice(from))
      if (parts[parts.length - 1].length === 0) throw new ParseError(`Something is missing after "${op}".`, line)
      if (parts[0].length === 0) throw new ParseError(`Something is missing before "${op}".`, line)
      const value = new ExprParser(parts.pop()!, line).parseTupleFull()
      const targets = parts.map((p) => this.assigned(toTarget(new ExprParser(p, line).parseTupleFull(), line)))
      if (op === '=') return { kind: 'assign', targets, value, line }
      return { kind: 'augassign', target: targets[0], op: op.slice(0, -1), value, line }
    }
    return { kind: 'expr', expr: new ExprParser(tokens, line).parseTupleFull(), line }
  }

  // Reads the body after a ":" — either on the same line or indented below.
  private parseBody(indent: number, keyword: string, header: LogicalLine, colon: number): Stmt[] {
    this.pos++
    if (colon < header.tokens.length - 1) {
      return [this.parseSimple(header.tokens.slice(colon + 1), header.lineNo)]
    }
    if (this.pos >= this.lines.length || this.lines[this.pos].indent <= indent) {
      throw new ParseError(`"${keyword}" needs a line under it that starts with 4 spaces.`, header.lineNo)
    }
    return this.parseBlock(this.lines[this.pos].indent)
  }

  private colonOf(line: LogicalLine, keyword: string): number {
    let depth = 0
    for (let i = 0; i < line.tokens.length; i++) {
      const t = line.tokens[i]
      if (OPEN.has(t.type)) depth++
      else if (CLOSE.has(t.type)) depth--
      else if (depth === 0 && t.type === 'colon') return i
    }
    throw new ParseError(`"${keyword}" lines must end with a colon ":".`, line.lineNo)
  }

  private header(keyword: string): { line: LogicalLine; colon: number; cond: Expr } {
    const line = this.lines[this.pos]
    const colon = this.colonOf(line, keyword)
    const inner = line.tokens.slice(1, colon)
    if (inner.length === 0) throw new ParseError(`"${keyword}" needs a rule to check.`, line.lineNo)
    if (topLevelAssigns(inner).length) throw new ParseError('To check if two things are equal, use "==" (two equals signs).', line.lineNo)
    return { line, colon, cond: new ExprParser(inner, line.lineNo).parseFull() }
  }

  private nextKw(indent: number): string | null {
    const l = this.lines[this.pos]
    return l && l.indent === indent && l.tokens[0].type === 'kw' ? l.tokens[0].value : null
  }

  private parseIf(indent: number): Stmt {
    const branches: { cond: Expr; body: Stmt[]; line: number }[] = []
    let elseBody: Stmt[] | null = null
    let elseLine = 0
    let kw = 'if'
    const start = this.lines[this.pos].lineNo
    do {
      const { line, colon, cond } = this.header(kw)
      branches.push({ cond, body: this.parseBody(indent, kw, line, colon), line: line.lineNo })
      kw = this.nextKw(indent) ?? ''
    } while (kw === 'elif')
    if (kw === 'else') {
      const line = this.lines[this.pos]
      const colon = this.colonOf(line, 'else')
      if (colon !== 1) throw new ParseError('"else" does not need a rule. Just write "else:".', line.lineNo)
      elseLine = line.lineNo
      elseBody = this.parseBody(indent, 'else', line, colon)
    }
    return { kind: 'if', branches, elseBody, elseLine, line: start }
  }

  private noLoopElse(indent: number): void {
    if (this.nextKw(indent) === 'else') throw unsupported('A loop with "else"', this.lines[this.pos].lineNo)
  }

  private parseWhile(indent: number): Stmt {
    const { line, colon, cond } = this.header('while')
    const body = this.parseBody(indent, 'while', line, colon)
    this.noLoopElse(indent)
    return { kind: 'while', cond, body, line: line.lineNo }
  }

  private parseFor(indent: number): Stmt {
    const line = this.lines[this.pos]
    const colon = this.colonOf(line, 'for')
    const inAt = line.tokens.findIndex((t) => t.type === 'kw' && t.value === 'in')
    if (inAt < 2 || inAt >= colon - 1) throw new ParseError('A loop should look like: for i in range(5):', line.lineNo)
    const vars = loopVars(line.tokens.slice(1, inAt), line.lineNo)
    vars.forEach((name) => this.assigned({ kind: 'name', name }))
    const iter = new ExprParser(line.tokens.slice(inAt + 1, colon), line.lineNo).parseTupleFull()
    const body = this.parseBody(indent, 'for', line, colon)
    this.noLoopElse(indent)
    return { kind: 'for', vars, iter, body, line: line.lineNo }
  }

  private parseDef(indent: number): Stmt {
    const line = this.lines[this.pos]
    if (this.scopes.length) throw unsupported('A function inside a function', line.lineNo)
    const t = line.tokens
    const colon = this.colonOf(line, 'def')
    if (t[1]?.type !== 'name' || t[2]?.type !== 'lparen' || t[colon - 1]?.type !== 'rparen') {
      throw new ParseError('A function should look like: def greet(name):', line.lineNo)
    }
    const params: Param[] = []
    for (const part of splitCommas(t.slice(3, colon - 1))) {
      if (part.length === 0) continue
      if (part[0].type !== 'name' || (part.length > 1 && part[1].value !== '=')) throw unsupported('This kind of function input', line.lineNo)
      if (part.length > 2 && /^(lbracket|lbrace|name)$/.test(part[2].type)) throw unsupported('This kind of function input', line.lineNo)
      params.push({ name: part[0].value, fallback: part.length > 1 ? new ExprParser(part.slice(2), line.lineNo).parseFull() : null })
    }
    const scope = { locals: new Set(params.map((p) => p.name)), globals: new Set<string>() }
    this.scopes.push(scope)
    const body = this.parseBody(indent, 'def', line, colon)
    this.scopes.pop()
    return { kind: 'def', name: t[1].value, params, body, ...scope, line: line.lineNo }
  }
}

// ---- Helpers --------------------------------------------------------------------

function toTarget(e: Expr, line: number): Target {
  if (e.kind === 'name') return e
  if (e.kind === 'index') return e
  if (e.kind === 'tuple' || e.kind === 'list') return { kind: 'tuple', items: e.elements.map((x) => toTarget(x, line)) }
  if (e.kind === 'slice') throw unsupported('Changing a slice', line)
  throw new ParseError('The left side of "=" must be a name, like: score = 10', line)
}

function loopVars(tokens: Token[], line: number): string[] {
  const names = tokens.filter((t) => t.type !== 'comma')
  if (names.some((t) => t.type !== 'name')) throw unsupported('This kind of loop', line)
  return names.map((t) => t.value)
}

function splitCommas(tokens: Token[]): Token[][] {
  const out: Token[][] = [[]]
  let depth = 0
  for (const t of tokens) {
    if (OPEN.has(t.type)) depth++
    else if (CLOSE.has(t.type)) depth--
    if (depth === 0 && t.type === 'comma') out.push([])
    else out[out.length - 1].push(t)
  }
  return out
}

const ASSIGN_OPS = new Set(['=', '+=', '-=', '*=', '/=', '//=', '%=', '**='])

function topLevelAssigns(tokens: Token[]): number[] {
  const out: number[] = []
  let depth = 0
  tokens.forEach((t, i) => {
    if (OPEN.has(t.type)) depth++
    else if (CLOSE.has(t.type)) depth--
    else if (depth === 0 && t.type === 'op' && ASSIGN_OPS.has(t.value)) out.push(i)
  })
  return out
}

// ---- Expressions ------------------------------------------------------------------

const COMPARISONS = new Set(['==', '!=', '<', '<=', '>', '>='])

class ExprParser {
  private pos = 0
  constructor(private tokens: Token[], private line: number) {}

  parseFull(): Expr {
    return this.finish(() => this.parseTernary())
  }

  parseTupleFull(): Expr {
    return this.finish(() => {
      const first = this.parseTernary()
      if (!this.at('comma')) return first
      const elements = [first]
      while (this.take('comma')) {
        if (this.pos >= this.tokens.length) break
        elements.push(this.parseTernary())
      }
      return { kind: 'tuple', elements }
    })
  }

  private finish(fn: () => Expr): Expr {
    if (this.tokens.length === 0) throw new ParseError('Something is missing here.', this.line)
    const expr = fn()
    if (this.pos < this.tokens.length) {
      throw new ParseError(`I got stuck at "${this.tokens[this.pos].value}".`, this.line)
    }
    return expr
  }

  private peek(offset = 0): Token | undefined {
    return this.tokens[this.pos + offset]
  }
  private at(type: string, value?: string): boolean {
    const t = this.peek()
    return !!t && t.type === type && (value === undefined || t.value === value)
  }
  private take(type: string, value?: string): boolean {
    if (!this.at(type, value)) return false
    this.pos++
    return true
  }
  private expect(type: string, what: string): void {
    if (!this.take(type)) throw new ParseError(`I was looking for ${what}.`, this.line)
  }

  parseTernary(): Expr {
    const then = this.parseOr()
    if (!this.take('kw', 'if')) return then
    const cond = this.parseOr()
    if (!this.take('kw', 'else')) throw new ParseError('A one-line "if" also needs an "else".', this.line)
    return { kind: 'ifexp', cond, then, other: this.parseTernary() }
  }

  private parseOr(): Expr {
    let left = this.parseAnd()
    while (this.take('kw', 'or')) left = { kind: 'binary', op: 'or', left, right: this.parseAnd() }
    return left
  }

  private parseAnd(): Expr {
    let left = this.parseNot()
    while (this.take('kw', 'and')) left = { kind: 'binary', op: 'and', left, right: this.parseNot() }
    return left
  }

  private parseNot(): Expr {
    if (this.take('kw', 'not')) return { kind: 'unary', op: 'not', operand: this.parseNot() }
    return this.parseComparison()
  }

  private compareOp(): string | null {
    const t = this.peek()
    if (!t) return null
    if (t.type === 'op' && COMPARISONS.has(t.value)) {
      this.pos++
      return t.value
    }
    if (this.take('kw', 'in')) return 'in'
    if (this.take('kw', 'is')) return this.take('kw', 'not') ? 'is not' : 'is'
    if (t.type === 'kw' && t.value === 'not' && this.peek(1)?.value === 'in') {
      this.pos += 2
      return 'not in'
    }
    return null
  }

  private parseComparison(): Expr {
    const first = this.parseBits()
    const rest: { op: string; right: Expr }[] = []
    let op = this.compareOp()
    while (op) {
      rest.push({ op, right: this.parseBits() })
      op = this.compareOp()
    }
    return rest.length ? { kind: 'compare', first, rest } : first
  }

  // Bit operators, loosest first: | then ^ then & then << >>
  private parseBits(level = 0): Expr {
    const ops = [['|'], ['^'], ['&'], ['<<', '>>']][level]
    if (!ops) return this.parseAdd()
    let left = this.parseBits(level + 1)
    while (this.at('op') && ops.includes(this.peek()!.value)) {
      const op = this.tokens[this.pos++].value
      left = { kind: 'binary', op, left, right: this.parseBits(level + 1) }
    }
    return left
  }

  private parseAdd(): Expr {
    let left = this.parseMul()
    while (this.at('op', '+') || this.at('op', '-')) {
      const op = this.tokens[this.pos++].value
      left = { kind: 'binary', op, left, right: this.parseMul() }
    }
    return left
  }

  private parseMul(): Expr {
    let left = this.parseUnary()
    while (this.at('op') && ['*', '/', '%', '//'].includes(this.peek()!.value)) {
      const op = this.tokens[this.pos++].value
      left = { kind: 'binary', op, left, right: this.parseUnary() }
    }
    return left
  }

  private parseUnary(): Expr {
    if (this.take('op', '-')) return { kind: 'unary', op: '-', operand: this.parseUnary() }
    if (this.take('op', '+')) return this.parseUnary()
    const base = this.parsePostfix()
    if (this.take('op', '**')) return { kind: 'binary', op: '**', left: base, right: this.parseUnary() }
    return base
  }

  private parsePostfix(): Expr {
    let expr = this.parseAtom()
    for (;;) {
      if (this.take('lbracket')) {
        expr = this.parseSubscript(expr)
      } else if (this.take('dot')) {
        const name = this.peek()
        if (name?.type !== 'name') throw new ParseError('A name should come after the dot.', this.line)
        this.pos++
        const isModule = expr.kind === 'name' && MODULES.has(expr.name)
        if (!this.take('lparen')) {
          if (isModule && name.value === 'pi') expr = { kind: 'num', value: Math.PI, decimal: true }
          else throw unsupported(`".${name.value}"`, this.line)
          continue
        }
        const { args, kwargs } = this.parseArgs()
        expr = isModule
          ? { kind: 'call', name: name.value, args, kwargs }
          : { kind: 'method', target: expr, name: name.value, args, kwargs }
      } else if (this.at('lparen')) {
        throw unsupported('This kind of call', this.line)
      } else {
        return expr
      }
    }
  }

  private parseSubscript(target: Expr): Expr {
    const parts: (Expr | null)[] = [null]
    let isSlice = false
    while (!this.at('rbracket')) {
      if (this.take('colon')) {
        isSlice = true
        parts.push(null)
      } else {
        if (!this.peek()) break
        parts[parts.length - 1] = this.parseTernary()
        if (this.at('comma')) throw unsupported('A comma inside [ ]', this.line)
        if (!this.at('colon') && !this.at('rbracket')) break
      }
    }
    this.expect('rbracket', 'a closing "]"')
    if (isSlice) return { kind: 'slice', target, start: parts[0], stop: parts[1] ?? null, step: parts[2] ?? null }
    if (!parts[0]) throw new ParseError('Put a position inside the [ ].', this.line)
    return { kind: 'index', target, index: parts[0] }
  }

  private parseAtom(): Expr {
    const t = this.peek()
    if (!t) throw new ParseError('Something is missing at the end of this line.', this.line)
    this.pos++
    switch (t.type) {
      case 'num':
        return { kind: 'num', value: Number(t.value), decimal: t.value.includes('.') }
      case 'str':
      case 'fstr': {
        let expr = this.textExpr(t)
        while (this.at('str') || this.at('fstr')) {
          expr = { kind: 'binary', op: '+', left: expr, right: this.textExpr(this.tokens[this.pos++]) }
        }
        return expr
      }
      case 'kw':
        if (t.value === 'True' || t.value === 'False') return { kind: 'bool', value: t.value === 'True' }
        if (t.value === 'None') return { kind: 'none' }
        break
      case 'name':
        if (this.take('lparen')) return { kind: 'call', name: t.value, ...this.parseArgs() }
        return { kind: 'name', name: t.value }
      case 'lparen': {
        if (this.take('rparen')) return { kind: 'tuple', elements: [] }
        const inner = this.parseTernary()
        if (this.at('comma')) {
          const elements = [inner]
          while (this.take('comma')) if (!this.at('rparen')) elements.push(this.parseTernary())
          this.expect('rparen', 'a closing ")"')
          return { kind: 'tuple', elements }
        }
        if (this.at('kw', 'for')) return this.parseComp(inner, 'rparen')
        this.expect('rparen', 'a closing ")"')
        return inner
      }
      case 'lbracket': {
        const elements: Expr[] = []
        while (!this.at('rbracket')) {
          elements.push(this.parseTernary())
          if (elements.length === 1 && this.at('kw', 'for')) return this.parseComp(elements[0], 'rbracket')
          if (!this.take('comma')) break
        }
        this.expect('rbracket', 'a closing "]"')
        return { kind: 'list', elements }
      }
      case 'lbrace': {
        const pairs: [Expr, Expr][] = []
        while (!this.at('rbrace')) {
          const key = this.parseTernary()
          if (!this.take('colon')) throw unsupported('A set { }', this.line)
          pairs.push([key, this.parseTernary()])
          if (this.at('kw', 'for')) throw unsupported('A dictionary shortcut', this.line)
          if (!this.take('comma')) break
        }
        this.expect('rbrace', 'a closing "}"')
        return { kind: 'dict', pairs }
      }
    }
    throw new ParseError(`I did not expect "${t.value}" here.`, this.line)
  }

  private parseComp(element: Expr, close: 'rbracket' | 'rparen'): Expr {
    this.take('kw', 'for')
    const start = this.pos
    while (this.peek() && !this.at('kw', 'in')) this.pos++
    const vars = loopVars(this.tokens.slice(start, this.pos), this.line)
    if (!this.take('kw', 'in')) throw new ParseError('This shortcut needs "in".', this.line)
    const iter = this.parseOr()
    const cond = this.take('kw', 'if') ? this.parseOr() : null
    if (this.at('kw', 'for') || this.at('kw', 'if')) throw unsupported('This list shortcut', this.line)
    this.expect(close, 'a closing bracket')
    return { kind: 'comp', element, vars, iter, cond }
  }

  private parseArgs(): { args: Expr[]; kwargs: KwArg[] } {
    const args: Expr[] = []
    const kwargs: KwArg[] = []
    while (!this.at('rparen')) {
      if (this.at('op', '*') || this.at('op', '**')) throw unsupported('"*" inside a call', this.line)
      if (this.at('name') && this.peek(1)?.type === 'op' && this.peek(1)!.value === '=') {
        const name = this.peek()!.value
        this.pos += 2
        kwargs.push({ name, value: this.parseTernary() })
      } else {
        const arg = this.parseTernary()
        if (this.at('kw', 'for')) {
          args.push(this.parseComp(arg, 'rparen'))
          return { args, kwargs }
        }
        args.push(arg)
      }
      if (!this.take('comma')) break
    }
    this.expect('rparen', 'a closing ")"')
    return { args, kwargs }
  }

  private textExpr(t: Token): Expr {
    if (t.type === 'str') return { kind: 'str', value: t.value }
    const parts: (string | { expr: Expr; spec: string })[] = []
    let text = ''
    const s = t.value
    for (let i = 0; i < s.length; i++) {
      if ((s[i] === '{' || s[i] === '}') && s[i + 1] === s[i]) {
        text += s[i++]
      } else if (s[i] === '{') {
        let depth = 0
        let end = i + 1
        while (end < s.length && !(depth === 0 && s[end] === '}')) {
          if ('[({'.includes(s[end])) depth++
          if ('])}'.includes(s[end])) depth--
          end++
        }
        if (end >= s.length) throw new ParseError('This f-text is missing a closing "}".', this.line)
        const body = s.slice(i + 1, end)
        const m = /^((?:[^:[(]|\[[^\]]*\]|\([^)]*\))*)(?::(.*))?$/.exec(body)
        if (!m || /[!=]\s*$|![rsa]$/.test(m[1])) throw unsupported('This f-text', this.line)
        if (text) parts.push(text)
        text = ''
        parts.push({ expr: new ExprParser(safeTokens(m[1], this.line), this.line).parseFull(), spec: m[2] ?? '' })
        i = end
      } else {
        text += s[i]
      }
    }
    if (text) parts.push(text)
    return { kind: 'fstr', parts }
  }
}
