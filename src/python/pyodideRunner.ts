// Runs a program in real Python (CPython compiled for the web) and gets back
// every step it took. Python lives in a worker, comes with the site, and is only
// loaded when a program needs it. See engine.ts and engine.py.
import { Frame, TreeNode } from '../lang/types'
import { buildFrames, RawTrace } from './buildFrames'
import type { Pyodide } from './engine'
import type { Look, Press } from './ui'
import { Brought, driveNow, setMade } from '../lib/drive'

export interface PyRunResult {
  frames: Frame[] // step-by-step trace, for the animated visualiser
  tree: TreeNode[] // the calls made over the run
  output: string // everything it printed
  images: string[] // matplotlib charts, as PNG
  error: string | null
  errorLine: number | null
  errorAt?: [string, number] // the place in another file of the project
  truncated: boolean // only the first part was recorded
  ui?: Look // the window, web page or game of this program
  waits?: boolean // it listens for clicks
  play?: boolean // it can really be played
  broken?: boolean // Python itself did not start
  ask: string | null // the question of an input() that still needs an answer
  wrong: Mistake[] // every line that cannot work, not only the first
}
export interface Mistake { line: number | null; text: string }

export interface RunOptions { answers?: string[]; seed?: number; presses?: Press[]; extra?: Brought[]; onStatus?: (msg: string) => void }

const HEAVY = /\b(sklearn|torch|tensorflow|keras|jax|xgboost|lightgbm|gensim|statsmodels|cv2|skimage|nltk|scipy|transformers|gymnasium)\b/
const LOAD_ERROR = 'Python could not start. Check the internet and press Run again.'
const STUCK = 'This program was too heavy, so we stopped it. Try smaller numbers.'
const none: PyRunResult = { frames: [], tree: [], output: '', images: [], error: null, errorLine: null, truncated: false, ask: null, wrong: [] }

// ---- Talking to the worker ----
type Reply = { id: number; live?: string; say?: string; awake?: boolean; done?: string | Uint8Array; failed?: string }
interface Job { live?: (s: string) => void; since?: number; ok: (v: never) => void; no: (e: Error) => void; say?: (m: string) => void; timer?: number; limit: number }
let worker: Worker | null = null
let ready = false // Python has started at least once
export const pythonReady = () => ready
let count = 0
const jobs = new Map<number, Job>()

const base = () => new URL('py/', document.baseURI).href

function hire(): Worker {
  if (worker) return worker
  const w = new Worker(new URL('./engine.worker.ts', import.meta.url))
  w.onmessage = (e: MessageEvent<Reply>) => {
    const m = e.data
    const job = jobs.get(m.id)
    if (!job) return
    if (m.live !== undefined) job.live?.(m.live)
    else if (m.say) job.say?.(m.say)
    else if (m.awake) { ready = true; job.since = Date.now(); job.timer = window.setTimeout(() => fire(new Error(STUCK)), job.limit) }
    else {
      window.clearTimeout(job.timer)
      jobs.delete(m.id)
      if (m.failed !== undefined) { job.no(new Error(m.failed)); fire(new Error(LOAD_ERROR)) } // Python itself broke: the next program gets a new one
      else job.ok((m.done ?? '') as never)
    }
  }
  w.onerror = (e) => { e.preventDefault(); fire(new Error(LOAD_ERROR)) }
  return (worker = w)
}
// Lets the worker go, with everything it was doing. The next program gets a new one.
function fire(why: Error) {
  worker?.terminate()
  worker = null
  const all = [...jobs.values()]
  jobs.clear()
  for (const j of all) { window.clearTimeout(j.timer); j.no(why) }
}
// The learner's files, and the other files of a project on top of them.
const beside = (o: RunOptions) => (o.extra?.length ? [...driveNow().files.filter((f) => !o.extra!.some((x) => x.name === f.name)), ...o.extra] : driveNow().files)
function send<T = string>(what: 'start' | 'run' | 'check' | 'try' | 'warm' | 'take', code: string, o: RunOptions = {}, limit = 30000): Promise<T> {
  return new Promise((ok, no) => {
    const id = ++count
    jobs.set(id, { ok, no, say: o.onStatus, limit })
    hire().postMessage({ id, do: what, base: base(), code, answers: o.answers ?? [], seed: o.seed ?? 1, presses: o.presses ?? [], files: beside(o) })
  })
}

