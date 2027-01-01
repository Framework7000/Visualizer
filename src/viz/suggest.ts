// What the editor offers while somebody types: words of the language, names from
// this program, ready-made pieces of code, and what every library can do.
import { Completion, CompletionContext, CompletionResult, snippetCompletion } from '@codemirror/autocomplete'

type Names = Record<string, string[]> // module -> "name|kind|(what it takes)|first line of its help"
let names: Names | null = null, asked = false
export const load = () => {
  if (asked) return
  asked = true
  fetch(new URL('py/names.json', document.baseURI)).then((r) => r.json()).then((d) => { names = d as Names }).catch(() => { asked = false })
}

const KINDS: Record<string, string> = { f: 'function', c: 'class', m: 'module', v: 'value' }
const row = (s: string, boost = 0): Completion => {
  const [label, kind, takes, help] = s.split('|')
  const call = kind === 'f' || kind === 'c'
  return { label, type: KINDS[kind] ?? 'variable', detail: takes || (kind === 'm' ? 'library' : undefined), info: help || undefined, boost, ...(call ? { apply: open(label, takes) } : {}) }
}
// Picking a function adds ( ) and puts the cursor inside.
const open = (label: string, takes: string): Completion['apply'] => (v, _c, from, to) => {
  const next = v.state.sliceDoc(to, to + 1), had = next === '('
  const insert = had ? label : label + '()'
  v.dispatch({ changes: { from, to, insert }, selection: { anchor: from + label.length + (had || takes !== '()' ? 1 : 2) }, userEvent: 'input.complete' })
}

const WORDS = 'and as assert async await break class continue def del elif else except False finally for from global if import in is lambda match None nonlocal not or pass raise return True try while with yield'.split(' ')
const piece = (label: string, text: string, detail: string) => snippetCompletion(text, { label, detail, type: 'snippet', boost: 6 })
const PIECES = [
  piece('for', 'for ${1:i} in range(${2:10}):\n    ${3:print(i)}', 'loop'), piece('fore', 'for ${item} in ${items}:\n    ${print(item)}', 'loop over a list'),
  piece('while', 'while ${True}:\n    ${pass}', 'loop'), piece('if', 'if ${condition}:\n    ${pass}', 'choice'), piece('ifelse', 'if ${condition}:\n    ${pass}\nelse:\n    ${pass}', 'choice'),
  piece('elif', 'elif ${condition}:\n    ${pass}', 'choice'), piece('else', 'else:\n    ${pass}', 'choice'), piece('def', 'def ${name}(${}):\n    ${pass}', 'function'),
  piece('class', 'class ${Name}:\n    def __init__(self, ${value}):\n        self.${value} = ${value}', 'class'), piece('try', 'try:\n    ${pass}\nexcept ${Exception} as e:\n    print(e)', 'catch a mistake'),
  piece('with', 'with open(${"notes.txt"}) as f:\n    ${text = f.read()}', 'open a file'), piece('main', 'if __name__ == "__main__":\n    ${main()}', 'start here'),
  piece('listcomp', '[${x} for ${x} in ${items}]', 'list in one line'),
]

const J_WORDS = 'abstract boolean break byte case catch char class continue default do double else enum extends false final finally float for if implements import instanceof int interface long new null package private protected public return short static super switch this throw throws true try void while String Math System Integer Double ArrayList HashMap Scanner Arrays Collections Object'.split(' ')
const J_PIECES = [
  piece('sout', 'System.out.println(${});', 'print'), piece('psvm', 'public static void main(String[] args) {\n    ${}\n}', 'main'), piece('main', 'public static void main(String[] args) {\n    ${}\n}', 'main'),
  piece('fori', 'for (int ${1:i} = 0; ${1:i} < ${2:10}; ${1:i}++) {\n    ${3:}\n}', 'loop'), piece('for', 'for (int ${1:i} = 0; ${1:i} < ${2:10}; ${1:i}++) {\n    ${3:}\n}', 'loop'), piece('foreach', 'for (${int} ${x} : ${nums}) {\n    ${}\n}', 'loop over all'),
  piece('while', 'while (${condition}) {\n    ${}\n}', 'loop'), piece('if', 'if (${condition}) {\n    ${}\n}', 'choice'), piece('ifelse', 'if (${condition}) {\n    ${}\n} else {\n    ${}\n}', 'choice'),
  piece('class', 'class ${Name} {\n    ${}\n}', 'class'), piece('int', 'int ${1:x} = ${2:0};', 'whole number'), piece('double', 'double ${1:x} = ${2:0.0};', 'number'), piece('String', 'String ${word} = "${}";', 'text'), piece('boolean', 'boolean ${ok} = ${true};', 'yes or no'),
]
const of = (s: string) => s.split(' ').map((x) => { const m = /^(\w+)(\(.*\))?$/.exec(x)!; return m[2] ? row(`${m[1]}|f|${m[2]}|`) : row(`${m[1]}|v||`) })
const J_AFTER: Record<string, Completion[]> = {
  System: of('out in currentTimeMillis()'), 'System.out': of('println(x) print(x) printf(format,...)'), Math: of('abs(x) max(a,b) min(a,b) pow(a,b) sqrt(x) random() round(x) floor(x) ceil(x) PI sin(x) cos(x) hypot(a,b)'),
  Integer: of('parseInt(s) valueOf(s) MAX_VALUE MIN_VALUE toString(n)'), Double: of('parseDouble(s) valueOf(s) compare(a,b)'), Arrays: of('toString(a) sort(a) fill(a,v) asList(...) copyOf(a,n) equals(a,b) stream(a)'), Collections: of('sort(list) reverse(list) shuffle(list) max(list) min(list)'),
  '': of('length() charAt(i) substring(a,b) indexOf(s) equals(s) equalsIgnoreCase(s) toUpperCase() toLowerCase() trim() split(s) contains(s) replace(a,b) compareTo(s) isEmpty() add(x) get(i) set(i,x) remove(i) size() clear() put(k,v) containsKey(k) getOrDefault(k,v) keySet() values() entrySet() nextInt() nextLine() nextDouble() length'),
}

