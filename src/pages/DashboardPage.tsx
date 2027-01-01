import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { CHALLENGES, findChallenge, TRACKS } from '../challenges/data'
import Count from '../components/Count'
import Icon, { IconName } from '../components/icons'
import { SignIn } from '../components/AuthModal'
import { useAuth } from '../lib/auth'
import { COURSES_URL, LIVE_SITE, loadLeaders, PREVIEW } from '../lib/gradenext'
import { dayKey, useProgress } from '../lib/progress'
import { Ring, Stars } from './ExercisesPage'

// The learner's own page: it opens with their GradeNext account.
export default function DashboardPage() {
  const { user } = useAuth()
  if (!user && !PREVIEW) return <div className="cx-page narrow"><h1 className="cx-title">Dashboard</h1><div className="cx-gate"><SignIn /></div></div>
  return <Dashboard />
}

function Dashboard() {
  const { user, synced, refresh, logout } = useAuth()
  const [rank, setRank] = useState(0)
  useEffect(() => {
    if (!user) return
    let gone = false
    void refresh()
    loadLeaders().then((r) => {
      const place = [...(r.leaders ?? [])].sort((a, b) => b.xp - a.xp).findIndex((e) => String(e.id) === user.uid)
      if (!gone) setRank(place + 1)
    }).catch(() => { /* leaders are not on the server yet */ })
    return () => { gone = true }
  }, [user, refresh])
  const { progress, stats } = useProgress()
  const next = CHALLENGES.filter((c) => !progress.solved[c.id]).slice(0, 4)
  const week = Array.from({ length: 7 }, (_, i) => {
    const d = new Date()
    d.setDate(d.getDate() - 6 + i)
    return { key: dayKey(d), label: d.toLocaleDateString('en-US', { weekday: 'short' }), mins: Math.round(progress.days[dayKey(d)] ?? 0) }
  })
  const recent = Object.entries(progress.solved).sort((a, b) => b[1].at - a[1].at).slice(0, 4)
  const hour = new Date().getHours()
  const facts: { icon: IconName; n: number; of?: string; label: string; c: string }[] = [
    { icon: 'bolt', n: stats.xp, label: 'XP', c: '#A78BFA' },
    { icon: 'flame', n: stats.streak, label: stats.streak === 1 ? 'day' : 'days in a row', c: '#FBBF24' },
    { icon: 'check', n: stats.solved, of: `/${CHALLENGES.length}`, label: 'solved', c: '#34D399' },
    { icon: 'clock', n: week.reduce((s, d) => s + d.mins, 0), label: 'min this week', c: '#38BDF8' },
  ]
  return (
    <div className="cx-page cx-dash">
      <h1 className="cx-title">Good {hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening'}{user && <>, <em>{user.displayName.split(' ')[0]}</em></>}</h1>
      <div className="cx-who">
        {user ? (
          <>
            <span><Icon name="check" size={18} />{synced ? 'Saved in your GradeNext account' : 'Signed in with GradeNext, saved on this device'}</span>
            {user.grade && <span>Grade {user.grade.replace(/^grade\s*/i, '')}</span>}
            {rank > 0 && <Link to="/leaderboard"><Icon name="leaders" size={18} />Number {rank} on Leaders</Link>}
            {!user.hasAccess && <a href={COURSES_URL} target="_blank" rel="noopener noreferrer">Get a course to run code</a>}
            <button className="cx-text-btn" onClick={logout}>Sign out</button>
          </>
        ) : <a href={LIVE_SITE} target="_blank" rel="noopener noreferrer">Preview. Sign in with GradeNext on the CodeNext site</a>}
      </div>
      <div className="cx-facts">
        <div className="cx-level"><Ring part={stats.intoLevel / 100} size={112}><b>{stats.level}</b><small>level</small></Ring></div>
        {facts.map((f) => (
          <div key={f.label} className="cx-fact" style={{ '--c': f.c } as React.CSSProperties}>
            <Icon name={f.icon} size={30} /><div><b><Count to={f.n} />{f.of && <i>{f.of}</i>}</b><span>{f.label}</span></div>
          </div>
        ))}
      </div>

      <div className="cx-cols">
        <section>
          <h2>Activity</h2>
          <Curve days={week} />
        </section>
        <section>
          <h2>Topics</h2>
          <div className="cx-topics">
            {TRACKS.map((t) => {
              const list = CHALLENGES.filter((c) => c.track === t.name)
              const n = list.filter((c) => progress.solved[c.id]).length
              return (
                <Link key={t.name} to="/exercises" style={{ '--c': t.color, '--part': n / list.length } as React.CSSProperties}>
                  <span className="cx-tile small"><Icon name={t.icon} size={17} /></span><b>{t.name}</b><i /><em>{Math.round((n / list.length) * 100)}%</em>
                </Link>
              )
            })}
          </div>
        </section>
      </div>

      <div className="cx-cols">
        {next.length > 0 && <section><h2>Next</h2><Rows items={next.map((c) => ({ id: c.id, end: <small className={c.level.toLowerCase()}>{c.level}</small> }))} /></section>}
        {recent.length > 0 && <section><h2>Done</h2><Rows items={recent.map(([id, s]) => ({ id, end: <Stars n={s.stars} /> }))} /></section>}
      </div>
    </div>
  )
}

function Rows({ items }: { items: { id: string; end: React.ReactNode }[] }) {
  return (
    <div className="cx-rows">
      {items.map(({ id, end }) => {
        const c = findChallenge(id)!
        const t = TRACKS.find((x) => x.name === c.track)!
        return <Link key={id} to={`/exercises/${id}`} style={{ '--c': t.color } as React.CSSProperties}><span className="cx-tile small"><Icon name={t.icon} size={17} /></span><b>{c.title}</b>{end}</Link>
      })}
    </div>
  )
}

function Curve({ days }: { days: { key: string; label: string; mins: number }[] }) {
  const top = Math.max(10, ...days.map((d) => d.mins))
  const p = days.map((d, i) => [30 + i * 90, 128 - (d.mins / top) * 98] as const)
  const line = p.map(([x, y], i) => (i ? `C${p[i - 1][0] + 45},${p[i - 1][1]} ${x - 45},${y} ${x},${y}` : `M${x},${y}`)).join('')
  return (
    <svg className="cx-curve" viewBox="0 0 600 176" role="img" aria-label={days.map((d) => `${d.label} ${d.mins} minutes`).join(', ')}>
      <defs>
        <linearGradient id="cx-area" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#8B72FF" stopOpacity=".42" /><stop offset="1" stopColor="#8B72FF" stopOpacity="0" /></linearGradient>
        <linearGradient id="cx-stroke" x1="0" y1="0" x2="600" y2="0" gradientUnits="userSpaceOnUse"><stop stopColor="#8E5BFF" /><stop offset=".55" stopColor="#38BDF8" /><stop offset="1" stopColor="#34D399" /></linearGradient>
      </defs>
      <path className="area" d={`${line}L570,138L30,138Z`} fill="url(#cx-area)" />
      <path className="line" d={line} pathLength={1} fill="none" stroke="url(#cx-stroke)" strokeWidth={5} strokeLinecap="round" />
      {days.map((d, i) => (
        <g key={d.key} className={i === 6 ? 'today' : ''} style={{ '--d': `${300 + i * 90}ms` } as React.CSSProperties}>
          <circle cx={p[i][0]} cy={p[i][1]} r={i === 6 ? 7 : 5} />
          {d.mins > 0 && <text className="mins" x={p[i][0]} y={p[i][1] - 14} textAnchor="middle">{d.mins}</text>}
          <text x={p[i][0]} y={166} textAnchor="middle">{d.label}</text>
        </g>
      ))}
    </svg>
  )
}
