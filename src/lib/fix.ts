// The lightning button: repairs a mistake. Every idea is tried by really running
// the program, so a repair is only kept when it works.
import { LIBS, MODULES, TOOLS } from './plain'

export interface Outcome { error: string | null; line: number | null; unsupported?: boolean }
type Test = (code: string) => Outcome

const PY = ['print', 'range', 'for', 'while', 'if', 'elif', 'else', 'def', 'return', 'in', 'not', 'and', 'or', 'True', 'False', 'None', 'break', 'continue', 'len', 'input', 'int', 'str', 'float', 'sum', 'max', 'min', 'sorted', 'append', 'import', 'forward', 'backward', 'left', 'right', 'color', 'circle', 'pass', 'round', 'enumerate', 'upper', 'lower', 'split', 'join', 'pop', 'insert', 'remove']
const JAVA = ['public', 'class', 'static', 'void', 'main', 'String', 'args', 'int', 'double', 'boolean', 'char', 'System', 'out', 'println', 'print', 'for', 'while', 'if', 'else', 'return', 'new', 'true', 'false', 'length', 'charAt', 'substring', 'Math', 'ArrayList', 'Integer', 'add', 'get', 'size']
const TOKEN = /("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|#.*|\/\/.*|[A-Za-z_]\w*|\d+(?:\.\d+)?|\s+|==|!=|<=|>=|\+=|-=|\*=|\/=|&&|\|\||\+\+|--|\*\*|\/\/|.)/g
const tokens = (s: string) => s.match(TOKEN) ?? []
const isName = (t: string) => /^[A-Za-z_]/.test(t)
const isValue = (t: string) => /^["'\w]/.test(t)
const padOf = (s: string) => /^\s*/.exec(s)![0]

// Edits needed to turn one word into another; swapped neighbours count as one.
export function distance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)])
  for (let j = 1; j <= b.length; j++) d[0][j] = j
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1)
  }
  return d[a.length][b.length]
}

