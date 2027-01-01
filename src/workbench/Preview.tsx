// The website itself, next to its code. It changes while you type.
import { useEffect, useMemo, useRef, useState } from 'react'
import Icon from '../components/icons'
import { build, Built, styleFor } from './build'
import type { Mark } from './Pad'
import type { Doc } from './projects'
import { simply } from './say'

interface Line { id: number; how: string; text: string; file?: string; line?: number; times: number }
interface Props {
  project: string; docs: Doc[]; page: string; live: boolean; turn: number; pick: boolean
  onPage: (name: string) => void; onPicked: (line: number) => void; onMarks: (m: Mark[]) => void; onLine: (file: string, line: number) => void
}
const SIZES = { full: 0, tablet: 768, phone: 390 }
type Size = keyof typeof SIZES

const stores: Record<string, Record<string, string>> = {} // what each site put into localStorage
const storeOf = (id: string) => (stores[id] ??= (() => { try { return JSON.parse(localStorage.getItem(`gradenext:site:${id}`) ?? '{}') } catch { return {} } })())

export default function Preview({ project, docs, page, live, turn, pick, onPage, onPicked, onMarks, onLine }: Props) {
  const [frames, setFrames] = useState<{ key: number; built: Built }[]>([])
  const [lines, setLines] = useState<Line[]>([])
  const [size, setSize] = useState<Size>('full')
  const [big, setBig] = useState(false)
  const [room, setRoom] = useState({ w: 800, h: 500 })
  const key = useRef(0), shown = useRef<Doc[] | null>(null), box = useRef<HTMLDivElement>(null), tail = useRef<HTMLDivElement>(null), windows = useRef(new Map<number, HTMLIFrameElement>())
  const now = useRef({ onPage, onPicked, onMarks, docs, frames })
  now.current = { onPage, onPicked, onMarks, docs, frames }
  const marks = useRef<Mark[]>([])

  const make = () => {
    const n = ++key.current, list = now.current.docs
    shown.current = list
    marks.current = []
    onMarks([])
    setLines([])
    setFrames((f) => [...f.slice(-1), { key: n, built: build(list, page, `${n}`, storeOf(project), pick) }])
  }
  // Run, another page, another project: at once. Typing: after a short pause. Only colours and sizes: without loading again.
  const before = useRef('')
  useEffect(() => {
    const why = `${project}|${page}|${turn}|${pick}`
    if (before.current !== why) { before.current = why; make(); return }
    if (!live || shown.current === docs) return
    const t = window.setTimeout(() => {
      const old = shown.current ?? [], diff = docs.filter((d) => old.find((o) => o.name === d.name) !== d)
      if (old.length === docs.length && diff.length && diff.every((d) => d.name.endsWith('.css') && old.some((o) => o.name === d.name))) {
        shown.current = docs
        for (const [k, w] of windows.current) for (const d of diff) w.contentWindow?.postMessage({ bench: `${k}`, css: d.name, text: styleFor(d, docs) }, '*')
      } else make()
    }, 450)
    return () => window.clearTimeout(t)
  }, [project, page, turn, pick, live, docs]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const hear = (e: MessageEvent) => {
      const m = e.data as { bench?: string; k?: string; how?: string; text?: string; line?: number; page?: string; store?: Record<string, string> }
      if (!m?.bench || !windows.current.get(Number(m.bench)) || windows.current.get(Number(m.bench))!.contentWindow !== e.source) return
      const last = Number(m.bench) === key.current, built = now.current.frames.find((f) => `${f.key}` === m.bench)?.built
      if (m.k === 'ready') setFrames((f) => f.filter((x) => x.key >= Number(m.bench)))
      if (!last) return
      if (m.k === 'go') now.current.onPage(m.page!)
      else if (m.k === 'picked') now.current.onPicked(m.line!)
      else if (m.k === 'clear') setLines([])
      else if (m.k === 'store') { stores[project] = m.store!; try { localStorage.setItem(`gradenext:site:${project}`, JSON.stringify(m.store)) } catch { /* full */ } }
      else if (m.k === 'log') {
        const at = m.line ? built?.where(m.line) ?? null : null, text = m.how === 'error' ? simply(m.text!) : m.text!
        if (at && m.how === 'error') { marks.current = [...marks.current, { ...at, text: 'This line is wrong' }].slice(-4); now.current.onMarks(marks.current) }
        setLines((l) => {
          const p = l[l.length - 1]
          if (p && p.text === text && p.how === m.how && p.line === at?.line) return [...l.slice(0, -1), { ...p, times: p.times + 1 }]
          return [...l.slice(-199), { id: (p?.id ?? 0) + 1, how: m.how!, text, file: at?.file, line: at?.line, times: 1 }]
        })
      }
    }
    window.addEventListener('message', hear)
    return () => window.removeEventListener('message', hear)
  }, [project])
  // A page that never finishes loading (a slow picture) still gets its turn.
  useEffect(() => { if (frames.length < 2) return; const t = window.setTimeout(() => setFrames((f) => f.slice(-1)), 1500); return () => window.clearTimeout(t) }, [frames])
  useEffect(() => { const ro = new ResizeObserver(([e]) => setRoom({ w: e.contentRect.width, h: e.contentRect.height })); ro.observe(box.current!); return () => ro.disconnect() }, [])
  useEffect(() => { if (!big) return; const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setBig(false) }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k) }, [big])
  useEffect(() => { tail.current?.scrollTo(0, 1e6) }, [lines])

  const w = SIZES[size] || room.w, scale = Math.min(1, room.w / w), h = Math.min(room.h / scale, size === 'phone' ? 780 : 1e4)
  const pages = useMemo(() => docs.filter((d) => d.name.endsWith('.html')).map((d) => d.name), [docs])
  return (
    <div className={`bx-view ${big ? 'big' : ''}`}>
      <div className="bx-bar">
        {pages.length > 1 ? pages.map((p) => <button key={p} className={p === page ? 'on' : ''} onClick={() => onPage(p)}>{p}</button>) : <span>{page}</span>}
        <div>
          {(['phone', 'tablet', 'full'] as Size[]).map((s) => <button key={s} className={`icon ${s === size ? 'on' : ''}`} aria-pressed={s === size} aria-label={{ phone: 'Phone size', tablet: 'Tablet size', full: 'Full size' }[s]} title={{ phone: 'Phone size', tablet: 'Tablet size', full: 'Full size' }[s]} onClick={() => setSize(s)}><Icon name={s === 'full' ? 'screen' : s} size={19} /></button>)}
          <button className="icon" aria-label="Load again" title="Load again" onClick={make}><Icon name="loop" size={19} /></button>
          <button className="icon" aria-label={big ? 'Smaller' : 'Whole screen'} title={big ? 'Smaller' : 'Whole screen'} onClick={() => setBig(!big)}><Icon name={big ? 'close' : 'grow'} size={18} /></button>
        </div>
      </div>
      <div className="bx-stage" ref={box}>
        <div className={`bx-sheet ${size}`} style={{ width: w, height: h, transform: `translateX(-50%) scale(${scale})` }}>
          {frames.map((f, i) => <iframe key={f.key} ref={(el) => { if (el) windows.current.set(f.key, el); else windows.current.delete(f.key) }} className={i ? 'next' : ''} title="Your website" srcDoc={f.built.html} sandbox="allow-scripts allow-modals allow-popups allow-popups-to-escape-sandbox allow-forms allow-pointer-lock allow-downloads" allow="autoplay; fullscreen; gamepad" />)}
        </div>
      </div>
      <div className="bx-console">
        <h4><span>Console</span>{lines.length > 0 && <button onClick={() => setLines([])}>Clear</button>}</h4>
        {lines.length > 0 && <div ref={tail} role="log">{lines.map((l) => <p key={l.id} className={l.how}><em>&gt;</em><span>{l.text}</span>{l.times > 1 && <i>{l.times}</i>}{l.file && <button onClick={() => onLine(l.file!, l.line!)}>{l.file}:{l.line}</button>}</p>)}</div>}
      </div>
    </div>
  )
}
