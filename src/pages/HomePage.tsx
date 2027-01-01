import { lazy, Suspense } from 'react'
import { Link } from 'react-router-dom'
import Icon from '../components/icons'

const HomeShow = lazy(() => import('./HomeShow'))

export default function HomePage() {
  return (
    <div className="cx-home">
      <h1>
        <span>Visualize <em>Code &amp; Logic<svg viewBox="0 0 320 16" preserveAspectRatio="none" fill="none" aria-hidden="true"><path pathLength={1} d="M4 10C80 4 240 14 316 8" stroke="url(#cx-under)" strokeWidth="5" strokeLinecap="round" /><defs><linearGradient id="cx-under"><stop stopColor="#8E5BFF" /><stop offset="1" stopColor="#38BDF8" /></linearGradient></defs></svg></em></span>
        <span>Step by Step</span>
      </h1>
      <p className="cx-sub">The modern way to master programming with <b>step-through execution</b> and <b>interactive workspaces</b>.</p>
      <div className="cx-go">
        <Link className="cx-run big" to="/lessons"><Icon name="learn" size={18} />Start Learning</Link>
        <Link className="cx-quiet big" to="/exercises"><Icon name="quests" size={20} />Challenges</Link>
      </div>
      <Suspense fallback={<div className="cx-reel" />}><HomeShow /></Suspense>
    </div>
  )
}
