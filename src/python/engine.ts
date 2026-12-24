// Starts real Python and hands programs to it. This file runs inside a worker,
// so a heavy program never freezes the page (and in tests, straight in Node).
//
// Python comes with the site (public/py, made by tools/python/pack.mjs). Its own
// loader expects archives, so they are put together here from the plain files.
import SOURCE from './engine.py?raw'

export type Pyodide = {
  runPython: (code: string) => unknown
  loadPackage: (names: string[], opts?: object) => Promise<unknown>
  loadPackagesFromImports: (code: string, opts?: object) => Promise<unknown>
  globals: { get: (name: string) => unknown }
  FS: { writeFile: (path: string, data: string) => void }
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

interface Pack { text: Record<string, string>; bin: [string, string][] }

// Finds the plain files behind an archive the loader asks for.
function ownFiles(base: string, real: typeof fetch): typeof fetch {
  const get = async (f: string) => {
    const r = await real(base + f)
    if (!r.ok) throw new Error(`${r.status} ${f}`)
    return r
  }
  const build = async (name: string) => {
    const pack = await (await get(`${name}.json`)).json() as Pack
    const enc = new TextEncoder()
    const files: [string, Uint8Array][] = Object.entries(pack.text).map(([n, t]) => [n, enc.encode(t)])
    files.push(...await Promise.all(pack.bin.map(async ([n, f]) => [n, new Uint8Array(await (await get(f)).arrayBuffer())] as [string, Uint8Array])))
    return new Response(zip(files) as BodyInit, { status: 200 })
  }
  return (input, init) => {
    const url = String(input instanceof Request ? input.url : input)
    const m = /gn-pack\/([\w-]+)\/|\/python_(stdlib)\.zip$/.exec(url)
    return m ? build(m[1] ?? m[2]) : real(input, init)
  }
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
      py = await host.loadPyodide!({ indexURL: base, lockFileURL: `${base}lock.json` })
    }
    py.FS.writeFile('/home/pyodide/gn_engine.py', SOURCE)
    py.runPython('import sys\nif "/home/pyodide" not in sys.path: sys.path.insert(0, "/home/pyodide")\nimport gn_engine')
    return py
  })().catch((e) => { starting = null; throw e })
  return starting
}

const call = (py: Pyodide, code: string, args: Record<string, unknown>): string => {
  py.FS.writeFile('/tmp/gn_args.json', JSON.stringify(args))
  return py.runPython(`import json, gn_engine\n_gn_a = json.load(open('/tmp/gn_args.json'))\n${code}`) as string
}

const NICE: Record<string, string> = { sklearn: 'scikit-learn', matplotlib: 'charts', numpy: 'numpy', pandas: 'tables', PIL: 'pictures' }

export async function runIn(py: Pyodide, code: string, answers: string[], seed: number, say: Say = () => {}): Promise<string> {
  const wanted = JSON.parse(call(py, `gn_engine.needs(_gn_a['code'])`, { code })) as string[]
  if (wanted.length) {
    say(`Getting ${wanted.map((w) => NICE[w] ?? w).slice(0, 3).join(', ')} ready`)
    try {
      await py.loadPackagesFromImports(wanted.map((w) => `import ${w}`).join('\n'), { messageCallback: () => {}, errorCallback: () => {} })
      // pandas and scikit-learn draw charts and tables with these
      if (wanted.includes('pandas') && /\.plot|\.hist/.test(code)) await py.loadPackage(['matplotlib'], { messageCallback: () => {} })
    } catch { /* the program itself then says what is missing */ }
  }
  say('Watching every step')
  return call(py, `gn_engine.run(_gn_a['code'], _gn_a['answers'], _gn_a['seed'])`, { code, answers, seed })
}

export const checkIn = (py: Pyodide, code: string): string => call(py, `gn_engine.check(_gn_a['code'])`, { code })
export async function tryIn(py: Pyodide, code: string): Promise<string> { // does it work? without recording the steps
  const wanted = JSON.parse(call(py, `gn_engine.needs(_gn_a['code'])`, { code })) as string[]
  if (wanted.length) await py.loadPackagesFromImports(wanted.map((w) => `import ${w}`).join('\n'), { messageCallback: () => {}, errorCallback: () => {} }).catch(() => {})
  return call(py, `gn_engine.attempt(_gn_a['code'])`, { code })
}
