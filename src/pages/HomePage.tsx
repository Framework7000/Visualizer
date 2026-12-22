import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import Icon from '../components/icons'
import { run } from '../lang/interpreter'
import { trackIds } from '../viz/barIds'
import { Bars } from '../viz/pieces'

const DEMO = `nums = [5, 2, 8, 1, 9, 3, 7]
for i in range(6):
    for j in range(6 - i):
        if nums[j] > nums[j + 1]:
            nums[j], nums[j + 1] = nums[j + 1], nums[j]
print("Sorted")`

// The real engine sorting real numbers, over and over.
function LiveDemo() {
  const frames = useMemo(() => {
    const all = run(DEMO).frames
    return all.filter((f) => f.check || f.kind === 'done' || f.accesses.some((a) => a.kind === 'write') || f.line === 1).slice(1)
  }, [])
  const ids = useMemo(() => trackIds(frames), [frames])
  const [i, setI] = useState(0)
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return setI(frames.length - 1)
    const t = window.setTimeout(() => setI((i + 1) % frames.length), i === frames.length - 1 ? 2800 : 640)
    return () => window.clearTimeout(t)
  }, [i, frames.length])
  const f = frames[i]
  return (
    <div className="cx-demo" style={{ '--move': '.5s' } as React.CSSProperties} aria-label="A sorting program playing step by step">
      <Bars name="nums" values={f.vars.nums as number[]} ids={ids[i].nums} before={ids[i - 1]?.nums} accesses={f.accesses} pointers={[]} hot={false} check={f.check} finale={f.kind === 'done'} />
    </div>
  )
}

export default function HomePage() {
  return (
    <div className="cx-home">
      <h1>
        <span>Visualize <em>Code &amp; Logic<svg viewBox="0 0 320 16" preserveAspectRatio="none" fill="none" aria-hidden="true"><path pathLength={1} d="M4 10C80 4 240 14 316 8" stroke="url(#cx-under)" strokeWidth="5" strokeLinecap="round" /><defs><linearGradient id="cx-under"><stop stopColor="#8E5BFF" /><stop offset="1" stopColor="#38BDF8" /></linearGradient></defs></svg></em></span>
        <span>Step by Step</span>
      </h1>
      <div className="cx-go">
        <Link className="cx-run big" to="/visualiser"><Icon name="learn" size={18} />Start Learning</Link>
        <Link className="cx-quiet big" to="/exercises"><Icon name="quests" size={20} />Challenges</Link>
      </div>
      <LiveDemo />
    </div>
  )
}
