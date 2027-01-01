import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { SignIn } from '../components/AuthModal'
import Icon from '../components/icons'
import { Cap } from '../components/Logo'
import { useAuth } from '../lib/auth'
import { ApiError, Leader, loadLeaders, publicName } from '../lib/gradenext'
import { useProgress } from '../lib/progress'

export default function LeaderboardPage() {
  const { user } = useAuth()
  const { stats } = useProgress()
  const [list, setList] = useState<Leader[] | null>(null)
  const [problem, setProblem] = useState<'none' | 'soon' | 'offline'>('none')

  useEffect(() => {
    if (!user) return
    let gone = false
    const load = () => loadLeaders()
      .then((r) => { if (!gone) { setList((r.leaders ?? []).filter((e) => e.xp > 0).sort((a, b) => b.xp - a.xp)); setProblem('none') } })
      .catch((e) => { if (!gone) { setProblem(e instanceof ApiError && e.status === 404 ? 'soon' : 'offline'); if (e instanceof ApiError && e.status === 404) window.clearInterval(timer) } })
    const timer = window.setInterval(load, 30000)
    void load()
    return () => { gone = true; window.clearInterval(timer) }
  }, [user])

  const podium = list && list.length >= 3 ? [list[1], list[0], list[2]] : null
  const rest = list && podium ? list.slice(3) : list ?? []
  const mine = (e: Leader) => String(e.id) === user?.uid
  return (
    <div className="cx-page narrow">
      <h1 className="cx-title">Leaders</h1>
      {!user ? <div className="cx-gate"><SignIn /></div>
        : problem !== 'none' && !list ? (
          <div className="cx-empty"><Icon name="leaders" size={64} /><b>{problem === 'soon' ? 'Leaders opens soon' : 'Not available right now'}</b><span>{problem === 'soon' ? `You have ${stats.xp} XP and ${stats.solved} solved so far.` : 'Check your internet and try again.'}</span><Link className="cx-run" to="/exercises">Challenges</Link></div>
        ) : list === null ? <div className="cx-empty"><Cap size={84} draw /></div>
        : list.length === 0 ? (
          <div className="cx-empty"><Icon name="star" size={64} /><b>Be the first!</b><span>Solve a challenge to get on the board.</span><Link className="cx-run" to="/exercises">Challenges</Link></div>
        ) : (
          <>
            {podium && <div className="cx-podium">{podium.map((e, i) => <div key={e.id} className={`p${[2, 1, 3][i]}`}><span>{publicName(e.name).charAt(0)}</span><b>{publicName(e.name)}</b><em>{e.xp}</em><i>{[2, 1, 3][i]}</i></div>)}</div>}
            <ol className="cx-board">
              {rest.map((e, i) => <li key={e.id} className={mine(e) ? 'me' : ''}><span>{i + (podium ? 4 : 1)}</span><b>{publicName(e.name)}</b><small><Icon name="flame" size={16} />{e.streak}</small><small><Icon name="check" size={16} />{e.solved}</small><strong>{e.xp}</strong></li>)}
            </ol>
          </>
        )}
    </div>
  )
}
