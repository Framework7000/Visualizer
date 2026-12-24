// The lightning button: repairs a mistake. Every idea is tried by really running
// the program, so a repair is only kept when it works.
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
    const attempt = function* (next: string): Generator<string, boolean, Outcome> {
      if (next === code || spent()) return false
      const out = yield* tryIt(next)
      if (out.unsupported) return false
      if (!out.error) { best = { code: next, out }; return true }
      if (!other && out.line !== null && out.line < bad + 1) other = { code: next, out }
      if ((out.line ?? 0) > (best ? best.out.line ?? 0 : bad + 1)) best = { code: next, out }
      return false
    }
    const swap = (i: number, text: string) => [...lines.slice(0, i), text, ...lines.slice(i + 1)].join('\n')
    const prev = lines.slice(0, bad).map((l, i) => [l, i] as const).reverse().find(([l]) => l.trim())?.[1]
    const spots = [bad, ...(prev === undefined ? [] : [prev])]
    const old = good.map((g) => g.split('\n')).filter((g) => g.length === lines.length)
    const search = function* (): Generator<string, void, Outcome> {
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
    const found = (best ?? other) as { code: string; out: Outcome } | null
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
