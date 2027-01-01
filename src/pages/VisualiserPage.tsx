import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import Blocks from '../components/Blocks'
import Icon from '../components/icons'
import Picker, { Choice } from '../components/Picker'
import { OutputMark } from '../components/RunIcons'
import Bolt from '../components/Bolt'
import Divider from '../components/Divider'
import Side, { DropAnywhere, lastTab, Tab } from '../components/Side'
import Shortcuts from '../components/Shortcuts'
import { EXAMPLES } from '../lang/examples'
import { run } from '../lang/interpreter'
import { bare } from '../python/terminal'
import { Frame, TreeNode } from '../lang/types'
import { CSA } from '../java/lessons'
import { point, runJava } from '../java/run'
import { COURSES, courseOf, findLesson } from '../lessons/data'
import { markWatched, useWatched } from '../lib/lessons'
import { saveFile } from '../lib/files'
import { copyText, useDrive } from '../lib/drive'
import { buildShareUrl, loadCode, ModeName, readSharedState, saveCode } from '../lib/prefs'
import { firstValue, fixCode, fixLive, whatChanged } from '../lib/fix'
import { plain as inWords } from '../lib/plain'
import { addMinutes } from '../lib/progress'
import { PY_EXAMPLES } from '../python/examples'
import Editor, { EditorHandle } from '../viz/Editor'
import { usePlayback } from '../viz/usePlayback'
import { useAuth } from '../lib/auth'
import type { Look, Press } from '../python/ui'
import VizPanel from '../viz/VizPanel'
import { STARTER_FILES } from './FilesPage'

export interface OpenRequest { code?: string; mode?: ModeName; example?: string; lesson?: string; name?: string }

interface Shown {
  code: string
  frames: Frame[]
  tree: TreeNode[]
  images: string[]
  error: string | null
  errorLine: number | null
  engine: 'learn' | 'python' | 'waiting' // waiting = needs the Python engine; press Run
  waits?: boolean // its window listens for clicks
  play?: boolean // a game or window that can really be played
  wrong?: number[] // every line that cannot work
  ask?: boolean // stopped at an input()
  unsure?: boolean // the easy engine saw a mistake; real Python has not agreed yet
}

const MODES: Choice[] = [
  { id: 'learn', title: 'Easy Python', sub: 'Best place to start', icon: 'star', color: '#8B5CF6' },
  { id: 'python', title: 'Real Python', sub: 'Charts, data and smart programs', icon: 'dash', color: '#0EA5E9' },
  { id: 'java', title: 'Java', sub: 'For high school', icon: 'cup', color: '#F97316' },
]
const PAINT = ['#8B5CF6', '#0EA5E9', '#EC4899', '#F59E0B', '#10B981']

const LISTS = {
  learn: EXAMPLES.map((e) => ({ id: e.id, title: e.title, sub: e.description, code: e.code })),
  java: CSA.map((e) => ({ id: e.id, title: e.title, sub: e.idea, code: e.code })),
  python: PY_EXAMPLES.map((e) => ({ id: e.id, title: e.title, sub: e.tag, code: e.code })),
}

type Item = { mode?: ModeName; id: string; title: string; sub: string; code: string }
// The programs in the tab row: a course's lessons, or the starter programs.
const itemsOf = (m: ModeName, course: string | null): Item[] => {
  const c = m !== 'python' && COURSES.find((x) => x.id === course)
  return c ? c.lessons.map((l) => ({ mode: l.lang ?? 'learn', id: l.id, title: l.title, sub: l.idea, code: l.code })) : LISTS[m]
}


function quick(code: string, java = false): Shown {
  const r = java ? runJava(code) : run(code)
  if (r.unsupported) return { code, frames: [], tree: [], images: [], error: null, errorLine: null, engine: 'waiting' }
  return { code, frames: r.frames, tree: r.tree, images: [], error: r.error, errorLine: r.errorLine, engine: 'learn' }
}