// Which library or kind of value a name stands for, read from the program.
function meaning(doc: string, name: string): string | null {
  const esc = name.replace(/[.$]/g, '\\$&')
  let m = new RegExp(`^\\s*import\\s+(?:.*,\\s*)?([\\w.]+)\\s+as\\s+${esc}\\b`, 'm').exec(doc)
  if (m) return m[1]
  m = new RegExp(`^\\s*from\\s+([\\w.]+)\\s+import\\s+(?:.*[,(]\\s*)?${esc}\\b(?!\\s+as)`, 'm').exec(doc)
  if (m) return `${m[1]}.${name}`
  m = new RegExp(`^\\s*from\\s+([\\w.]+)\\s+import\\s+(?:.*[,(]\\s*)?(\\w+)\\s+as\\s+${esc}\\b`, 'm').exec(doc)
  if (m) return `${m[1]}.${m[2]}`
  if (new RegExp(`^\\s*import\\s+(?:.*,\\s*)?${esc}\\b`, 'm').test(doc)) return name
  const all = [...doc.matchAll(new RegExp(`^\\s*${esc}\\s*(?::[^=\\n]+)?=(?!=)\\s*(.+)$`, 'gm'))]
  const v = all[all.length - 1]?.[1].trim()
  if (!v) return new RegExp(`\\bas\\s+${esc}\\s*:`).test(doc) && /open\(/.test(doc) ? 'file' : null
  if (/^(f|r|b)?["']/.test(v) || /^(input|str)\(/.test(v)) return 'str'
  if (/^\[/.test(v) || /^(list|sorted)\(/.test(v) || /\.split\(/.test(v)) return 'list'
  if (/^\{[^:]*\}$/.test(v) && v !== '{}' || /^set\(/.test(v)) return 'set'
  if (/^\{/.test(v) || /^dict\(/.test(v)) return 'dict'
  if (/^open\(/.test(v)) return 'file'
  const call = /^([A-Za-z_][\w.]*)\(/.exec(v)
  if (call) {
    const [head, ...tail] = call[1].split('.'), base = meaning(doc.slice(0, all[all.length - 1].index), head) ?? head, full = [base, ...tail].join('.')
    return RETURNS[full] ?? full
  }
  return null
}
const RETURNS: Record<string, string> = {
  'numpy.array': 'numpy.ndarray', 'numpy.zeros': 'numpy.ndarray', 'numpy.ones': 'numpy.ndarray', 'numpy.arange': 'numpy.ndarray', 'numpy.linspace': 'numpy.ndarray', 'numpy.random.rand': 'numpy.ndarray', 'numpy.random.randn': 'numpy.ndarray', 'pandas.read_csv': 'pandas.DataFrame', 'pandas.read_excel': 'pandas.DataFrame',
  'torch.tensor': 'torch.Tensor', 'torch.randn': 'torch.Tensor', 'torch.zeros': 'torch.Tensor', 'torch.ones': 'torch.Tensor', 'datetime.datetime.now': 'datetime.datetime', 'datetime.date.today': 'datetime.date', 'turtle.Turtle': 'turtle', 'keras.Sequential': 'tensorflow.keras.Sequential',
}

/** A word of Python or Java itself, or one of Python's own commands. */
export const known = (w: string) => WORDS.includes(w) || J_WORDS.includes(w) || !!names?.builtins?.some((x) => x.startsWith(w + '|'))

function local(doc: string, skip: string, java: boolean): Completion[] {
  const own = new Map<string, Completion>()
  const calls = new Set([...doc.matchAll(java ? /\b(?:\w+(?:\[\])?)\s+(\w+)\s*\([^)]*\)\s*\{/g : /^\s*(?:async\s+)?def\s+(\w+)/gm)].map((m) => m[1]))
  const clean = doc.replace(java ? /\/\/.*|"(?:\\.|[^"\\\n])*"/g : /#.*|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g, ' ')
  for (const [w] of clean.matchAll(/(?<![\w.])[A-Za-z_]\w+/g)) if (w !== skip && !own.has(w)) own.set(w, calls.has(w) ? row(`${w}|f|()|`, 4) : { label: w, type: 'variable', boost: 3 })
  return [...own.values()]
}

export function suggest(c: CompletionContext, java: boolean): CompletionResult | null {
  load()
  const line = c.state.doc.lineAt(c.pos), before = line.text.slice(0, c.pos - line.from), doc = c.state.doc.toString()
  if (quoted(before, java)) return null
  const keep = /^\w*$/
  if (java) {
    const dot = /([\w.]+|"|\))\.(\w*)$/.exec(before)
    if (dot) return { from: c.pos - dot[2].length, options: J_AFTER[dot[1]] ?? J_AFTER[''], validFor: keep }
    const w = /[A-Za-z_]\w*$/.exec(before)
    if (!w && !c.explicit) return null
    return { from: c.pos - (w?.[0].length ?? 0), options: merge([J_PIECES, local(doc, w?.[0] ?? '', true), J_WORDS.map((x) => ({ label: x, type: 'keyword' }))]), validFor: keep }
  }
  const imp = /^\s*(?:import|from)\s+(?:.*,\s*)?([\w.]*)$/.exec(before)
  if (imp) {
    const at = imp[1].lastIndexOf('.'), base = imp[1].slice(0, Math.max(0, at)), list = base ? [...new Set([...Object.keys(names ?? {}).filter((k) => k.startsWith(base + '.')).map((k) => k.slice(base.length + 1).split('.')[0]).filter((k) => /^[a-z]/.test(k) && k !== 'ndarray').map((k) => k + '|m'), ...(names?.[base] ?? []).filter((x) => x.split('|')[1] === 'm').map((x) => x.split('|')[0] + '|m')])] : names?.['*'] ?? []
    return { from: c.pos - (imp[1].length - at - 1), options: list.map((x) => { const r = row(x); return { ...r, apply: undefined } }), validFor: keep }
  }
  const from = /^\s*from\s+([\w.]+)\s+import\s+(?:.*[,(]\s*)?(\w*)$/.exec(before)
  if (from) return { from: c.pos - from[2].length, options: (names?.[from[1]] ?? []).map((x) => ({ ...row(x), apply: undefined })), validFor: keep }
  if (/^\s*from\s+[\w.]+\s+\w*$/.test(before)) { const w = /\w*$/.exec(before)![0]; return { from: c.pos - w.length, options: [{ label: 'import', type: 'keyword' }] } }
  const dot = /([A-Za-z_][\w.]*|["'\])}])\.(\w*)$/.exec(before)
  if (dot) {
    const what = dot[1]
    let kind: string | null = /["']/.test(what) ? 'str' : what === ']' ? (/\[[^\]]*$/.test(before.slice(0, c.pos)) ? null : 'list') : null
    if (/^[A-Za-z_]/.test(what)) { const [head, ...tail] = what.split('.'), m = head === 'self' ? null : meaning(doc, head); kind = m ? [m, ...tail].join('.') : null; if (head === 'self') return { from: c.pos - dot[2].length, options: mine(doc), validFor: keep } }
    const list = kind ? names?.[kind] : undefined
    if (list) return { from: c.pos - dot[2].length, options: list.map((x) => row(x)), validFor: keep }
    if (kind && !list) return null
    return { from: c.pos - dot[2].length, options: merge(['str', 'list', 'dict'].map((k) => (names?.[k] ?? []).map((x) => row(x)))), validFor: keep }
  }
  const word = /[A-Za-z_]\w*$/.exec(before)
  if ((!word && !c.explicit) || /\b(?:def|class|as|for)\s+\w*$/.test(before) && !c.explicit || /\d\w*$/.test(before) && !word) return null
  const start = /^\s*\w*$/.test(before)
  return { from: c.pos - (word?.[0].length ?? 0), options: merge([start ? PIECES : PIECES.filter((p) => p.label === 'listcomp'), local(doc, word?.[0] ?? '', false), (names?.['builtins'] ?? []).map((x) => row(x, 1)), WORDS.map((w) => ({ label: w, type: 'keyword' })), /turtle|forward\(|right\(|left\(/.test(doc) ? (names?.['turtle'] ?? []).map((x) => row(x)) : []]), validFor: keep }
}
// self. offers the fields and actions of the learner's own class.
const mine = (doc: string): Completion[] => merge([[...doc.matchAll(/^\s+def\s+(\w+)/gm)].filter((m) => !m[1].startsWith('__')).map((m) => row(`${m[1]}|f|()|`)), [...doc.matchAll(/\bself\.(\w+)/g)].map((m) => ({ label: m[1], type: 'property' }))])
function merge(lists: Completion[][]): Completion[] {
  const seen = new Set<string>(), out: Completion[] = []
  for (const o of lists.flat()) if (!seen.has(o.label)) { seen.add(o.label); out.push(o) }
  return out
}
function quoted(s: string, java: boolean): boolean {
  let q = ''
  for (let i = 0; i < s.length; i++) {
    if (q) { if (s[i] === '\\') i++; else if (s[i] === q) q = '' } else if (s[i] === '"' || s[i] === "'") q = s[i]
    else if (java ? s.startsWith('//', i) : s[i] === '#') return true
  }
  return q !== ''
}
