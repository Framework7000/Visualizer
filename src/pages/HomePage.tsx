import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { CHALLENGES, TRACKS } from '../challenges/data'
import { run } from '../lang/interpreter'
import { highlightCode } from '../lib/highlight'
import { useProgress } from '../lib/progress'
import { trackIds } from '../viz/barIds'
import { Bars } from '../viz/pieces'

const DEMO = `nums = [5, 2, 8, 1, 9, 3]
for i in range(5):
    for j in range(5 - i):
        if nums[j] > nums[j + 1]:
            nums[j], nums[j + 1] = nums[j + 1], nums[j]
print("Sorted:", nums)`

// The real engine, playing a real program in a loop.
function LiveDemo() {
  const frames = useMemo(() => run(DEMO).frames.slice(1), [])
  const ids = useMemo(() => trackIds(frames), [frames])
  const [i, setI] = useState(0)
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return setI(frames.length - 1)
    const t = window.setTimeout(() => setI((i + 1) % frames.length), i === frames.length - 1 ? 2600 : 620)
    return () => window.clearTimeout(t)
  }, [i, frames.length])
  const f = frames[i]
  const nums = f.vars.nums as number[]
  const j = f.vars.j as number | undefined
  return (
    <div className="cx-demo" aria-label="A sorting program playing step by step">
      <div className="cx-demo-code" aria-hidden="true">
        <div className="cx-now" style={{ transform: `translateY(${(Math.max(f.line, 1) - 1) * 24}px)`, opacity: f.line ? 1 : 0 }} />
        <pre dangerouslySetInnerHTML={{ __html: highlightCode(DEMO) }} />
      </div>
      <div className="cx-demo-stage" style={{ '--move': '.45s' } as React.CSSProperties}>
        <Bars name="nums" values={nums} ids={ids[i].nums} accesses={f.accesses} pointers={j === undefined || !f.line ? [] : [{ name: 'j', index: j, color: 1 }]} hot={false} />
        <p className={f.check ? (f.check.ok ? 'yes' : 'no') : ''}>{f.check ? <><code>{f.check.text}</code>{f.check.ok ? 'True, so swap them' : 'False, leave them'}</> : f.kind === 'done' ? f.output[0] : f.note}</p>
      </div>
    </div>
  )
}

const PLACES = [
  { to: '/visualiser', title: 'Studio', text: 'Type any Python and watch every step: variables, loops, functions, charts and drawings.', color: '#8B72FF', d: 'M6 4l14 8-14 8z' },
  { to: '/exercises', title: 'Challenges', text: `${CHALLENGES.length} challenges in ${TRACKS.length} topics, checked for you the moment you finish.`, color: '#34D399', d: 'M5 13l5 5L20 6' },
  { to: '/workbench', title: 'Web Lab', text: 'Build real web pages with HTML, CSS and JavaScript, with a live preview.', color: '#38BDF8', d: 'M8 7l-5 5 5 5M16 7l5 5-5 5M14 4l-4 16' },
  { to: '/whiteboard', title: 'Whiteboard', text: 'Plan your idea with drawings, notes and flowcharts before you code it.', color: '#FF6AC6', d: 'M4 20l4-1L20 7l-3-3L5 16z' },
]

export default function HomePage() {
  const { progress, stats } = useProgress()
  const next = CHALLENGES.find((c) => !progress.solved[c.id])
  return (
    <div className="cx-home">
      <section className="cx-hero">
        <div className="cx-hero-text">
          <h1>See your code <span>come to life</span></h1>
          <p>Write real Python and watch it run, one line at a time. Made for grades 2 to 8.</p>
          <div>
            <Link className="cx-run big" to="/visualiser">Open the studio</Link>
            {next && <Link className="cx-text-btn big" to={`/exercises/${next.id}`}>{stats.solved ? `Continue: ${next.title}` : 'Try the first challenge'}</Link>}
          </div>
        </div>
        <LiveDemo />
      </section>
      <section className="cx-places">
        {PLACES.map((p) => (
          <Link key={p.to} to={p.to} style={{ '--c': p.color } as React.CSSProperties}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={p.d} /></svg>
            <h2>{p.title}</h2><p>{p.text}</p>
          </Link>
        ))}
      </section>
    </div>
  )
}
