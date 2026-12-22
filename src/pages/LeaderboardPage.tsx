import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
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

  const top = entries?.[0]?.xp || 1
  const mine = user && entries ? entries.findIndex((e) => e.uid === user.uid) + 1 : 0
  return (
    <div className="cx-page narrow">
      <header className="cx-head"><div><h1>Leaderboard</h1><p>{mine > 0 ? `You are number ${mine}.` : 'Every challenge you solve earns XP.'}</p></div></header>
      {failed && !entries ? (
        <div className="cx-empty"><b>The leaderboard could not load</b><span>{user ? 'Check your connection and try again.' : 'Sign in to see it, or check your connection.'}</span></div>
      ) : entries === null ? (
        <div className="cx-empty"><span>Loading…</span></div>
      ) : entries.length === 0 ? (
        <div className="cx-empty"><b>No scores yet. Be the first!</b><span>Sign in and solve a challenge to get on the board.</span><Link className="cx-run" to="/exercises">See challenges</Link></div>
      ) : (
        <ol className="cx-board">
          {entries.map((e, i) => (
            <li key={e.uid} className={`${e.uid === user?.uid ? 'me' : ''} p${i + 1}`}>
              <span className="pos">{i + 1}</span><b>{e.name}{e.uid === user?.uid && <em>You</em>}</b>
              <small>{e.solved} solved</small><i><em style={{ width: `${(e.xp / top) * 100}%` }} /></i><strong>{e.xp} XP</strong>
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}
