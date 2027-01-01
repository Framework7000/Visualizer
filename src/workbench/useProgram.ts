// Runs the Python and Java projects: the whole program at once, with questions, windows and games.
import { useCallback, useEffect, useRef, useState } from 'react'
import { runJava } from '../java/run'
import type { Look, Press } from '../python/ui'
import { How, Ran, runReal } from '../lib/real'
import { Doc, Kind, MAIN } from './projects'

export interface Program { ran: Ran | null; busy: string | null; now: { ui?: Look; output?: string } | null; start: () => void; stop: () => void; answer: (t: string) => void; press?: (p: Press) => void; play?: () => void; clear: () => void }

// Several Java files become one text. Only Main stays public.
export function joined(kind: Kind, docs: Doc[]): { code: string; file: (line: number) => { file: string; line: number } } {
  const main = docs.find((d) => d.name === MAIN[kind]) ?? docs[0], more = kind === 'java' ? docs.filter((d) => d !== main && d.name.endsWith('.java')) : []
  if (!more.length) return { code: main?.text ?? '', file: (line) => ({ file: main?.name ?? '', line }) }
  const rows: { file: string; line: number }[] = [], out: string[] = [], uses: string[] = []
  for (const d of [main, ...more]) (d.text ?? '').split('\n').forEach((l, i) => {
    if (/^\s*package\b/.test(l)) return
    if (/^\s*import\b/.test(l)) { if (!uses.includes(l.trim())) uses.push(l.trim()); return }
    rows.push({ file: d.name, line: i + 1 })
    out.push(d === main ? l : l.replace(/^public\s+(?=(?:final |abstract )*(?:class|interface|enum|record)\b)/, ''))
  })
  return { code: [...uses, ...out].join('\n'), file: (line) => rows[line - 1 - uses.length] ?? { file: main.name, line: 1 } }
}

export function useProgram(kind: Kind, docs: Doc[], project: string): Program {
  const [ran, setRan] = useState<Ran | null>(null), [busy, setBusy] = useState<string | null>(null)
  const [now, setNow] = useState<Program['now']>(null)
  const job = useRef(0), answers = useRef<string[]>([]), presses = useRef<Press[]>([]), waiting = useRef<Press[]>([]), pressing = useRef(false), seed = useRef(1)
  const live = useRef<{ press: (p: Press) => void; stop: () => void } | null>(null)
  const latest = useRef(docs)
  latest.current = docs
  const java = kind === 'java'
  const how = (): How => ({ answers: answers.current, seed: seed.current, extra: latest.current.filter((d) => d.name !== MAIN[kind]).map((d) => ({ name: d.name, at: stamp(d), data: d.url ? blob(d.url) : new Blob([d.text ?? '']) })) })
  const halt = useCallback(() => { live.current?.stop(); live.current = null; setNow(null) }, [])

  const start = useCallback(async () => {
    halt()
    const mine = ++job.current, { code } = joined(kind, latest.current)
    answers.current = []
    presses.current = []
    seed.current = Math.floor(Math.random() * 1e9)
    if (java) {
      const r = runJava(code)
      if (!r.unsupported) { setBusy(null); setRan({ frames: r.frames, tree: r.tree, images: [], error: r.error, errorLine: r.errorLine, ask: false, output: '', wrong: [] }); return }
    }
    setBusy('Waking up Python')
    const { stopPython } = await import('../python/pyodideRunner')
    stopPython()
    const r = await runReal(code, java, { ...how(), onStatus: (s) => { if (job.current === mine) setBusy(s) } })
    if (job.current !== mine) return
    setBusy(null)
    setRan(r)
  }, [kind, java, halt]) // eslint-disable-line react-hooks/exhaustive-deps
  const stop = useCallback(() => { job.current++; halt(); setBusy(null); void import('../python/pyodideRunner').then((p) => p.stopPython()) }, [halt])
  const clear = useCallback(() => { job.current++; halt(); setBusy(null); setRan(null) }, [halt])
  useEffect(() => clear, [project, clear])

  const again = async (o: How) => { const mine = job.current, r = await runReal(joined(kind, latest.current).code, java, o); if (job.current === mine) setRan(r); return job.current === mine }
  const answer = (t: string) => { answers.current = [...answers.current, t]; void again(how()) }
  const press = async (p: Press) => {
    if (live.current) { live.current.press(p); return }
    waiting.current.push(p)
    if (pressing.current) return
    pressing.current = true
    while (waiting.current.length) { presses.current = [...presses.current, ...waiting.current.splice(0)]; if (!await again({ ...how(), presses: presses.current })) break }
    waiting.current = []
    pressing.current = false
  }
  const play = async () => {
    const { playPython } = await import('../python/pyodideRunner')
    setNow({ ui: ran?.frames[ran.frames.length - 1]?.ui, output: '' })
    const me = playPython(joined(kind, latest.current).code, how(), (x) => setNow((was) => ({ ...was, ...x })), (bad) => {
      if (live.current !== me) return
      live.current = null
      setNow(null)
      if (bad) setRan((was) => was && { ...was, error: bad.text, errorLine: bad.line })
    })
    live.current = me
  }
  return { ran, busy, now, start: () => void start(), stop, answer, press: ran?.waits || now ? (p) => void press(p) : undefined, play: ran?.play ? () => void play() : undefined, clear }
}
const blob = (url: string) => { const b = atob(url.slice(url.indexOf(',') + 1)), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return new Blob([a]) }
const stamps = new WeakMap<Doc, number>()
let n = 0
const stamp = (d: Doc) => { if (!stamps.has(d)) stamps.set(d, -++n); return stamps.get(d)! }
