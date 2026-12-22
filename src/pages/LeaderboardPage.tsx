import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Icon from '../components/icons'
import { Cap } from '../components/Logo'
import { useAuth } from '../lib/auth'
import type { LeaderboardEntry } from '../lib/firestore'

export default function LeaderboardPage() {
  const { user } = useAuth()
  const [entries, setEntries] = useState<LeaderboardEntry[] | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let stop = () => {}
    let gone = false
    import('../lib/firestore')
      .then((m) => { if (!gone) stop = m.subscribeLeaderboard(50, (e) => { setEntries(e); setFailed(false) }, () => setFailed(true)) })
      .catch(() => setFailed(true))
    const slow = window.setTimeout(() => setFailed(true), 10000) // offline: Firestore waits forever
    return () => { gone = true; window.clearTimeout(slow); stop() }
  }, [user?.uid])

  const podium = entries && entries.length >= 3 ? [entries[1], entries[0], entries[2]] : null
  const rest = entries && podium ? entries.slice(3) : entries ?? []
  return (
    <div className="cx-page narrow">
      <h1 className="cx-title">Leaders</h1>
      {failed && !entries ? (
        <div className="cx-empty"><Icon name="leaders" size={64} /><b>Not available right now</b><span>{user ? 'Check your internet and try again.' : 'Sign in to see the leaders.'}</span></div>
      ) : entries === null ? (
        <div className="cx-empty"><Cap size={84} draw /></div>
      ) : entries.length === 0 ? (
        <div className="cx-empty"><Icon name="star" size={64} /><b>Be the first!</b><span>Sign in and solve a challenge.</span><Link className="cx-run" to="/exercises">Challenges</Link></div>
      ) : (
        <>
          {podium && (
            <div className="cx-podium">
              {podium.map((e, i) => <div key={e.uid} className={`p${[2, 1, 3][i]}`}><span>{e.name.charAt(0)}</span><b>{e.name}</b><em>{e.xp}</em><i>{[2, 1, 3][i]}</i></div>)}
            </div>
          )}
          <ol className="cx-board">
            {rest.map((e, i) => <li key={e.uid} className={e.uid === user?.uid ? 'me' : ''}><span>{i + (podium ? 4 : 1)}</span><b>{e.name}</b><small><Icon name="flame" size={16} />{e.streak}</small><small><Icon name="check" size={16} />{e.solved}</small><strong>{e.xp}</strong></li>)}
          </ol>
        </>
      )}
    </div>
  )
}
