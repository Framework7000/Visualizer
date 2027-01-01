// Turns a single line of source text into a flat list of tokens.
// Indentation and line structure are handled later by the parser.

export type TokenType =
  | 'num'
  | 'str'
  | 'fstr'
  | 'name'
  | 'kw'
  | 'op'
  | 'lparen'
  | 'rparen'
  | 'lbracket'
  | 'rbracket'
  | 'lbrace'
  | 'rbrace'
  | 'comma'
  | 'colon'
  | 'dot'

export interface Token {
  type: TokenType
  value: string
  col: number // column where the token starts (for error messages)
}

const KEYWORDS = new Set([
  'if', 'elif', 'else', 'for', 'while', 'in', 'and', 'or', 'not', 'is',
  'True', 'False', 'None', 'break', 'continue', 'def', 'return', 'pass',
  'global', 'del', 'import', 'from', 'as',
])

// Real Python that the small engine leaves to the full Python engine.
const ADVANCED = new Set([
  'class', 'try', 'except', 'finally', 'lambda', 'with', 'yield', 'raise',
  'assert', 'nonlocal', 'async', 'await',
])

const THREE_CHAR_OPS = new Set(['**=', '//='])
const TWO_CHAR_OPS = new Set(['==', '!=', '<=', '>=', '//', '**', '+=', '-=', '*=', '/=', '%=', '<<', '>>'])

export class TokenizeError extends Error {}
export class UnsupportedSyntax extends Error {}

const SINGLE: Record<string, TokenType> = {
  '(': 'lparen', ')': 'rparen', '[': 'lbracket', ']': 'rbracket', '{': 'lbrace', '}': 'rbrace',
  ',': 'comma', ':': 'colon', '.': 'dot',
  '=': 'op', '+': 'op', '-': 'op', '*': 'op', '/': 'op', '%': 'op', '<': 'op', '>': 'op', '&': 'op', '|': 'op', '^': 'op',
}

export function tokenizeLine(text: string): Token[] {
  const tokens: Token[] = []
  let i = 0
  const n = text.length

  while (i < n) {
    const ch = text[i]
    if (ch === ' ' || ch === '\t' || ch === '\r') {
      i++
      continue
    }
    if (ch === '#') break // comment

    const col = i

    if (isDigit(ch) || (ch === '.' && isDigit(text[i + 1] ?? ''))) {
      const m = /^(\d[\d_]*)?(\.\d*)?/.exec(text.slice(i))!
      i += m[0].length
      if (/^([eE][+-]?\d|[jJ]\b|[xXbBoO][\da-fA-F])/.test(text.slice(i))) throw new UnsupportedSyntax('This kind of number')
      if (isNameStart(text[i] ?? '')) throw new TokenizeError(`A name cannot start with a number ("${m[0]}${text[i]}…").`)
      tokens.push({ type: 'num', value: m[0].replace(/_/g, ''), col })
      continue
    }

    const isF = (ch === 'f' || ch === 'F') && (text[i + 1] === '"' || text[i + 1] === "'")
    if (ch === '"' || ch === "'" || isF) {
      if (isF) i++
      const quote = text[i]
      if (text.slice(i, i + 3) === quote.repeat(3)) throw new UnsupportedSyntax('Triple-quoted text')
      i++
      let str = ''
      while (i < n && text[i] !== quote) {
        if (text[i] === '\\' && i + 1 < n) {
          const next = text[i + 1]
          if (!'nt\\\'"'.includes(next)) throw new UnsupportedSyntax(`The text code \\${next}`)
          str += next === 'n' ? '\n' : next === 't' ? '\t' : next
          i += 2
        } else {
          str += text[i++]
        }
      }
      if (i >= n) throw new TokenizeError('This text is missing a closing quote.')
      i++
      tokens.push({ type: isF ? 'fstr' : 'str', value: str, col })
      continue
    }

    if (isNameStart(ch)) {
      let name = ''
      while (i < n && isNameChar(text[i])) name += text[i++]
      if (ADVANCED.has(name)) throw new UnsupportedSyntax(`"${name}"`)
      tokens.push({ type: KEYWORDS.has(name) ? 'kw' : 'name', value: name, col })
      continue
    }

    const three = text.slice(i, i + 3)
    const two = text.slice(i, i + 2)
    if (/^([&|^]|<<|>>)=/.test(three)) throw new UnsupportedSyntax(`"${two}"`)
    if (THREE_CHAR_OPS.has(three)) {
      tokens.push({ type: 'op', value: three, col })
      i += 3
      continue
    }
    if (TWO_CHAR_OPS.has(two)) {
      tokens.push({ type: 'op', value: two, col })
      i += 2
      continue
    }

    const type = SINGLE[ch]
    if (!type) {
      if ('@~;\\'.includes(ch)) throw new UnsupportedSyntax(`"${ch}"`)
      throw new TokenizeError(`I don't understand the symbol "${ch}".`)
    }
    tokens.push({ type, value: ch, col })
    i++
  }
  return tokens
}

function isDigit(ch: string): boolean {
  return ch >= '0' && ch <= '9'
}
function isNameStart(ch: string): boolean {
  return (ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z') || ch === '_'
}
function isNameChar(ch: string): boolean {
  return isNameStart(ch) || isDigit(ch)
}