function balance(s: string): string {
  const pair: Record<string, string> = { ')': '(', ']': '[', '}': '{' }, close: Record<string, string> = { '(': ')', '[': ']', '{': '}' }
  const open: string[] = []
  const out: string[] = []
  for (const t of tokens(s)) {
    if (t in close) open.push(t)
    else if (t in pair) { if (open[open.length - 1] !== pair[t]) continue; open.pop() }
    out.push(t)
  }
  let text = out.join('').trimEnd()
  const tail = /[:;{]$/.exec(text)?.[0] ?? ''
  if (open.length && tail && !(tail === '{' && open.length === 1)) text = text.slice(0, -1)
  else if (tail === '{') return s
  const end = open.reverse().map((o) => close[o]).join('')
  return text + end + (open.length && tail ? tail : '')
}

// Ideas for one line, the likeliest first. Each gives the whole line back.
function ideas(line: string, i: number, all: string[], java: boolean): string[] {
  const pad = padOf(line), s = line.slice(pad.length), out: string[] = []
  const add = (x: string) => { const y = pad + x; if (y !== line && !out.includes(y)) out.push(y) }
  if (!s.trim()) return []
  const plain = s.replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/[；]/g, ';').replace(/[：]/g, ':').replace(/[（]/g, '(').replace(/[）]/g, ')')
  add(plain)
  // Misspelled words
  const known = java ? JAVA : PY
  const others = new Set(all.flatMap((l, k) => (k === i ? [] : tokens(l).filter(isName))))
  const mine = new Set([...known, ...others])
  const spelled = tokens(plain).map((t) => {
    if (!isName(t) || known.includes(t) || others.has(t) || t.length < 2) return t
    const best = [...mine].map((k) => [k, k.toLowerCase() === t.toLowerCase() ? 0 : distance(t, k)] as const).sort((a, b) => a[1] - b[1])[0]
    return best && best[1] <= (t.length > 4 ? 2 : 1) ? best[0] : t
  }).join('')
  // With a quote left open, words are text: leave their spelling alone at first.
  const odd = [...plain].filter((x) => x === '"').length % 2 || [...plain].filter((x) => x === "'").length % 2
  if (!odd) add(spelled)
  for (const v of new Set(odd ? [plain, spelled] : [spelled, plain])) {
    const block = java ? /^(if|else|for|while)\b/.test(v) : /^(if|elif|else|for|while|def|class|try|except|with)\b/.test(v)
    const shut = balance(v)
    add(shut)
    if (!java) {
      const words = v.replace(/^else\s+if\b/, 'elif').replace(/&&/g, ' and ').replace(/\|\|/g, ' or ').replace(/!(?=\s*[A-Za-z(])/g, 'not ').replace(/(\w+)\+\+/g, '$1 += 1').replace(/(\w+)--/g, '$1 -= 1').replace(/\s*\{\s*$/, ':').replace(/;\s*$/, '').replace(/^(int|let|var|const)\s+(?=\w+\s*=)/, '')
      add(words)
      add(balance(words))
      if (block) {
        const head = balance(words.replace(/[:;.,]*\s*$/, ''))
        add(head + ':')
        add(head.replace(/(?<![=!<>+\-*/])=(?!=)/, '==') + ':')
        add(head.replace(/^else\b.*/, 'else') + ':')
        add(head.replace(/\s+(?:on|of|im|is|n)\s+/, ' in ') + ':')
        add(head.replace(/^(for\s+\w+)\s+(?!in\b)/, '$1 in ') + ':')
        add(head.replace(/^def\s+(\w+)$/, 'def $1()') + ':')
      }
      const print = /^print\s*(?!\s*\()(.+)$/.exec(v)
      if (print) add(balance(`print(${print[1].trim()})`))
    } else if (!/[;{}]\s*$/.test(v)) {
      add(shut + ';')
      if (block || /\b(class|void)\b/.test(v)) add(shut + ' {')
    }
    // An open quote: close it at each likely place
    for (const q of ['"', "'"]) {
      if ((v.split(q).length - 1) % 2 === 0) continue
      const end = /[)\]:;,\s]*$/.exec(v)!.index
      for (const cut of [end, v.length]) {
        const t = v.slice(0, cut) + q + v.slice(cut)
        add(t); add(balance(t)); if (java) add(balance(t.replace(/;\s*$/, '')) + ';')
      }
      const first = v.search(/[(,=+]\s*(?=[A-Za-z][^"']*["'])/)
      if (first >= 0) add(v.slice(0, first + 1) + q + v.slice(first + 1).trimStart())
      const at = v.lastIndexOf(q)
      add(v.slice(0, at) + v.slice(at + 1))
    }
    // A missing comma, and words that cannot be added to numbers
    const t = tokens(v)
    let gap = -1
    for (let k = 0; k + 1 < t.length && gap < 0; k++) {
      const n = /^\s+$/.test(t[k + 1]) ? k + 2 : k + 1
      if (n < t.length && isValue(t[k]) && isValue(t[n]) && !PY.slice(2, 13).includes(t[k]) && !PY.slice(2, 13).includes(t[n]) && (/["'\d]/.test(t[k][0]) || /["'\d]/.test(t[n][0]))) gap = k
    }
    if (gap >= 0) add([...t.slice(0, gap + 1), ',', ...t.slice(gap + 1)].join(''))
    if (!java) t.forEach((x, k) => {
      if (isName(x) && !/^\s*[(.[]/.test(t.slice(k + 1).join('')) && /\+\s*$/.test(t.slice(0, k).join('')) || (isName(x) && /^\s*\+/.test(t.slice(k + 1).join('')))) add([...t.slice(0, k), `str(${x})`, ...t.slice(k + 1)].join(''))
    })
  }
  return out
}

// ---- Cures: ideas that come from what the message says ----
interface Cure { code: string; add?: number } // add = new lines above the wrong one
const words = (code: string) => new Set([...code.matchAll(/(?:^|[;\n])\s*(\w+)(?:\s*,\s*\w+)*\s*(?:[-+*/%]|\*\*|\/\/)?=(?!=)|\bfor\s+(\w+)\s+in\b|\bdef\s+(\w+)|\bclass\s+(\w+)|\bas\s+(\w+)|\bimport\s+(\w+)/g)].flatMap((m) => m.slice(1).filter(Boolean)))
const rename = (code: string, from: string, to: string) => tokens(code).map((t) => (t === from ? to : t)).join('')

// A sensible first value for a name, from how the program uses it.
export function firstValue(name: string, code: string): string {
  const n = `\\b${name}\\b`, find = (re: string) => new RegExp(re).exec(code)
  let m: RegExpExecArray | null
  if (find(`${n}\\s*\\.\\s*(append|extend|insert|sort|pop)\\(`)) return find(`${n}\\s*\\.\\s*(sort|pop)\\(`) ? '[5, 2, 8]' : '[]'
  if ((m = find(`${n}\\s*\\[\\s*(["'][^"']*["'])`))) return `{${m[1]}: 1}`
  if (find(`${n}\\s*\\.\\s*(items|keys|values|get)\\(`)) return '{"a": 1, "b": 2}'
  if (find(`\\bin\\s+${n}\\s*:`) || find(`${n}\\s*\\[`) || find(`\\b(sum|max|min|sorted)\\(\\s*${n}\\s*\\)`)) return '[5, 2, 8]'
  if ((m = find(`${n}\\s*(?:==|!=)\\s*(["'][^"']*["'])`))) return m[1]
  if ((m = find(`${n}\\s*(<=|>=|==|!=|<|>)\\s*(-?\\d+(?:\\.\\d+)?)`))) { const v = Number(m[2]); return m[1] === '==' ? m[2] : m[1][0] === '<' ? (v > 0 ? '0' : String(v - 5)) : String(Math.trunc(v) + (v < 5 && v > -5 ? 10 - Math.trunc(v) : 5)) }
  if (find(`${n}\\s*\\.\\s*(upper|lower|title|split|replace|strip|startswith|endswith|capitalize|format)\\(`) || find(`\\blen\\(\\s*${n}\\s*\\)`)) return '"hello"'
  if (find(`["']\\s*\\+\\s*${n}`) || find(`${n}\\s*\\+\\s*["']`)) return '"Sam"'
  if (find(`range\\([^)]*${n}`)) return '5'
  if (find(`${n}\\s*\\+=`)) return '0'
  if (find(`${n}\\s*(-|\\*|/|%|\\+)`) || find(`(-|\\*|/|%|\\+)\\s*${n}`)) return '10'
  if (/name|friend|person|player|user/i.test(name)) return '"Sam"'
  if (/colou?r/i.test(name)) return '"red"'
  if (/word|text|msg|message|title|city|animal|food|pet|answer|line/i.test(name)) return '"hello"'
  return '10'
}

function cures(error: string, bad: number, lines: string[]): Cure[] {
  const out: Cure[] = [], code = lines.join('\n'), line = lines[bad] ?? '', pad = padOf(line)
  const put = (i: number, text: string) => out.push({ code: [...lines.slice(0, i), text, ...lines.slice(i + 1)].join('\n') })
  const swap = (a: RegExp | string, b: string) => { const x = line.replace(a, b); if (x !== line) put(bad, x) }
  const above = (i: number, ...text: string[]) => out.push({ code: [...lines.slice(0, i), ...text, ...lines.slice(i)].join('\n'), add: text.length })
  // the statement at the left edge that holds this line
  let top = bad
  while (top > 0 && (/^\s|^$|^(else|elif|except|finally)\b/.test(lines[top]) || /^@/.test(lines[top - 1]))) top--
  const head = (() => { let i = 0; while (i < lines.length && /^\s*(#.*|(from|import)\b.*|)$/.test(lines[i]) && !/^\s*$/.test(lines.slice(i).join(''))) i++; const last = lines.slice(0, i).reverse().findIndex((l) => /^\s*(from|import)\b/.test(l)); return last < 0 ? 0 : i - last })()
  let m: RegExpExecArray | null
  // A name nobody knows
  const name = (/name '(\w+)' is not defined/.exec(error) ?? /I don't know a (?:variable|command) called "(\w+)"/.exec(error))?.[1]
  if (name) {
    const dot = new RegExp(`\\b${name}\\s*\\.`).test(line), call = new RegExp(`\\b${name}\\s*\\(([^()]*)\\)?`).exec(line)
    if (dot && LIBS[name]) above(head, LIBS[name])
    if (dot && MODULES.includes(name)) above(head, `import ${name}`)
    if (TOOLS[name]) above(head, `from ${TOOLS[name]} import ${name}`)
    const known = [...words(code)].filter((w) => w !== name), pool = [...known, ...PY, ...(dot ? MODULES : []), ...Object.keys(call ? TOOLS : {})]
    const near = pool.map((w) => [w, w.toLowerCase() === name.toLowerCase() ? 0 : distance(name, w)] as const).filter(([w, d]) => d <= (name.length > 4 ? 2 : 1) && w.length > 1).sort((a, b) => a[1] - b[1]).slice(0, 4)
    for (const [w] of near) out.push({ code: rename(code, name, w) })
    if (dot && near.some(([w]) => MODULES.includes(w))) { const w = near.find(([x]) => MODULES.includes(x))![0]; above(head, `import ${w}`); out[out.length - 1].code = rename(out[out.length - 1].code, name, w) }
    const once = tokens(code).filter((t) => t === name).length === 1
    if (once && !call && /^\s*print\(/.test(line)) swap(new RegExp(`\\b${name}\\b`), `"${name}"`)
    if (call) { const n = (call[1] ?? '').split(',').filter((x) => x.trim()).length, args = ['a', 'b', 'c', 'd', 'e', 'f'].slice(0, n).join(', '); above(top, `def ${name}(${args}):`, `    print("${name}"${args ? ', ' + args : ''})`, '') } else above(top, `${name} = ${firstValue(name, code)}`)
  }
  if ((m = /cannot access local variable '(\w+)'|local variable '(\w+)' referenced before/.exec(error))) { const v = m[1] ?? m[2]; for (let i = bad; i >= 0; i--) if (/^\s*def\b/.test(lines[i])) { above(i + 1, `${padOf(lines[i])}    global ${v}`); if (!words(lines.slice(0, i).join('\n') + '\n' + lines.filter((l) => /^\S/.test(l)).join('\n')).has(v)) out.unshift({ code: [...lines.slice(0, i), `${v} = ${firstValue(v, code)}`, lines[i], `${padOf(lines[i])}    global ${v}`, ...lines.slice(i + 1)].join('\n'), add: 2 }); break } }
  if (/No module named '(\w+)/.test(error)) { const w = /No module named '(\w+)/.exec(error)![1], best = MODULES.map((x) => [x, distance(w, x)] as const).sort((a, b) => a[1] - b[1])[0]; if (best[1] <= 2) out.push({ code: rename(code, w, best[0]) }) }
  if ((m = /Did you mean: '(\w+)'/.exec(error)) && /'(\w+)'\. Did/.test(error)) out.push({ code: rename(code, /'(\w+)'\. Did/.exec(error)![1], m[1]) })
  if ((m = /cannot import name '(\w+)' from '(\w+)'/.exec(error))) { const w = m[1]; const t = Object.keys(TOOLS).filter((x) => TOOLS[x] === m![2]).map((x) => [x, distance(w, x)] as const).sort((a, b) => a[1] - b[1])[0]; if (t && t[1] <= 2) out.push({ code: rename(code, w, t[0]) }) }
  // Text where a number is needed: the answer of input() is text
  if (/not supported between instances|can only concatenate|unsupported operand|must be str|Text and numbers cannot|compare numbers with numbers|can't multiply sequence/.test(error)) for (const v of new Set(tokens(line).filter(isName))) { const i = lines.findIndex((l) => new RegExp(`^\\s*${v}\\s*=\\s*input\\(.*\\)\\s*$`).test(l)); if (i >= 0) put(i, lines[i].replace(/input\((.*)\)\s*$/, 'int(input($1))')) }
  if (/object is not iterable|cannot be interpreted as an integer|not a list|go through/.test(error)) { swap(/\bin\s+(\w+)\s*:/, 'in range($1):'); swap(/\brange\((\w+)\)/, 'range(len($1))') }
  if (/has no len|len\(\) works on/.test(error)) swap(/len\((\w+)\)/, 'len(str($1))')
  if (/object is not callable/.test(error)) { swap(/(\d|\))\s*\(/, '$1 * ('); swap(/\b(\w+)\s*\((\d+)\)/, '$1[$2]'); swap(/\b(\w+)\s*\(\)/, '$1') }
  if ((m = /missing (\d+) required positional|is missing a value for/.exec(error))) { const n = Number(m[1] ?? 1); for (const v of ['"Sam"', '5', '[5, 2, 8]']) { swap(/\(\s*\)(?!.*\(\s*\))/, `(${Array(n).fill(v).join(', ')})`); swap(/\)(?!.*\))/, `, ${Array(n).fill(v).join(', ')})`) } }
  if ((m = /takes (?:from \d+ to )?(\d+) .*?(?:but|got)\D*(\d+)/.exec(error))) { let x = line; for (let k = Number(m[2]) - Number(m[1]); k > 0; k--) x = x.replace(/\(?\s*,?\s*[^,()]+\)(?!.*\))/, (t) => (t.startsWith('(') ? '()' : ')')); if (x !== line) put(bad, x) }
  if (/does not support item assignment|tuple \( \) cannot be changed/.test(error)) { const v = /^\s*(\w+)\s*\[/.exec(line)?.[1]; const i = lines.findIndex((l) => new RegExp(`^\\s*${v}\\s*=\\s*\\(`).test(l)); if (i >= 0) put(i, lines[i].replace('(', '[').replace(/\)\s*$/, ']')) }
  if (/division|divide|modulo by zero/.test(error)) { swap(/([/%]{1,2})\s*0+(?:\.0*)?\b/, '$1 1'); swap(/([/%]{1,2})\s*([A-Za-z_]\w*(?:\([^()]*\))?)/, '$1 max(1, $2)'); swap(/([/%]{1,2})\s*(\([^()]*\))/, '$1 max(1, $2)') }
  if (/out of range|is outside|The last position/.test(error)) {
    const at = [...line.matchAll(/(\w+)\s*\[\s*([^[\]]+?)\s*\]/g)]
    for (const a of at) {
      if (/^\d+$/.test(a[2])) { swap(a[0], `${a[1]}[-1]`); continue }
      const v = /^[A-Za-z_]\w*/.exec(a[2])?.[0]; if (!v) continue
      for (let i = bad; i >= 0; i--) if (new RegExp(`\\bfor\\s+${v}\\s+in\\s+range\\(`).test(lines[i])) {
        for (const e of [`len(${a[1]})`, `len(${a[1]}) - 1`]) { const x = lines[i].replace(/range\((?:([^,()]+(?:\([^()]*\))?)\s*,\s*)?.+?\)\s*:/, (_t, from) => `range(${from && !/^\s*1\s*$/.test(from) ? from + ', ' : ''}${e}):`); if (x !== lines[i]) out.push({ code: [...lines.slice(0, i), x, ...lines.slice(i + 1)].join('\n') }) }
        break
      } else if (new RegExp(`\\bwhile\\s+${v}\\s*<=`).test(lines[i])) { put(i, lines[i].replace('<=', '<')); break }
    }
  }
  if (/has no key|there is no |KeyError/.test(error)) swap(/(\w+)\s*\[\s*("[^"]*"|'[^']*'|\w+)\s*\](?!\s*=[^=])/, '$1.get($2, 0)')
  if (/has no attribute|has no \./.test(error)) {
    swap(/\.(push|add|append_item|addItem)\(/, '.append('); swap(/\.append\(/, '.add('); swap(/(\w+)\.(length|size|count|len)(\(\))?(?!\w)/, 'len($1)'); swap(/\.(toUpperCase|to_upper|uppercase|toUpper)\(/, '.upper('); swap(/\.(toLowerCase|to_lower|lowercase|toLower)\(/, '.lower('); swap(/(\w+)\.(contains|includes|has_key|has)\(([^()]*)\)/, '$3 in $1'); swap(/\.(indexOf|find_index)\(/, '.index('); swap(/\.(trim)\(/, '.strip('); swap(/\.(delete|removeAt)\(/, '.pop(')
    const w = /has no attribute '(\w+)'/.exec(error)?.[1]; if (w) { const best = PARTS.map((x) => [x, distance(w, x)] as const).sort((a, b) => a[1] - b[1])[0]; if (best[1] <= 2) swap(`.${w}`, `.${best[0]}`) }
  }
  if (/is not a (?:whole )?number|invalid literal for int|into a number/.test(error)) { swap(/\bint\(/, 'len('); swap(/\bint\(([^()]+)\)/, 'int(float($1))') }
  if (/not in list|is not in /.test(error)) { const r = /^\s*(\w+)\.(remove|index)\((.+)\)\s*$/.exec(line); if (r) out.push({ code: [...lines.slice(0, bad), `${pad}if ${r[3]} in ${r[1]}:`, '    ' + line, ...lines.slice(bad + 1)].join('\n') }) }
  if (/is empty|empty (?:list|sequence)|pop from/.test(error)) { const v = /(\w+)\.pop\(|\((\w+)\)/.exec(line); const w = v?.[1] ?? v?.[2]; if (w) out.push({ code: [...lines.slice(0, bad), `${pad}if ${w}:`, '    ' + line, ...lines.slice(bad + 1)].join('\n') }) }
  // A loop that never ends
  if (/never stops/.test(error)) for (let i = Math.min(bad, lines.length - 1); i >= 0; i--) if (/^\s*while\b/.test(lines[i])) {
    let end = i + 1; const p = padOf(lines[i]).length; while (end < lines.length && (!lines[end].trim() || padOf(lines[end]).length > p)) end++
    while (end > i + 1 && !lines[end - 1].trim()) end--
    const inner = ' '.repeat(p + 4), c = /\b([A-Za-z_]\w*)\s*(<=?|>=?|!=)\s*(?![A-Za-z_]\w*\s*\()/.exec(lines[i])
    const add = (t: string) => out.push({ code: [...lines.slice(0, end), inner + t, ...lines.slice(end)].join('\n') })
    if (c && c[1] !== 'True') add(`${c[1]} ${c[2][0] === '>' ? '-=' : '+='} 1`)
    add('break'); break
  }
  return out.filter((c) => c.code !== code)
}
const PARTS = ['append', 'extend', 'insert', 'remove', 'pop', 'clear', 'index', 'count', 'sort', 'reverse', 'copy', 'upper', 'lower', 'title', 'capitalize', 'strip', 'split', 'join', 'replace', 'find', 'startswith', 'endswith', 'isdigit', 'isalpha', 'keys', 'values', 'items', 'get', 'update', 'add', 'discard', 'union', 'format']

// The last way out: the wrong line is switched off with a # so that the rest can run.
function off(lines: string[], bad: number): string[] {
  const line = lines[bad]; if (!line?.trim() || /^\s*#/.test(line)) return []
  const p = padOf(line).length; let end = bad + 1
  if (/:\s*(#.*)?$/.test(line)) while (end < lines.length && (!lines[end].trim() || padOf(lines[end]).length > p)) end++
  while (end > bad + 1 && !lines[end - 1].trim()) end--
  const quiet = lines.map((l, i) => (i >= bad && i < end && l.trim() ? `${l.slice(0, p)}# ${l.slice(p)}` : l))
  if (!quiet.some((l) => l.trim() && !/^\s*(#|(from|import)\b)/.test(l))) return []
  return [quiet.join('\n'), [...quiet.slice(0, end), ' '.repeat(p) + 'pass', ...quiet.slice(end)].join('\n')]
}

// The same line pushed in or out
function moved(line: string, i: number, all: string[]): string[] {
  const above = all.slice(0, i).reverse().find((l) => l.trim()) ?? ''
  const base = padOf(above).length
  const depths = [/:\s*$/.test(above) ? base + 4 : base, base, base + 4, base - 4, 0]
  return [...new Set(depths)].filter((d) => d >= 0 && d !== padOf(line).length).map((d) => ' '.repeat(d) + line.trim())
}

// Junk after good code: drop as little as possible from the end.
function trimmed(line: string): string[] {
  const t = tokens(line.trimEnd())
  return Array.from({ length: Math.min(8, t.length - 1) }, (_, k) => t.slice(0, t.length - 1 - k).join('').trimEnd()).filter((x) => x.trim())
}

const near = (a: string, b: string) => distance(a.trim(), b.trim()) / Math.max(a.trim().length, b.trim().length, 1)

type Fixed = { code: string; line: number } | null
// Asks for each idea to be tried (yield) and goes on from what happened.
function* repair(source: string, good: string[], java: boolean, patience: number): Generator<string, Fixed, Outcome> {
  let tries = 0
  const started = Date.now()
  const tryIt = function* (code: string): Generator<string, Outcome, Outcome> { tries++; return yield code }
  const spent = () => tries > 700 || Date.now() - started > patience
  let code = source.replace(/\t/g, '    ')
  let now = yield* tryIt(code)
  for (let round = 0; round < 8 && now.error && !spent(); round++) {
    const lines = code.split('\n')
    const bad = Math.min(lines.length, Math.max(1, now.line ?? 1)) - 1
    let best: { code: string; out: Outcome } | null = null
    let other: { code: string; out: Outcome } | null = null // the first idea that at least cleared this mistake
    let reach = bad + 1 // how far the best idea got, counted in the old lines
    const attempt = function* (next: string, added = 0): Generator<string, boolean, Outcome> {
      if (next === code || spent()) return false
      const out = yield* tryIt(next)
      if (out.unsupported) return false
      if (!out.error) { best = { code: next, out }; return true }
      const at = (out.line ?? 0) - added
      if (!other && out.line !== null && at < bad + 1 && at > 0) other = { code: next, out }
      if (at > reach || (!best && at === bad + 1 && added === 0 && out.error !== now.error && /not defined|a (?:variable|command) called/.test(now.error ?? ''))) { best = { code: next, out }; reach = Math.max(reach, at) }
      return false
    }
    const swap = (i: number, text: string) => [...lines.slice(0, i), text, ...lines.slice(i + 1)].join('\n')
    const prev = lines.slice(0, bad).map((l, i) => [l, i] as const).reverse().find(([l]) => l.trim())?.[1]
    const spots = [bad, ...(prev === undefined ? [] : [prev])]
    const old = good.map((g) => g.split('\n')).filter((g) => g.length === lines.length)
    const search = function* (): Generator<string, void, Outcome> {
      // What the message itself says to do
      if (!java) for (const c of cures(now.error ?? '', bad, lines)) if ((yield* attempt(c.code, c.add ?? 0))) return
      // Extra letters typed into a line that used to work
      for (const g of old) if (near(g[bad], lines[bad]) < 0.2 && (yield* attempt(swap(bad, g[bad])))) return
      // Lines that should sit under a "for" or an "if"
      if (!java && /:\s*$/.test(lines[bad]) && bad + 1 < lines.length && padOf(lines[bad + 1]).length <= padOf(lines[bad]).length) {
        for (const n of [1, lines.length - bad - 1, 2, 3]) if ((yield* attempt(lines.map((l, k) => (k > bad && k <= bad + n && l.trim() ? '    ' + l : l)).join('\n')))) return
      }
      for (const i of spots) for (const x of ideas(lines[i], i, lines, java)) if ((yield* attempt(swap(i, x)))) return
      if (!java) for (const x of moved(lines[bad], bad, lines)) if ((yield* attempt(swap(bad, x)))) return
      if (java) for (const n of [1, 2]) if ((yield* attempt(code.trimEnd() + '\n}'.repeat(n)))) return
      if (best) return
      if (!java) for (const x of ideas(lines[bad], bad, lines, java).slice(0, 12)) for (const y of moved(x, bad, lines)) if ((yield* attempt(swap(bad, y)))) return
      if (!java && /:\s*$/.test(lines[bad]) && (yield* attempt([...lines.slice(0, bad + 1), `${padOf(lines[bad])}    pass`, ...lines.slice(bad + 1)].join('\n')))) return
      for (const g of old) if (near(g[bad], lines[bad]) < 0.75 && (yield* attempt(swap(bad, g[bad])))) return
      for (const x of trimmed(lines[bad])) if ((yield* attempt(swap(bad, x))) || (java && (yield* attempt(swap(bad, `${x};`))))) return
    }
    yield* search()
    let found = (best ?? other) as { code: string; out: Outcome } | null
    if (!found && !java) for (const next of off(lines, bad)) { const out = yield* tryIt(next); if (!out.error || (out.line ?? 0) > bad + 1) { found = { code: next, out }; break } }
    if (!found) break
    code = found.code
    now = found.out
  }
  if (now.error) {
    let back: string | undefined
    for (const g of good) if (!(yield g).error) { back = g; break }
    if (!back) return null
    code = back
  }
  if (code === source) return null
  const a = source.split('\n'), b = code.split('\n')
  const at = b.findIndex((l, i) => l !== a[i])
  return { code, line: (at < 0 ? b.length - 1 : at) + 1 }
}

/** Says in a few words what the repair did. */
export function whatChanged(source: string, code: string): string {
  const a = source.replace(/\t/g, '    ').split('\n'), b = code.split('\n')
  let i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++
  let j = 0; while (j < a.length - i && j < b.length - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++
  const gone = a.slice(i, a.length - j), now = b.slice(i, b.length - j), n = i + 1, clip = (t: string) => (t.trim().length > 44 ? t.trim().slice(0, 43) + '…' : t.trim())
  if (!gone.filter((l) => l.trim()).length && now.length) return `Added on line ${n}: ${clip(now[0])}`
  if (now.length && now.some((l, k) => /^\s*# /.test(l) && l.replace(/# /, '') === gone[k])) return `Line ${n} could not work, so it is switched off with #`
  if (now.length === 1) return `Fixed line ${n}: ${clip(now[0])}`
  const many = b.filter((l, k) => l !== a[k]).length
  return a.length === b.length && many > 1 ? `Fixed ${many} lines` : `Fixed line ${n}`
}

export type Repaired = { code: string; line: number }
/** Returns working code and the first line that changed, or null when nothing helped. `good` = versions that worked before. */
export function fixCode(source: string, test: Test, good: string[] = [], java = false): Fixed {
  const work = repair(source, good, java, 1500)
  let step = work.next()
  while (!step.done) step = work.next(test(step.value))
  return step.value
}
// The same, for programs that only real Python can try.
export async function fixLive(source: string, test: (code: string) => Promise<Outcome>, good: string[] = []): Promise<Fixed> {
  const work = repair(source, good, false, 6000)
  let step = work.next()
  while (!step.done) step = work.next(await test(step.value))
  return step.value
}
