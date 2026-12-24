import { AnimatePresence, motion } from 'framer-motion'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { OutputMark } from '../components/RunIcons'
import Bolt from '../components/Bolt'
import Blocks from '../components/Blocks'
import Divider from '../components/Divider'
import { Challenge, CHALLENGES, findChallenge, XP } from '../challenges/data'
import { grade, GradeResult } from '../challenges/grade'
import { run } from '../lang/interpreter'
import { RunResult } from '../lang/types'
import { soundSynth } from '../lib/audio'
import { fireConfetti } from '../lib/confetti'
import { fixCode } from '../lib/fix'
import { addMinutes, markSolved, useProgress } from '../lib/progress'
import Editor, { EditorHandle } from '../viz/Editor'
import { usePlayback } from '../viz/usePlayback'
import { useAuth } from '../lib/auth'
import VizPanel from '../viz/VizPanel'
import { Stars } from './ExercisesPage'

export default function ChallengePage() {
  const { id } = useParams()
  const c = findChallenge(id)
  return c ? <Quest key={c.id} c={c} /> : <Navigate to="/exercises" replace />
}

const draftKey = (id: string) => `gradenext:draft:${id}`
const readDraft = (id: string) => { try { return localStorage.getItem(draftKey(id)) } catch { return null } }

