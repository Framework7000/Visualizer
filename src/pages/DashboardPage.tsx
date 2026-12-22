import { Link } from 'react-router-dom'
import { CHALLENGES, findChallenge, TRACKS } from '../challenges/data'
import { useAuth } from '../lib/auth'
import { dayKey, useProgress } from '../lib/progress'
import { Ring, Stars } from './ExercisesPage'

export default function DashboardPage() {
  const { user } = useAuth()
  const { progress, stats } = useProgress()
  const next = CHALLENGES.find((c) => !progress.solved[c.id])
  const week = Array.from({ length: 7 }, (_, i) => {
    const d = new Date()
    d.setDate(d.getDate() - 6 + i)
    return { key: dayKey(d), label: d.toLocaleDateString('en-US', { weekday: 'short' }), mins: Math.round(progress.days[dayKey(d)] ?? 0) }
  })
  const top = Math.max(10, ...week.map((d) => d.mins))
  const total = week.reduce((s, d) => s + d.mins, 0)
  const recent = Object.entries(progress.solved).sort((a, b) => b[1].at - a[1].at).slice(0, 5)
  const hour = new Date().getHours()
  return (
    <div className="cx-page">
      <header className="cx-head">
        <div>
          <h1>Good {hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening'}{user ? `, ${user.displayName.split(' ')[0]}` : ''}</h1>
          <p>{stats.solved === 0 ? 'Solve your first challenge to start earning XP.' : `${CHALLENGES.length - stats.solved} challenges left to solve.`}</p>
        </div>
        {next && <Link className="cx-run" to={`/exercises/${next.id}`}>{stats.solved ? 'Continue' : 'Start'}: {next.title}</Link>}
      </header>

      <div className="cx-stats">
        <div className="cx-stat"><Ring part={stats.intoLevel / 100} size={58} /><div><b>Level {stats.level}</b><span>{100 - stats.intoLevel} XP to level {stats.level + 1}</span></div></div>
        <div className="cx-stat"><b className="big">{stats.xp}</b><span>XP earned</span></div>
        <div className="cx-stat"><b className="big">{stats.streak}</b><span>day streak</span></div>
        <div className="cx-stat"><b className="big">{stats.solved}<small>/{CHALLENGES.length}</small></b><span>challenges solved</span></div>
      </div>

      <div className="cx-two">
        <section className="cx-box">
          <h2>This week</h2>
          <p>{total ? `${total} minutes of coding` : 'Your coding minutes will show up here.'}</p>
          <div className="cx-week">
            {week.map((d, i) => <div key={d.key} className={i === 6 ? 'today' : ''}><small>{d.mins || ''}</small><i style={{ height: `${Math.max(d.mins ? 8 : 3, (d.mins / top) * 100)}%` }} /><span>{d.label}</span></div>)}
          </div>
        </section>
        <section className="cx-box">
          <h2>Topics</h2>
          <div className="cx-topics">
            {TRACKS.map((t) => {
              const list = CHALLENGES.filter((c) => c.track === t.name)
              const n = list.filter((c) => progress.solved[c.id]).length
              return <div key={t.name} style={{ '--c': t.color } as React.CSSProperties}><span>{t.name}</span><i><em style={{ width: `${(n / list.length) * 100}%` }} /></i><small>{n}/{list.length}</small></div>
            })}
          </div>
        </section>
      </div>

      {recent.length > 0 && (
        <section className="cx-box">
          <h2>Solved lately</h2>
          <div className="cx-recent">{recent.map(([id, s]) => <Link key={id} to={`/exercises/${id}`}><b>{findChallenge(id)?.title}</b><small>{new Date(s.at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</small><Stars n={s.stars} /></Link>)}</div>
        </section>
      )}
      {!user && <p className="cx-foot-note">Your progress is saved on this device. Sign in to keep it on every device.</p>}
    </div>
  )
}