const COURSE_KEY = 'gradenext:studio-course'
const ORDER_KEY = 'gradenext:tab-order'
// The learner's own tab order; new programs go to the end.
function loadOrders(): Record<ModeName, string[]> {
  let saved: Partial<Record<ModeName, string[]>> = {}
  try { saved = JSON.parse(localStorage.getItem(ORDER_KEY) ?? '{}') ?? {} } catch { /* use the default */ }
  const fix = (m: ModeName) => {
    const ids = LISTS[m].map((e) => e.id)
    const mine = Array.isArray(saved[m]) ? [...new Set(saved[m])].filter((id) => ids.includes(id)) : []
    return [...mine, ...ids.filter((id) => !mine.includes(id))]
  }
  return { learn: fix('learn'), python: fix('python'), java: fix('java') }
}

// Programs that come with CodeNext were checked before; anything else is checked by real Python.
const OURS = new Set([...EXAMPLES, ...CSA, ...COURSES.flatMap((c) => c.lessons)].map((e) => e.code.trim()))
const BIG = /^\s*(?:import|from)\s+(?:sklearn|torch|torchvision|tensorflow|keras|jax|xgboost|lightgbm|gensim|statsmodels|cv2|skimage|nltk|scipy|transformers|gymnasium|gym|pygame|tkinter|customtkinter|streamlit|gradio|flask|fastapi|uvicorn|spacy|textblob|seaborn|plotly|wordcloud|langchain\w*|openai|anthropic|google|ollama|llama_index|sentence_transformers|huggingface_hub|diffusers|chromadb|faiss|groq|mistralai|cohere|wikipedia|pgzrun|catboost|umap|hdbscan|numba|cupy|pytorch_lightning|lightning|torchmetrics|datasets|evaluate|langgraph|crewai|optuna|skopt|hyperopt|imblearn|mlxtend|yellowbrick|stable_baselines3|accelerate|yfinance|bottle|pymongo|reportlab|openpyxl|docx|bokeh|altair|sqlalchemy|requests)\b/m
const LUCKY = /\b(random|randint|choice|shuffle|time|datetime|input|id|hash)\b/

const waiting = (code: string): Shown => ({ code, frames: [], tree: [], images: [], error: null, errorLine: null, engine: 'waiting' })

