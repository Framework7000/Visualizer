// Starts real Python and hands programs to it. This file runs inside a worker,
// so a heavy program never freezes the page (and in tests, straight in Node).
//
// Python comes with the site (public/py, made by tools/python/pack.mjs). Its own
// loader expects archives, so they are put together here from the plain files.
import SOURCE from './engine.py?raw'
import { FAST } from './fastmath'

export type Pyodide = {
  runPython: (code: string) => unknown
  loadPackage: (names: string[], opts?: object) => Promise<unknown>
  loadPackagesFromImports: (code: string, opts?: object) => Promise<unknown>
  globals: { get: (name: string) => unknown }
  FS: { writeFile: (path: string, data: string | Uint8Array) => void; mkdirTree: (path: string) => void; readFile: (path: string) => Uint8Array; unlink: (path: string) => void }
}
type Say = (what: string) => void
type Host = typeof globalThis & { loadPyodide?: (o: object) => Promise<Pyodide>; importScripts?: (u: string) => void }

export const LOAD_ERROR = 'Python could not start. Check the internet and press Run again.'

// ---- A tiny zip writer (no squeezing, the files are only in memory) ----
const CRC = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0 })
function crc(b: Uint8Array): number {
  let c = 0xffffffff
  for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
export function zip(files: [string, Uint8Array][]): Uint8Array {
  const enc = new TextEncoder()
  const all = files.map(([n, d]) => ({ n: enc.encode(n), d, c: crc(d), at: 0 }))
  const size = all.reduce((s, f) => s + 76 + f.n.length * 2 + f.d.length, 22)
  const out = new Uint8Array(size)
  const v = new DataView(out.buffer)
  let p = 0
  const head = (sig: number, f: (typeof all)[0], dir: boolean) => {
    v.setUint32(p, sig, true)
    let q = p + 4
    if (dir) { v.setUint16(q, 20, true); q += 2 }
    v.setUint16(q, 20, true); v.setUint16(q + 2, 0x800, true)
    v.setUint16(q + 8, 0x5821, true) // a fixed date, 1 January 2024
    v.setUint32(q + 10, f.c, true); v.setUint32(q + 14, f.d.length, true); v.setUint32(q + 18, f.d.length, true)
    v.setUint16(q + 22, f.n.length, true)
    if (dir) v.setUint32(q + 36, f.at, true)
    p += dir ? 46 : 30
    out.set(f.n, p)
    p += f.n.length
  }
  for (const f of all) { f.at = p; head(0x04034b50, f, false); out.set(f.d, p); p += f.d.length }
  const start = p
  for (const f of all) head(0x02014b50, f, true)
  v.setUint32(p, 0x06054b50, true)
  v.setUint16(p + 8, all.length, true); v.setUint16(p + 10, all.length, true)
  v.setUint32(p + 12, p - start, true); v.setUint32(p + 16, start, true)
  return out
}

type Text = string | { b64: string }
type Where = [string, number, number][] // [part, from, size]
interface Pack { text: Record<string, Text>; bin: [string, string | Where][] }
const bytes = (t: Text): Uint8Array => (typeof t === 'string' ? new TextEncoder().encode(t) : Uint8Array.from(atob(t.b64), (c) => c.charCodeAt(0)))

// Big files lie squeezed beside the site: numpy.json and numpy.wasm.json hold {"gzip": base64}.
async function opened(f: string, get: typeof fetch = fetch): Promise<Response> {
  const r = await get(f.endsWith('.json') ? f : `${f}.json`)
  if (!r.ok) throw new Error(`${r.status} ${f}`)
  const text = atob((await r.json() as { gzip: string }).gzip), data = new Uint8Array(text.length)
  for (let i = 0; i < text.length; i++) data[i] = text.charCodeAt(i)
  return new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip')))
}

// Finds the plain files behind an archive the loader asks for.
function ownFiles(base: string, real: typeof fetch): typeof fetch {
  const get = async (f: string) => {
    if (!/\.(json|wasm)$/.test(f)) { const r = await real(base + f); if (!r.ok) throw new Error(`${r.status} ${f}`); return r }
    return opened(base + f, real)
  }
  const shared = new Map<string, Promise<Record<string, Pack>>>() // small libraries that travel together in one file
  const build = async (name: string, inside?: string) => {
    if (inside && !shared.has(name)) shared.set(name, get(`${name}.json`).then((r) => r.json() as Promise<Record<string, Pack>>))
    const pack = inside ? (await shared.get(name)!)[inside] : await (await get(`${name}.json`)).json() as Pack
    const files: [string, Uint8Array][] = Object.entries(pack.text).map(([n, t]) => [n, bytes(t)])
    const parts = new Map<string, Promise<Uint8Array>>()
    const part = (f: string) => { if (!parts.has(f)) parts.set(f, get(f).then(async (r) => new Uint8Array(await r.arrayBuffer()))); return parts.get(f)! }
    files.push(...await Promise.all(pack.bin.map(async ([n, f]) => {
      if (typeof f === 'string') return [n, await part(f)] as [string, Uint8Array]
      const out = new Uint8Array(f.reduce((k, w) => k + w[2], 0))
      let at = 0
      for (const [p, from, size] of f) { out.set((await part(p)).subarray(from, from + size), at); at += size }
      return [n, out] as [string, Uint8Array]
    })))
    return new Response(zip(files) as BodyInit, { status: 200 })
  }
  return (input, init) => {
    const url = String(input instanceof Request ? input.url : input)
    const m = /gn-pack\/([\w-]+)\/(?:([\w.-]+)\/)?|\/python_(stdlib)\.zip$/.exec(url)
    return m ? build(m[1] ?? m[3], m[2]) : real(input, init)
  }
}

// The fast maths core works right inside Python's memory. An old browser simply goes without it.
let memory: WebAssembly.Memory | undefined
async function noting<T>(work: () => Promise<T>): Promise<T> { // Python makes its memory while it starts; that one is kept
  const Real = WebAssembly.Memory
  WebAssembly.Memory = new Proxy(Real, { construct: (t, a) => { const m = Reflect.construct(t, a) as WebAssembly.Memory; if ((a[0] as WebAssembly.MemoryDescriptor).initial > 99) memory = m; return m } })
  try { return await work() } finally { WebAssembly.Memory = Real }
}
function fastMath(py: Pyodide) {
  try {
    const p = py as unknown as { registerJsModule: (n: string, m: object) => void }
    if (!memory) return
    const core = new WebAssembly.Instance(new WebAssembly.Module(Uint8Array.from(atob(FAST), (c) => c.charCodeAt(0))), { env: { memory } })
    p.registerJsModule('_gn_fastmath', { ...core.exports })
  } catch { /* numpy does it */ }
}

let starting: Promise<Pyodide> | null = null
export function boot(base: string, say: Say = () => {}): Promise<Pyodide> {
  starting ??= (async () => {
    const host = globalThis as Host
    say('Waking up Python')
    let py: Pyodide
    if (host.loadPyodide) py = await host.loadPyodide({}) // tests bring their own
    else {
      host.fetch = ownFiles(base, host.fetch.bind(host))
      if (host.importScripts) host.importScripts(`${base}pyodide.js`)
      else await new Promise<void>((ok, no) => {
        const s = document.createElement('script')
        s.src = `${base}pyodide.js`
        s.onload = () => ok()
        s.onerror = () => no(new Error(LOAD_ERROR))
        document.head.appendChild(s)
      })
      py = await noting(() => host.loadPyodide!({ indexURL: base, lockFileURL: `${base}lock.json` }))
    }
    fastMath(py)
    if (base) home = base
    py.FS.writeFile('/home/pyodide/gn_engine.py', SOURCE)
    py.FS.mkdirTree('/home/pyodide/gn_libs')
    py.runPython('import sys\nfor _p in ("/home/pyodide", "/home/pyodide/gn_libs"):\n    if _p not in sys.path: sys.path.insert(0, _p)\nimport gn_engine')
    return py
  })().catch((e) => { starting = null; throw e })
  return starting
}

const call = (py: Pyodide, code: string, args: Record<string, unknown>): string => {
  py.FS.writeFile('/tmp/gn_args.json', JSON.stringify(args))
  return py.runPython(`import json, gn_engine\n_gn_a = json.load(open('/tmp/gn_args.json'))\n${code}`) as string
}

const NICE: Record<string, string> = { sklearn: 'scikit-learn', matplotlib: 'charts', numpy: 'numpy', pandas: 'tables', PIL: 'pictures', cv2: 'OpenCV', bs4: 'Beautiful Soup', tkinter: 'windows', _openssl: '' }
const quietly = { messageCallback: () => {}, errorCallback: () => {} }

// ---- Libraries: our own, the ones that come with the site, then the internet ----
let home = '', ours: Promise<Record<string, string>> | null = null, online = true
const json = async <T,>(f: string): Promise<T> => await (await opened(home + f)).json() as T
const put = (py: Pyodide, root: string, files: Record<string, Text>) => { for (const [f, t] of Object.entries(files)) { const at = `${root}/${f}`; py.FS.mkdirTree(at.slice(0, at.lastIndexOf('/'))); py.FS.writeFile(at, bytes(t)) } }
const placed = new Set<string>()
let taken: string[] | null = null // tests hand over our own libraries themselves
export const giveOwn = (files: Record<string, string>, base: string) => { ours = Promise.resolve(files); home = base }

async function own(py: Pyodide, wanted: string[]): Promise<string[]> { // returns what they need themselves
  const all: Record<string, string> = await (ours ??= json<Record<string, string>>('own.json').catch((): Record<string, string> => { ours = null; return {} }))
  taken ??= [...new Set(Object.keys(all).map((f) => f.split('/')[0].replace(/\.py$/, '')))]
  const more: string[] = []
  for (const w of wanted) {
    if (!taken.includes(w)) continue
    for (const f of Object.keys(all)) if (f === `${w}.py` || f.startsWith(`${w}/`)) {
      const need = /^# needs: (.*)$/m.exec(all[f])
      if (need) more.push(...need[1].split(/\s+/))
      if (!placed.has(f)) { placed.add(f); put(py, '/home/pyodide/gn_libs', { [f]: all[f] }) }
    }
  }
  return more
}
// Word lists and tables some libraries expect to find.
const DATA: [RegExp, string[]][] = [
  [/stopwords/, ['stopwords']], [/word_tokenize|sent_tokenize|punkt|TextBlob|newspaper|\.sentences|sentence/, ['punkt']], [/pos_tag|perceptron|TextBlob|\.tags|noun_phrases|spacy/, ['averaged']],
  [/vader|SentimentIntensity|sentiment/i, ['vader']], [/wordnet|WordNetLemmatizer|lemma|Word\(/i, ['wordnet', 'wordnet1', 'omw']], [/corpus import names|names\.words/, ['names']], [/ne_chunk/, ['maxent', 'words', 'averaged']], [/movie_reviews/, ['movie']], [/words\.words|corpus import words/, ['words']],
]
async function data(py: Pyodide, code: string, libs: Set<string>, say: Say) {
  const files: string[] = []
  if (libs.has('nltk') || libs.has('textblob') || libs.has('spacy') || libs.has('transformers')) for (const [re, list] of DATA) if (re.test(code)) files.push(...list.map((x) => `nltk-${x}.json`))
  if (/load_dataset|plotly|px\.data/.test(code)) files.push('tables.json')
  const fresh = [...new Set(files)].filter((f) => !placed.has(f))
  if (fresh.length) say('Getting the words and tables ready')
  await Promise.all(fresh.map(async (f) => { try {
    const all = await json<Record<string, Text>>(f)
    put(py, '/home/pyodide', all)
    if (f === 'nltk-vader.json') py.FS.writeFile('/home/pyodide/nltk_data/sentiment/vader_lexicon.zip', zip(Object.entries(all).map(([n, t]) => [n.slice('nltk_data/sentiment/'.length), bytes(t)]))) // it only looks inside a zip
    placed.add(f)
  } catch { /* the program says what is missing */ } }))
}

// The learner's files lie in /drive. Every run gets its own copy of them in /content.
export interface Carried { name: string; at: number; data: Blob }
const carried = new Map<string, number>()
export async function bring(py: Pyodide, files: Carried[]): Promise<void> {
  const now = new Set(files.map((f) => f.name))
  for (const n of [...carried.keys()]) if (!now.has(n)) { carried.delete(n); try { py.FS.unlink(`/drive/${n}`) } catch { /* gone already */ } }
  for (const f of files) {
    if (carried.get(f.name) === f.at) continue
    const at = `/drive/${f.name}`
    try { py.FS.mkdirTree(at.slice(0, at.lastIndexOf('/'))); py.FS.writeFile(at, new Uint8Array(await f.data.arrayBuffer())); carried.set(f.name, f.at) } catch { /* the program says what is missing */ }
  }
}
const isMine = (lib: string) => [...carried.keys()].some((n) => n === `${lib}.py` || n.startsWith(`${lib}/`) && n.endsWith('.py'))

async function ready(py: Pyodide, code: string, say: Say): Promise<void> {
  const libs = new Set(JSON.parse(call(py, `gn_engine.needs(_gn_a['code'])`, { code })) as string[])
  libs.forEach((l) => isMine(l) && libs.delete(l))
  if (!libs.size) return
  libs.add('distutils').add('pkg_resources').add('importlib_metadata') // older libraries still look for these
  if (libs.has('flask') || libs.has('bottle')) libs.add('gn_web')
  for (let fresh = [...libs]; fresh.length;) { const more = await own(py, fresh); fresh = more.filter((x) => !libs.has(x)); fresh.forEach((x) => libs.add(x)) }
  // these draw charts and tables with something else
  if (libs.has('pandas') && /\.plot|\.hist|boxplot/.test(code)) libs.add('matplotlib')
  if (libs.has('pandas') && /read_excel|to_excel/.test(code)) libs.add('openpyxl')
  if (libs.has('pandas') && /style\.|to_markdown/.test(code)) { libs.add('jinja2'); libs.add('tabulate') }
  if (libs.has('bs4') && /lxml|xml/.test(code)) libs.add('lxml')
  if (libs.has('bs4') && /html5lib/.test(code)) libs.add('html5lib')
  if (libs.has('nltk') && /ne_chunk|classify|cluster|maxent/i.test(code)) libs.add('numpy')
  if (libs.has('xgboost') || libs.has('lightgbm')) libs.add('sklearn')
  if (libs.has('sklearn') && /plot_|Display/.test(code)) libs.add('matplotlib')
  const open = () => JSON.parse(call(py, `gn_engine.missing(_gn_a['names'])`, { names: [...libs] })) as string[]
  let gone = open()
  if (gone.length) {
    say(`Getting ${gone.map((w) => NICE[w] ?? w).slice(0, 3).join(', ')} ready`)
    try { await py.loadPackagesFromImports(gone.map((w) => `import ${w}`).join('\n'), quietly) } catch { /* next try */ }
    gone = open()
  }
  if (gone.length && online) { // anything else written in Python comes from the Python library on the internet
    try {
      await py.loadPackage(['micropip'], quietly)
      for (const w of gone) {
        say(`Getting ${w} from the internet`)
        await (py as unknown as { runPythonAsync: (c: string) => Promise<unknown> }).runPythonAsync(`import micropip\ntry:\n    await micropip.install(${JSON.stringify(FROM[w] ?? w)})\nexcept Exception as e:\n    print('micropip', e)`)
      }
    } catch { online = false }
  }
  if (libs.has('geopy')) py.runPython('import urllib.request as _u\nif not hasattr(_u, "HTTPSHandler"): _u.HTTPSHandler = _u.HTTPHandler')
  await data(py, code, libs, say)
  call(py, `import importlib; importlib.invalidate_caches()`, {})
}
const FROM: Record<string, string> = { yaml: 'pyyaml', docx: 'python-docx', pptx: 'python-pptx', dotenv: 'python-dotenv', dateutil: 'python-dateutil', attr: 'attrs', markdown: 'Markdown', Crypto: 'pycryptodome', slugify: 'python-slugify', serial: 'pyserial' }

export async function runIn(py: Pyodide, code: string, answers: string[], seed: number, say: Say = () => {}, presses: unknown[] = [], begin: () => void = () => {}): Promise<string> {
  await ready(py, code, say)
  begin()
  say('Watching every step')
  const p = py as Hands
  if (p.globals.set) { p.globals.set('_gn_hear', say); py.runPython('import gn_engine\ngn_engine.Now.hear = _gn_hear') }
  return call(py, `gn_engine.run(_gn_a['code'], _gn_a['answers'], _gn_a['seed'], _gn_a['limit'], presses=_gn_a['presses'])`, { code, answers, seed, limit: HEAVY.test(code) ? 60 : 9, presses })
}
// Programs that learn from data may take their time.
export const HEAVY = /\b(sklearn|torch|tensorflow|keras|jax|xgboost|lightgbm|gensim|statsmodels|cv2|skimage|nltk|scipy|transformers|gymnasium|catboost|umap|optuna|skopt|imblearn|mlxtend|pytorch_lightning|lightning|stable_baselines3|spacy|numba)\b/

// Gets the libraries of a program ready while it is still being written, so Run starts at once.
export async function warmIn(py: Pyodide, code: string): Promise<string> {
  await ready(py, code, () => {})
  call(py, `gn_engine.warm(_gn_a['code'])`, { code })
  return ''
}
export const checkIn = (py: Pyodide, code: string): string => call(py, `gn_engine.check(_gn_a['code'])`, { code })
export async function tryIn(py: Pyodide, code: string, begin: () => void = () => {}): Promise<string> { // does it work? without recording the steps
  await ready(py, code, () => {})
  begin()
  return call(py, `gn_engine.attempt(_gn_a['code'])`, { code })
}

// Plays a game or a window for real: it goes on by itself and hears keys and the mouse.
type Hands = Pyodide & { runPythonAsync: (c: string) => Promise<unknown>; globals: { get: (n: string) => unknown; set: (n: string, v: unknown) => void } }
export async function liveIn(py: Pyodide, code: string, answers: string[], seed: number, send: (s: string) => void): Promise<string> {
  await ready(py, code, () => {})
  const p = py as Hands
  p.globals.set('_gn_send', send)
  p.FS.writeFile('/tmp/gn_live.json', JSON.stringify({ code, answers, seed }))
  return await p.runPythonAsync(`import json, gn_engine\n_gn_l = json.load(open('/tmp/gn_live.json'))\nawait gn_engine.live(_gn_l['code'], _gn_l['answers'], _gn_l['seed'], _gn_send)`) as string
}
export const pressIn = (py: Pyodide, what: unknown) => { const p = py as Hands; p.globals.set('_gn_p', JSON.stringify(what)); py.runPython('gn_engine.press(_gn_p)') }
export const quietIn = (py: Pyodide) => { py.runPython('gn_engine.Play.on = False') }
