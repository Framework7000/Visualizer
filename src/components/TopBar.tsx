import { useEffect, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { Theme } from '../lib/prefs'
import { useProgress } from '../lib/progress'
import AuthModal from './AuthModal'
import Icon, { IconName } from './icons'
import Logo from './Logo'

interface Props {
  theme: Theme
  onToggleTheme: () => void
  soundEnabled: boolean
  onToggleSound: () => void
  onShare: () => void
}

const Line = ({ d }: { d: string }) => (
  <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.300" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
)

const NAV: { to: string; label: string; icon: IconName }[] = [
  { to: '/', label: 'Home', icon: 'home' },
  { to: '/lessons', label: 'Lessons', icon: 'book' },
  { to: '/visualiser', label: 'Learn', icon: 'learn' },
  { to: '/exercises', label: 'Challenges', icon: 'quests' },
  { to: '/workbench', label: 'Workbench', icon: 'web' },
]
const MORE: typeof NAV = [
  { to: '/whiteboard', label: 'Whiteboard', icon: 'board' },
  { to: '/files', label: 'Files', icon: 'files' },
  { to: '/leaderboard', label: 'Leaders', icon: 'leaders' },
  { to: '/dashboard', label: 'Dashboard', icon: 'dash' },
]

export default function TopBar({ theme, onToggleTheme, soundEnabled, onToggleSound, onShare }: Props) {
  const { user, logout } = useAuth()
  const { stats } = useProgress()
  const [authOpen, setAuthOpen] = useState(false)
  const [profile, setProfile] = useState(false)
  const [more, setMore] = useState(false)
  const { pathname } = useLocation()
  const other = MORE.find((n) => pathname.startsWith(n.to))
  useEffect(() => setMore(false), [pathname])
  useEffect(() => {
    if (!more) return
    const close = (e: KeyboardEvent) => { if (e.key === 'Escape') setMore(false) }
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [more])
  return (
    <>
      <header className="cx-top">
        <Link to="/" aria-label="CodeNext home"><Logo /></Link>
        <nav aria-label="Main">
          {NAV.map((n) => <NavLink key={n.to} to={n.to} end={n.to === '/'} title={n.label} className={({ isActive }) => (isActive ? 'on' : '')}><Icon name={n.icon} /><span>{n.label}</span></NavLink>)}
          {/* Computers show every page; phones keep these under More. */}
          {MORE.map((n) => <NavLink key={n.to} to={n.to} title={n.label} className={({ isActive }) => `cx-wide${isActive ? ' on' : ''}`}><Icon name={n.icon} /><span>{n.label}</span></NavLink>)}
          <div className="cx-more">
            <button className={other || more ? 'on' : ''} aria-expanded={more} aria-haspopup="true" onClick={() => setMore(!more)}><Icon name={other?.icon ?? 'menu'} /><span>{other?.label ?? 'More'}</span></button>
            {more && (
              <>
                <div className="cx-shade" onClick={() => setMore(false)} />
                <div className="cx-more-menu">{MORE.map((n) => <NavLink key={n.to} to={n.to} onClick={() => setMore(false)} className={({ isActive }) => (isActive ? 'on' : '')}><Icon name={n.icon} />{n.label}</NavLink>)}</div>
              </>
            )}
          </div>
        </nav>
        <div className="cx-top-right">
          <button className="cx-xp" onClick={onShare} title="Share my progress">
            <span className="flame"><Icon name="flame" size={17} />{stats.streak}</span>
            <span className="bolt"><Icon name="bolt" size={17} />{stats.xp}</span>
          </button>
          <button className="cx-icon" onClick={onToggleSound} aria-pressed={soundEnabled} aria-label={soundEnabled ? 'Turn sound off' : 'Turn sound on'} title={soundEnabled ? 'Sound on' : 'Sound off'}>
            <Line d={soundEnabled ? 'M11 5L6 9H3v6h3l5 4zM15 9a4 4 0 010 6M18 6a8 8 0 010 12' : 'M11 5L6 9H3v6h3l5 4zM21 9l-5 6M16 9l5 6'} />
          </button>
          <button className="cx-icon" onClick={onToggleTheme} aria-label={theme === 'dark' ? 'Use light colors' : 'Use dark colors'} title="Light or dark">
            <Line d={theme === 'dark' ? 'M12 8a4 4 0 100 8 4 4 0 000-8zM12 2v2M12 20v2M4.900 4.900l1.400 1.400M17.700 17.700l1.400 1.400M2 12h2M20 12h2M4.900 19.100l1.400-1.400M17.700 6.300l1.400-1.400' : 'M21 13A9 9 0 1111 3a7 7 0 0010 10z'} />
          </button>
          {user ? (
            <div className="cx-me">
              <button onClick={() => setProfile(!profile)} aria-expanded={profile} aria-label="My account">{user.displayName.charAt(0).toUpperCase()}</button>
              {profile && (
                <>
                  <div className="cx-shade" onClick={() => setProfile(false)} />
                  <div className="cx-me-menu"><b>{user.displayName}</b><small>{user.email}</small><button onClick={() => { setProfile(false); void logout() }}>Sign out</button></div>
                </>
              )}
            </div>
          ) : (
            <button className="cx-signin" onClick={() => setAuthOpen(true)}>Sign in</button>
          )}
        </div>
      </header>
      <AuthModal open={authOpen} onClose={() => setAuthOpen(false)} />
    </>
  )
}