export default function VisualiserPage() {
  const location = useLocation()
  const asked = location.state as OpenRequest | null
  const [shared] = useState(readSharedState)
  const [course, setCourseState] = useState<string | null>(() => {
    if (asked?.lesson) return courseOf(asked.lesson)?.id ?? null
    if (asked || shared) return null
    try { return localStorage.getItem(COURSE_KEY) || null } catch { return null }
  })
  const setCourse = useCallback((id: string | null) => {
    setCourseState(id)
    try { localStorage.setItem(COURSE_KEY, id ?? '') } catch { /* private mode */ }
  }, [])
  const [mode, setMode] = useState<ModeName>(findLesson(asked?.lesson)?.lang ?? asked?.mode ?? shared?.mode ?? 'learn')
  const [code, setCodeState] = useState(() => findLesson(asked?.lesson)?.code ?? asked?.code ?? shared?.code ?? loadCode(mode) ?? LISTS[mode][0].code)
  const [title, setTitle] = useState(() => findLesson(asked?.lesson)?.title ?? asked?.name ?? itemsOf(mode, course).find((e) => e.code === code)?.title ?? 'My program')
  const [shownRun, setShownRun] = useState<Shown>(() => (mode !== 'python' ? quick(code, mode === 'java') : waiting(code)))
  const [busy, setBusy] = useState<string | null>(null)
  const [toast, setToast] = useState('')
  const [before, setBefore] = useState<string | null>(null) // the code before the last repair, for Undo
  const [said, setSaid] = useState('') // what that repair did
  const [naming, setNaming] = useState<string | null>(null)
  const [pane, setPane] = useState<'code' | 'watch'>('code')
  const editor = useRef<EditorHandle>(null)
  const job = useRef(0)
  const playback = usePlayback(shownRun.frames, !shownRun.error)
  const { play, reset } = playback
  const [orders, setOrders] = useState(loadOrders)
  const items = itemsOf(mode, course)
  const order = mode !== 'python' && course ? items.map((e) => e.id) : orders[mode]
  const reorder = (next: string[]) => {
    const all = { ...orders, [mode]: next }
    setOrders(all)
    try { localStorage.setItem(ORDER_KEY, JSON.stringify(all)) } catch { /* private mode */ }
  }

  // The last version that worked, for the lightning button.
  const good = useRef<string[]>([])
  const [mended, setMended] = useState<{ line: number; key: number } | null>(null)
  useEffect(() => { if (shownRun.engine !== 'waiting' && !shownRun.error) good.current = [shownRun.code] }, [shownRun])

  const show = useCallback((next: Shown) => {
    job.current++
    setBusy(null)
    setShownRun(next)
    reset()
  }, [reset])

  const open = useCallback((next: { mode?: ModeName; code: string; title: string }) => {
    const m = next.mode ?? mode
    setMode(m)
    setCodeState(next.code)
    setTitle(next.title)
    good.current = []
    setPlain(false)
    setMended(null)
    setBefore(null)
    show(m !== 'python' ? quick(next.code, m === 'java') : waiting(next.code))
  }, [mode, show])

  // Opened from Files, the command palette or a challenge
  const firstKey = useRef(location.key)
  useEffect(() => {
    if (location.key === firstKey.current && !asked?.example) return
    if (!asked) return
    const lesson = findLesson(asked.lesson)
    if (lesson) {
      setCourse(courseOf(lesson.id)!.id)
      open({ mode: lesson.lang ?? 'learn', code: lesson.code, title: lesson.title })
      return
    }
    const m = asked.mode ?? 'learn'
    const ex = asked.example ? LISTS[m].find((e) => e.id === asked.example) : null
    if (ex) setCourse(null)
    if (ex) open({ mode: m, code: ex.code, title: ex.title })
    else if (asked.code !== undefined) open({ mode: m, code: asked.code, title: asked.name ?? 'My program' })
  }, [location.key]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { saveCode(mode, code) }, [mode, code])
  useEffect(() => {
    if (!toast) return
    const t = window.setTimeout(() => setToast(''), 2600)
    return () => window.clearTimeout(t)
  }, [toast])

  // Runs a program in real Python. Java arrives here already translated.
  const inPython = useCallback(async (text: string, m: ModeName, o: { answers?: string[]; seed?: number; presses?: Press[]; onStatus?: (s: string) => void } = {}): Promise<Shown & { output: string; broken?: boolean }> => {
    const { runPython } = await import('../python/pyodideRunner')
    const java = m === 'java' ? runJava(text).translation : null
    const raw = await runPython(java?.python ?? text, o)
    const r = java ? { ...raw, ...point(raw, java), errorLine: raw.errorLine ? java.map[raw.errorLine - 1] || null : null } : raw
    return { code: text, frames: r.frames, tree: r.tree, images: r.images, error: r.error, errorLine: r.errorLine, engine: 'python', ask: r.ask !== null, waits: raw.waits, play: raw.play, output: raw.output, broken: raw.broken, wrong: java ? [] : raw.wrong.flatMap((w) => w.line ?? []) }
  }, [])

  // The easy engine is quick and explains more, but only real Python has the last word.
  const settle = useCallback(async (text: string, m: ModeName, easy: Shown, seed = 1): Promise<Shown> => {
    if (easy.engine === 'learn' && !easy.error && (m === 'java' || OURS.has(text.trim()))) return easy
    if (m === 'java' && easy.engine === 'learn') return easy
    const real = await inPython(text, m, { seed })
    if (real.broken) return easy.engine === 'learn' ? { ...easy, unsure: false } : real
    if (easy.engine !== 'learn') return real
    if (easy.error) return real.error && real.errorLine === easy.errorLine ? { ...easy, unsure: false, wrong: real.wrong } : real
    const same = easy.frames[easy.frames.length - 1]?.output.join('\n').trimEnd() === bare(real.output).trimEnd()
    return same || LUCKY.test(text) ? easy : real
  }, [inPython])

  // While typing, get the steps ready after a short pause. New files count too: now the program may find its data.
  const checked = useRef('')
  const [side, setSide] = useState<Tab | null>(lastTab)
  const { turn } = useDrive()
  const turned = useRef(turn)
  useEffect(() => {
    if (turned.current !== turn) { turned.current = turn; if (/open\(|read_|load|import|Path|listdir|glob/.test(code) && shownRun.error) checked.current = '' }
    if (code === shownRun.code && checked.current === mode + code) return
    const t = window.setTimeout(async () => {
      const easy = mode !== 'python' ? quick(code, mode === 'java') : waiting(code)
      if (code !== shownRun.code) show({ ...easy, unsure: !!easy.error && mode !== 'java' })
      checked.current = mode + code
      if (!code.trim()) return
      if (mode === 'python' && LISTS.python.some((e) => e.code === code)) { void import('../python/pyodideRunner').then((p) => p.wakePython()); return }
      const mine = job.current
      if (BIG.test(code)) { // big libraries and windows wait for Run; only the mistakes are looked for now
        const { checkPython, warmPython } = await import('../python/pyodideRunner')
        const bad = await checkPython(code).catch(() => null)
        if (!bad) warmPython(code)
        if (job.current === mine) setShownRun(bad ? { ...waiting(code), error: bad.text, errorLine: bad.line } : waiting(code))
        return
      }
      const best = await settle(code, mode, easy)
      if (job.current !== mine) return
      if (best === easy || best.ask) setShownRun((now) => (now.unsure ? { ...now, unsure: false } : now))
      else { job.current++; setShownRun(best); reset() }
    }, 1000)
    return () => window.clearTimeout(t)
  }, [code, mode, shownRun.code, show, settle, reset, turn]) // eslint-disable-line react-hooks/exhaustive-deps

  // Python starts quietly a moment after the page opens, so the first Run does not wait for it.
  useEffect(() => { const t = window.setTimeout(() => void import('../python/pyodideRunner').then((p) => p.wakePython()), 1500); return () => window.clearTimeout(t) }, [])

  const { allowed } = useAuth()
  const [plain, setPlain] = useState(false) // only the output, no animation
  const presses = useRef<Press[]>([]) // what was clicked in the program's own window
  const waitingFor = useRef<Press[]>([])
  const pressing = useRef(false)
  const live = useRef<{ press: (p: Press) => void; stop: () => void } | null>(null)
  const [now, setNow] = useState<{ ui?: Look; output?: string } | null>(null)
  const answers = useRef<string[]>([])
  const seed = useRef(1)
  const start = useCallback(async (only: boolean) => {
    if (!allowed()) return
    setPlain(only)
    setPane('watch')
    addMinutes(0.1)
    answers.current = []
    presses.current = []
    live.current?.stop()
    live.current = null
    setNow(null)
    seed.current = Math.floor(Math.random() * 1e9)
    checked.current = mode + code
    if (mode !== 'python' && shownRun.engine !== 'python') {
      const r = quick(code, mode === 'java')
      if (r.engine === 'learn' && !r.error) {
        show(r)
        if (!only) play()
        return
      }
    }
    // Everything else runs in real Python, and animates the same way.
    const { stopPython } = await import('../python/pyodideRunner')
    stopPython()
    show(waiting(code))
    const mine = job.current
    setBusy('Waking up Python')
    const easy = mode === 'learn' ? quick(code) : waiting(code)
    const real = await inPython(code, mode, { seed: seed.current, onStatus: (msg) => { if (job.current === mine) setBusy(msg) } })
    if (job.current !== mine) return
    // For a real mistake, the easy engine often explains it in simpler words.
    const r = real.error && easy.error && !real.broken && real.errorLine === easy.errorLine && easy.engine === 'learn' ? { ...easy, wrong: real.wrong } : real
    setBusy(null)
    setShownRun(r)
    if (!only && r.frames.length > 1) play()
  }, [code, mode, play, show, allowed, inPython, shownRun.engine])
  const runNow = useCallback(() => void start(false), [start])
  useEffect(() => { if (playback.playing) setPlain(false) }, [playback.playing])

  // An answer to input(): the program starts again with the answers so far,
  // which takes the same steps, and goes on from where it stopped.
  const answer = useCallback(async (text: string) => {
    const at = shownRun.frames.length - 1
    const mine = job.current
    answers.current = [...answers.current, text]
    const r = await inPython(code, mode, { answers: answers.current, seed: seed.current })
    if (job.current !== mine) return
    setShownRun(r)
    if (plain) playback.seek(r.frames.length - 1)
    else play(Math.min(at, r.frames.length - 1))
  }, [shownRun.frames.length, code, mode, inPython, plain, playback, play])

  // A click in the program's window: that part of the program runs and is noted step by step.
  const press = useCallback(async (p: Press) => {
    if (live.current) { live.current.press(p); return }
    waitingFor.current.push(p)
    if (pressing.current) return
    pressing.current = true
    const mine = job.current
    while (waitingFor.current.length && job.current === mine) {
      presses.current = [...presses.current, ...waitingFor.current.splice(0)]
      const r = await inPython(code, mode, { answers: answers.current, seed: seed.current, presses: presses.current })
      if (job.current !== mine) break
      setShownRun(r)
      playback.seek(r.frames.length - 1)
    }
    waitingFor.current = []
    pressing.current = false
  }, [code, mode, inPython, playback])
  // Really playing: the game goes on by itself and hears the keys.
  const playIt = useCallback(async () => {
    const { playPython } = await import('../python/pyodideRunner')
    setNow({ ui: shownRun.frames[shownRun.frames.length - 1]?.ui, output: '' })
    const me = playPython(code, { answers: answers.current, seed: seed.current }, (x) => setNow((was) => ({ ...was, ...x })), (bad) => {
      if (live.current !== me) return
      live.current = null
      setNow(null)
      if (bad) setShownRun((was) => ({ ...was, error: bad.text, errorLine: bad.line }))
    })
    live.current = me
  }, [code, shownRun.frames])
  const stopIt = useCallback(() => { live.current?.stop(); live.current = null; setNow(null) }, [])
  useEffect(() => stopIt, [code, mode, stopIt])

  // The lightning button. It works at any time, also while the program runs: that run is stopped first.
  const [mending, setMending] = useState(false)
  async function fixIt() {
    if (mending) return
    const java = mode === 'java'
    const past = [...good.current, ...(original ? [original.code] : [])]
    const mine = ++job.current
    setBusy(null)
    setMending(true)
    const py = java ? null : import('../python/pyodideRunner')
    void py?.then((p) => p.stopPython())
    const easyTest = (c: string) => { const r = java ? runJava(c, false, 20000) : run(c, { record: false, maxSteps: 20000 }); return { error: r.error, line: r.errorLine, unsupported: r.unsupported } }
    let text = code
    const quickly = mode === 'python' || shownRun.engine === 'python' ? null : fixCode(code, easyTest, past, java)
    if (quickly) text = quickly.code
    if (py && (!quickly || !easyWorks(text))) {
      const { tryPython } = await py
      const live = await fixLive(text, async (c) => { const bad = await tryPython(c); return { error: bad?.text ?? null, line: bad?.line ?? null } }, past).catch(() => null)
      if (live) text = live.code
    }
    setMending(false)
    if (job.current !== mine) return
    if (text === code) { setToast(shownRun.errorLine ? `Line ${shownRun.errorLine} is wrong. Try to write it again.` : 'Check your code'); return }
    const now = mode !== 'python' ? quick(text, java) : waiting(text)
    const a = code.split('\n'), first = text.split('\n').findIndex((l, i) => l !== a[i])
    checked.current = mode + text
    setCodeState(text)
    show(now)
    setMended({ line: Math.max(0, first) + 1, key: Date.now() })
    setBefore(code)
    setSaid(whatChanged(code, text))
    const best = await settle(text, mode, now)
    setShownRun((was) => (was.code === text && !best.ask ? best : was))
    if (!best.error && best.code === text && best.frames.length > 1) { setPlain(false); play() }
  }
  const easyWorks = (c: string) => { const r = run(c, { record: false, maxSteps: 20000 }); return !r.error && !r.unsupported }
  const edit = (next: string) => { setCodeState(next); if (before !== null) { setBefore(null); setMended(null) } }
  function undoFix() {
    if (before === null) return
    setCodeState(before)
    show(mode !== 'python' ? quick(before, mode === 'java') : waiting(before))
    setMended(null)
    setBefore(null)
  }

  function switchMode(m: ModeName) {
    if (m === mode) return
    const saved = loadCode(m) ?? LISTS[m][0].code
    setCourse(null)
    open({ mode: m, code: saved, title: LISTS[m].find((e) => e.code === saved)?.title ?? 'My program' })
  }

  async function share() {
    setToast(await copyText(buildShareUrl({ mode, code })) ? 'Link copied. Anyone who opens it gets this code.' : 'Copying was blocked by the browser')
  }

  function save(e: React.FormEvent) {
    e.preventDefault()
    const name = (naming ?? '').trim().replace(/\.(py|java)$/, '')
    if (!name || !allowed()) return
    setNaming(null)
    saveFile(`${name}.${mode === 'java' ? 'java' : 'py'}`, mode, code, STARTER_FILES)
    setTitle(name)
    setToast('Saved to your Files')
  }

  // Ctrl+A on this page means the program, never the whole page.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || el.closest('input, textarea, [contenteditable=true]')) return
      const key = e.key.toLowerCase()
      if (key === 'a') { e.preventDefault(); setPane('code'); editor.current?.selectAll() }
      else if (key === 's') { e.preventDefault(); setNaming(title) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [title])
  const [keys, setKeys] = useState(false)

  const frame = shownRun.frames[playback.index]
  const fresh = shownRun.code === code
  const line = fresh && playback.index > 0 ? frame?.line ?? 0 : 0
  const error = fresh && !shownRun.unsure ? shownRun.error : null
  const why = (() => {
    if (!error) return ''
    const at = code.split('\n')[(shownRun.errorLine ?? 0) - 1] ?? '', name = (/name '(\w+)' is not defined/.exec(error) ?? /variable called "(\w+)"/.exec(error))?.[1]
    const text = inWords(name ? `NameError: name '${name}' is not defined` : error, at)
    return /has no value yet/.test(text) ? `${text} Write ${name} = ${firstValue(name!, code)} first.` : text
  })()
  const others = error ? (shownRun.wrong ?? []).filter((n) => n !== shownRun.errorLine) : []
  const away = !!error && /cannot run in a web page/.test(error) // nothing is wrong, it only needs a real computer
  const wrongLine = away ? 'Only on a computer' : shownRun.errorLine ? `Line ${shownRun.errorLine} is wrong` : 'Something is wrong'
  const original = items.find((e) => e.title === title)
  const lesson = mode !== 'python' && course ? COURSES.find((c) => c.id === course)?.lessons.find((l) => l.title === title) : undefined
  const at = items.findIndex((e) => e.title === title)
  const watched = useWatched()
  const goTo = (i: number) => { const e = items.find((x) => x.id === order[i]); if (e) open({ mode: e.mode, code: e.code, title: e.title }) }
  const spot = order.indexOf(original?.id ?? '')
  const pickCourse = (id: string) => {
    const c = COURSES.find((x) => x.id === id)
    setCourse(c?.id ?? null)
    const first = c?.lessons[0]
    const start = first ?? LISTS[mode][0]
    open({ mode: first ? first.lang ?? 'learn' : mode, code: start.code, title: start.title })
  }
  const courses: Choice[] = [
    { id: '', title: mode === 'java' ? 'Java programs' : 'Starter programs', sub: mode === 'java' ? 'Short and simple' : 'Fun first programs', icon: 'learn', color: '#8B5CF6' },
    ...COURSES.map((c) => ({ id: c.id, title: c.name, sub: c.who, icon: c.icon, color: c.color })),
  ]
  const programs: Choice[] = order.map((id, i) => { const e = items.find((x) => x.id === id)!; return { id, title: e.title, sub: e.sub, color: PAINT[i % PAINT.length], done: watched.includes(id) } })
  const upNext = lesson && at >= 0 ? items[at + 1] : undefined
  const atEnd = shownRun.frames.length > 1 && playback.index === shownRun.frames.length - 1
  useEffect(() => { if (lesson && atEnd && !shownRun.error) markWatched(lesson.id) }, [lesson, atEnd, shownRun.error])

  return (
    <div className="cx-studio">
      <div className="cx-tools">
        <Picker label="Language" value={mode} now={MODES.find((m) => m.id === mode)!} choices={MODES} onPick={(id) => switchMode(id as ModeName)} />
        {mode !== 'python' && <Picker label="Course" value={course ?? ''} now={courses.find((c) => c.id === (course ?? ''))!} choices={courses} onPick={pickCourse} />}
        <div className="cx-hop">
          <button onClick={() => goTo(spot - 1)} disabled={spot <= 0} aria-label="Program before" title="Program before"><svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M17 4L6 12l11 8z" /></svg></button>
          <Picker wide numbered label="Program" value={original?.id ?? 'mine'} now={programs[spot] ?? { id: 'mine', title, color: '#8B5CF6' }} choices={programs} onPick={(id) => goTo(order.indexOf(id))} onMove={mode !== 'python' && course ? undefined : reorder} />
          <button onClick={() => goTo(spot + 1)} disabled={spot >= order.length - 1} aria-label="Next program" title="Next program"><svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4l11 8-11 8z" /></svg></button>
        </div>
        {lesson && <p className="cx-idea"><b>{lesson.idea}</b><span>{lesson.ref}</span></p>}
        <div className="cx-tools-right">
          <button className="cx-text-btn cx-keys-btn" onClick={() => setKeys(true)}><Icon name="keys" size={17} />Shortcuts</button>
          <button className="cx-text-btn" onClick={() => setNaming(title)}><Icon name="save" size={17} />Save</button>
          <button className="cx-text-btn" onClick={share}><Icon name="share" size={17} />Share</button>
        </div>
        <div className="cx-seg cx-pane-switch" role="group" aria-label="View">
          <button className={pane === 'code' ? 'on' : ''} onClick={() => setPane('code')}>Code</button>
          <button className={pane === 'watch' ? 'on' : ''} onClick={() => setPane('watch')}>Watch</button>
        </div>
      </div>
      <div className="cx-window cx-room">
      <Side tab={side} onTab={setSide} code={code} java={mode === 'java'} frame={fresh ? frame : undefined} say={setToast} note={toast} onUse={(s) => { setPane('code'); if (window.innerWidth <= 940) setSide(null); editor.current?.insertBlock(s) }}
        onOpen={(text, name) => { setCourse(null); open({ mode: /\bpublic (static|class)\b/.test(text) ? 'java' : 'python', code: text, title: name }); setPane('code') }}
        onLine={(n) => { setPane('code'); if (window.innerWidth <= 940) setSide(null); editor.current?.goTo(n) }} onFind={() => { setPane('code'); if (window.innerWidth <= 940) setSide(null); window.setTimeout(() => editor.current?.find(), 30) }} />
      <div className={`cx-body show-${pane}`}>
        <section className="cx-left">
          <Editor ref={editor} java={mode === 'java'} code={code} onChange={edit} onRun={runNow} onSave={() => setNaming(title)} away={away} activeLine={line} errorLine={error ? shownRun.errorLine : null} wrong={others} mended={mended} />
          {error && <div className={`cx-error ${away ? 'away' : ''}`} role="alert"><p><b>{wrongLine}</b><span>{why}</span>{others.length > 0 && <small>Also wrong: line {others.join(', ')}</small>}</p>{!away && <Bolt busy={mending} line={shownRun.errorLine} onFix={() => void fixIt()} label />}</div>}
          {!error && before !== null && mended && <div className="cx-error good" role="status"><p><b>{said}</b></p><button onClick={undoFix}>Undo</button></div>}
          <Blocks java={mode === 'java'} onPick={(s) => editor.current?.insertBlock(s)} onDrag={(x, y) => editor.current?.dragOver(x, y)} onDrop={(x, y, s) => editor.current?.dropBlock(x, y, s)} />
          <div className="cx-actions">
            <button className="cx-run" onClick={runNow} disabled={!!busy}><svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 4l15 8-15 8z" /></svg>{busy ? 'Working…' : 'Run'}</button>
            <button className={`cx-run ghost ${plain ? 'on' : ''}`} onClick={() => void start(true)} disabled={!!busy} aria-pressed={plain} title="See the output without the animation"><OutputMark />Output</button>
            <button className="cx-run ghost cx-files-btn" onClick={() => setSide('files')}><Icon name="files" size={18} />Files</button>
            {upNext && atEnd && <button className="cx-run ghost" onClick={() => open({ mode: upNext.mode, code: upNext.code, title: upNext.title })}>Next: {upNext.title}</button>}
            {original && original.code !== code && <button className="cx-text-btn" onClick={() => open({ code: original.code, title: original.title })}>Reset example</button>}
          </div>
        </section>
        <Divider />
        <section className="cx-right">
          <VizPanel plain={plain} java={mode === 'java'} onAnswer={answer} app={{ send: shownRun.waits || now ? press : undefined, now: now ?? undefined, onPlay: shownRun.play ? () => void playIt() : undefined, onStop: stopIt }}
            frames={shownRun.frames} tree={shownRun.tree} images={shownRun.images} playback={playback} busy={busy}
            oops={error ? { title: wrongLine, why, away, bolt: away ? undefined : <Bolt busy={mending} line={shownRun.errorLine} onFix={() => void fixIt()} label /> } : undefined}
            empty={error && !away ? <Bolt big busy={mending} line={shownRun.errorLine} onFix={() => void fixIt()} /> : <><b className="cx-press">Press <em>Run</em></b></>}
          />
        </section>
      </div>
      </div>
      <DropAnywhere say={setToast} onDone={() => setSide('files')} />
      {keys && <Shortcuts onClose={() => setKeys(false)} />}
      {naming !== null && (
        <div className="cx-find-back" onClick={() => setNaming(null)}>
          <form className="cx-find cx-name" role="dialog" aria-label="Save program" onSubmit={save} onClick={(e) => e.stopPropagation()}>
            <input autoFocus value={naming} aria-label="Program name" placeholder="Name this program" onFocus={(e) => e.target.select()} onChange={(e) => setNaming(e.target.value)} onKeyDown={(e) => e.key === 'Escape' && setNaming(null)} />
            <div><button type="button" className="cx-text-btn" onClick={() => setNaming(null)}>Cancel</button><button className="cx-run">Save</button></div>
          </form>
        </div>
      )}
      {toast && side !== 'files' && <div className="cx-toast" role="status">{toast}</div>}
    </div>
  )
}