function Quest({ c }: { c: Challenge }) {
  const { progress } = useProgress()
  const at = CHALLENGES.indexOf(c)
  const next = CHALLENGES[at + 1]
  const [code, setCode] = useState(() => readDraft(c.id) ?? c.starter)
  const [result, setResult] = useState<{ code: string } & RunResult>(() => ({ code, ...run(code) }))
  const [graded, setGraded] = useState<(GradeResult & { xp: number; stars: number }) | null>(null)
  const [hints, setHints] = useState(0)
  const [sheet, setSheet] = useState<'none' | 'hints' | 'result'>('none')
  const [pane, setPane] = useState<'code' | 'watch'>('code')
  const sawSolution = useRef(false)
  const editor = useRef<EditorHandle>(null)
  const playback = usePlayback(result.frames, false)
  const { play, reset } = playback

  useEffect(() => { try { localStorage.setItem(draftKey(c.id), code) } catch { /* private mode */ } }, [c.id, code])
  useEffect(() => {
    if (code === result.code) return
    const t = window.setTimeout(() => { setResult({ code, ...run(code) }); reset() }, 700)
    return () => window.clearTimeout(t)
  }, [code, result.code, reset])

  const { allowed } = useAuth()
  const good = useRef<string[]>([])
  const [mended, setMended] = useState<{ line: number; key: number } | null>(null)
  useEffect(() => { if (!result.error) good.current = [result.code] }, [result])
  function fixIt() {
    const done = fixCode(code, (x) => { const r = run(x, { record: false, maxSteps: 20000 }); return { error: r.error, line: r.errorLine, unsupported: r.unsupported } }, [...good.current, c.starter])
    if (!done) return
    setCode(done.code)
    setResult({ code: done.code, ...run(done.code) })
    reset()
    setMended({ line: done.line, key: Date.now() })
  }
  const [plain, setPlain] = useState(false) // only the output, no animation
  useEffect(() => { if (playback.playing) setPlain(false) }, [playback.playing])
  const start = useCallback((only: boolean) => {
    if (!allowed()) return
    setPlain(only)
    setResult({ code, ...run(code) })
    setSheet('none')
    setPane('watch')
    addMinutes(0.1)
    if (only) reset()
    else play()
  }, [code, play, reset, allowed])
  const runNow = useCallback(() => start(false), [start])

  function check() {
    if (!allowed()) return
    const g = grade(c, code)
    const stars = sawSolution.current ? 1 : hints > 0 ? 2 : 3
    let xp = 0
    if (g.passed) {
      if (markSolved(c.id, stars).first) xp = XP[c.level]
      soundSynth.playDone()
      fireConfetti()
    }
    setGraded({ ...g, xp, stars })
    setSheet('result')
    setPane('code')
  }

  const done = progress.solved[c.id]
  const fresh = result.code === code
  const line = fresh && playback.index > 0 ? result.frames[playback.index]?.line ?? 0 : 0
  const error = fresh ? result.error : null
  const wrongLine = result.errorLine ? `Line ${result.errorLine} is wrong` : 'Something is wrong'

  return (
    <div className="cx-studio">
      <div className="cx-tools">
        <Link to="/exercises" className="cx-text-btn">← Challenges</Link>
        <div className="cx-quest-title"><small>{c.track} · Grades {c.grades}</small><b>{c.title}</b></div>
        {done && <Stars n={done.stars} />}
        <div className="cx-tools-right">
          {at > 0 && <Link className="cx-text-btn" to={`/exercises/${CHALLENGES[at - 1].id}`}>Previous</Link>}
          {next && <Link className="cx-text-btn" to={`/exercises/${next.id}`}>Next</Link>}
        </div>
        <div className="cx-seg cx-pane-switch" role="group" aria-label="View">
          <button className={pane === 'code' ? 'on' : ''} onClick={() => setPane('code')}>Code</button>
          <button className={pane === 'watch' ? 'on' : ''} onClick={() => setPane('watch')}>Watch</button>
        </div>
      </div>

      <div className="cx-window"><div className={`cx-body show-${pane}`}>
        <section className="cx-left">
          <div className="cx-goal"><p>{c.goal}</p>{c.example && <small>{c.example}</small>}</div>
          <div className="cx-edit-wrap">
            <Editor ref={editor} code={code} onChange={setCode} onRun={runNow} activeLine={line} errorLine={error ? result.errorLine : null} mended={mended} />
            <AnimatePresence>
              {sheet !== 'none' && (
                <motion.div className="cx-sheet" key={sheet} initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'spring', duration: 0.4, bounce: 0.1 }}>
                  <button className="cx-sheet-x" onClick={() => setSheet('none')} aria-label="Close">✕</button>
                  {sheet === 'hints' ? (
                    <>
                      <h3>Hints</h3>
                      <ol>{c.hints.slice(0, hints).map((h) => <li key={h}>{h}</li>)}</ol>
                      {hints < c.hints.length
                        ? <button className="cx-text-btn" onClick={() => setHints(hints + 1)}>Show another hint</button>
                        : <button className="cx-text-btn" onClick={() => { sawSolution.current = true; setCode(c.solution); setSheet('none') }}>Show me the solution</button>}
                    </>
                  ) : graded && (
                    <>
                      <h3 className={graded.passed ? 'good' : ''}>{graded.passed ? 'Solved!' : 'Keep going'}</h3>
                      <p>{graded.message}{graded.xp > 0 && <b> +{graded.xp} XP</b>}</p>
                      {graded.passed && <div className="cx-win"><Stars n={graded.stars} />{next && <Link className="cx-run" to={`/exercises/${next.id}`}>Next: {next.title}</Link>}</div>}
                      <ul className="cx-tests">{graded.tests.map((t) => (
                        <li key={t.label} className={t.ok ? 'ok' : 'no'}>
                          <b>{t.label}</b>
                          {!t.ok && <div><span>Wanted</span><code>{t.expected}</code><span>Got</span><code>{t.got}</code></div>}
                        </li>
                      ))}</ul>
                    </>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
          {error && sheet === 'none' && <div className="cx-error" role="alert"><p><b>{wrongLine}</b><span>{result.unsupported ? `${error} Challenges use the basics only, so try another way.` : error}</span></p><Bolt line={result.errorLine} onFix={fixIt} label /></div>}
          <Blocks onPick={(s) => editor.current?.insertBlock(s)} onDrag={(x, y) => editor.current?.dragOver(x, y)} onDrop={(x, y, s) => editor.current?.dropBlock(x, y, s)} />
          <div className="cx-actions">
            <button className="cx-run ghost" aria-label="Run" onClick={runNow}><svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 4l15 8-15 8z" /></svg>Run</button>
            <button className={`cx-run ghost ${plain ? 'on' : ''}`} onClick={() => start(true)} aria-pressed={plain} aria-label="Output" title="See the output without the animation"><OutputMark />Output</button>
            <button className="cx-run" onClick={check}>Check answer</button>
            <button className="cx-text-btn" onClick={() => { setHints(Math.max(1, hints)); setSheet(sheet === 'hints' ? 'none' : 'hints') }}>Hint</button>
            <button className="cx-text-btn" onClick={() => { setCode(c.starter); setSheet('none') }}>Start over</button>
          </div>
        </section>
        <Divider />
        <section className="cx-right">
          <VizPanel plain={plain} frames={result.frames} tree={result.tree} playback={playback} oops={error ? { title: wrongLine, why: error, bolt: <Bolt line={result.errorLine} onFix={fixIt} label /> } : undefined} empty={<Bolt big line={result.errorLine} onFix={fixIt} />} />
        </section>
      </div></div>
    </div>
  )
}
