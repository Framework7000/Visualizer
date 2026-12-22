import { useState } from 'react'
import { Link } from 'react-router-dom'
import { CHALLENGES, TRACKS, XP } from '../challenges/data'
import { useProgress } from '../lib/progress'

export default function ExercisesPage() {
  const { progress, stats } = useProgress()
  const [track, setTrack] = useState<string>('All')
  const next = CHALLENGES.find((c) => !progress.solved[c.id])
  const tracks = TRACKS.filter((t) => track === 'All' || t.name === track)
  return (
    <div className="cx-page">
      <header className="cx-head">
        <div><h1>Challenges</h1><p>Write the code, watch it run, then check your answer.</p></div>
        <div className="cx-total">
          <Ring part={stats.solved / CHALLENGES.length} />
          <span><b>{stats.solved} of {CHALLENGES.length}</b> solved</span>
          {next && <Link className="cx-run" to={`/exercises/${next.id}`}>{stats.solved ? 'Continue' : 'Start'}: {next.title}</Link>}
        </div>
      </header>
      <div className="cx-filter" role="group" aria-label="Topic">
        {['All', ...TRACKS.map((t) => t.name)].map((t) => <button key={t} className={track === t ? 'on' : ''} aria-pressed={track === t} onClick={() => setTrack(t)}>{t}</button>)}
      </div>
      {tracks.map((t) => {
        const list = CHALLENGES.filter((c) => c.track === t.name)
        return (
          <section key={t.name} className="cx-track" style={{ '--c': t.color } as React.CSSProperties}>
            <div className="cx-track-head"><h2>{t.name}</h2><span>{t.blurb}</span><small>{list.filter((c) => progress.solved[c.id]).length}/{list.length}</small></div>
            <div className="cx-track-row">
              {list.map((c, i) => {
                const done = progress.solved[c.id]
                return (
                  <Link key={c.id} to={`/exercises/${c.id}`} className={`cx-quest ${done ? 'done' : ''} ${next?.id === c.id ? 'next' : ''}`}>
                    <span className="cx-quest-num">{done ? '✓' : i + 1}</span>
                    <b>{c.title}</b>
                    <small>{c.level} · Grades {c.grades}</small>
                    <em>{done ? <Stars n={done.stars} /> : `${XP[c.level]} XP`}</em>
                  </Link>
                )
              })}
            </div>
          </section>
        )
      })}
    </div>
  )
}

export function Stars({ n }: { n: number }) {
  return <span className="cx-stars" role="img" aria-label={`${n} of 3 stars`}>{[1, 2, 3].map((i) => <i key={i} className={i <= n ? 'on' : ''}>★</i>)}</span>
}

export function Ring({ part, size = 44 }: { part: number; size?: number }) {
  return (
    <svg className="cx-ring" width={size} height={size} viewBox="0 0 44 44" aria-hidden="true">
      <circle cx="22" cy="22" r="18" /><circle cx="22" cy="22" r="18" className="fill" pathLength={1} style={{ strokeDashoffset: 1 - Math.min(1, part) }} />
    </svg>
  )
}