// Plays a game or window for real. Gives back how to press keys in it and how to stop it.
export function playPython(code: string, o: RunOptions, show: (now: { ui?: Look; output?: string }) => void, over: (error: Mistake | null) => void): { press: (p: Press) => void; stop: () => void } {
  const id = ++count
  let on = true
  const end = (e: Mistake | null) => { if (on) { on = false; over(e) } }
  jobs.set(id, { ok: (v) => end((JSON.parse(v) as { error: Mistake | null }).error), no: (e) => end({ text: e.message, line: null }), live: (s) => on && show(JSON.parse(s)), limit: 0 })
  const w = hire()
  w.postMessage({ id, do: 'live', base: base(), code, answers: o.answers ?? [], seed: o.seed ?? 1, files: beside(o) })
  return { press: (p) => w.postMessage({ id, do: 'press', press: p }), stop: () => { if (on) { on = false; w.postMessage({ id, do: 'quiet' }) } } }
}

// Without a worker (in tests) Python runs right here.
let here: Promise<Pyodide> | null = null
async function direct(what: 'run' | 'check' | 'try', code: string, o: RunOptions): Promise<string> {
  const e = await import('./engine')
  const py = await (here ??= e.boot(''))
  return what === 'run' ? e.runIn(py, code, o.answers ?? [], o.seed ?? 1, o.onStatus, o.presses) : what === 'try' ? e.tryIn(py, code) : e.checkIn(py, code)
}
const alone = () => typeof Worker === 'undefined'

// Starts loading Python quietly, so Run is quick later.
export const wakePython = () => { if (!alone()) void send('start', '').catch(() => {}) }

// Gets a program's libraries ready while it is still being written.
let warmed = ''
export function warmPython(code: string) {
  const libs = (code.match(/^\s*(?:import|from)\s+.+$/gm) ?? []).sort().join('\n')
  if (alone() || !libs || libs === warmed) return
  warmed = libs
  void send('warm', code).catch(() => { warmed = '' })
}

export async function runPython(code: string, options: RunOptions = {}): Promise<PyRunResult> {
  try {
    const raw = JSON.parse(await (alone() ? direct('run', code, options) : send('run', code, options, HEAVY.test(code) ? 120000 : 30000))) as RawTrace
    ready = true
    setMade(raw.files ?? [])
    const { frames, tree } = buildFrames(raw, raw.source, options.presses?.at(-1))
    return { frames, tree, images: raw.images, output: raw.output, ui: raw.ui >= 0 ? JSON.parse(raw.uis[raw.ui]) as Look : undefined, waits: raw.waits, play: raw.play, truncated: raw.truncated, ask: raw.ask, error: raw.error?.text ?? null, errorLine: raw.error?.line ?? null, errorAt: raw.error?.at, wrong: raw.error ? raw.wrong ?? [] : [] }
  } catch (e) {
    const text = e instanceof Error ? e.message : String(e)
    return { ...none, broken: text !== STUCK, error: /^(stopped|This program)/.test(text) ? text : LOAD_ERROR }
  }
}

// A file the program wrote.
export const takeFile = async (name: string): Promise<Blob> => new Blob([await send<Uint8Array>('take', name) as BlobPart])

// Only asks "is this correct Python?".
export async function checkPython(code: string): Promise<{ text: string; line: number | null } | null> {
  return JSON.parse(await (alone() ? direct('check', code, {}) : send('check', code)))
}
// Does this program work? Answers with the first mistake, or null. Used by the lightning button.
export async function tryPython(code: string): Promise<Mistake | null> {
  return JSON.parse(await (alone() ? direct('try', code, {}) : send('try', code, {}, 8000)))
}
// Stops a program that has been running for a while. Loading Python is never cut off.
export const stopPython = () => { if ([...jobs.values()].some((j) => j.since && Date.now() - j.since > 1200)) fire(new Error('stopped')) }
