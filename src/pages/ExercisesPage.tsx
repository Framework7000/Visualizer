import { Link } from 'react-router-dom'
import { CHALLENGES, TRACKS } from '../challenges/data'
import Icon from '../components/icons'
import { useProgress } from '../lib/progress'

export default function ExercisesPage() {
  const { progress } = useProgress()
  const next = CHALLENGES.find((c) => !progress.solved[c.id])
  return (
    <div className="cx-page">
      <h1 className="cx-title">Challenges</h1>
      <div className="cx-paths">
        {TRACKS.map((t, row) => {
          const list = CHALLENGES.filter((c) => c.track === t.name)
          const done = list.filter((c) => progress.solved[c.id]).length
          return (
            <section key={t.name} className="cx-path" style={{ '--c': t.color, '--d': `${row * 70}ms` } as React.CSSProperties}>
              <header><span className="cx-tile"><Icon name={t.icon} size={24} /></span><h2>{t.name}</h2><b>{Math.round((done / list.length) * 100)}%</b></header>
              <div className="cx-trail" style={{ '--part': Math.max(0, done - 1) / (list.length - 1) } as React.CSSProperties}>
                {list.map((c) => {
                  const s = progress.solved[c.id]
                  return (
                    <Link key={c.id} to={`/exercises/${c.id}`} className={`${s ? 'done' : ''} ${next?.id === c.id ? 'next' : ''}`} title={`${c.level}, grades ${c.grades}`}>
                      <i>{s ? <Icon name="check" size={30} /> : null}</i>
                      <b>{c.title}</b>
                      {s ? <Stars n={s.stars} /> : <small className={c.level.toLowerCase()}>{c.level}</small>}
                    </Link>
                  )
                })}
              </div>
            </section>
          )
        })}
      </div>
    </div>
  )
}

export function Stars({ n }: { n: number }) {
  return <span className="cx-stars" role="img" aria-label={`${n} of 3 stars`}>{[1, 2, 3].map((i) => <i key={i} className={i <= n ? 'on' : ''}>★</i>)}</span>
}

export function Ring({ part, size = 44, children }: { part: number; size?: number; children?: React.ReactNode }) {
  return (
    <span className="cx-ring" style={{ width: size, height: size }}>
      <svg viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="19" /><circle cx="22" cy="22" r="19" className="fill" pathLength={1} style={{ '--off': 1 - Math.min(1, part) } as React.CSSProperties} /></svg>
      {children}
    </span>
  )
}
