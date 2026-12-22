import { useState } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { Theme } from '../lib/prefs'
import { useProgress } from '../lib/progress'
import AuthModal from './AuthModal'
import Logo from './Logo'

interface Props {
  theme: Theme
  onToggleTheme: () => void
  soundEnabled: boolean
  onToggleSound: () => void
  onShare: () => void
}

const Icon = ({ d }: { d: string }) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
)

const NAV = [
  { to: '/visualiser', label: 'Studio', d: 'M6 4l14 8-14 8z' },
  { to: '/exercises', label: 'Challenges', d: 'M9 11l3 3 9-10M20 12v7a2 2 0 01-2 2H5a2 2 0 01-2-2V6a2 2 0 012-2h9' },
  { to: '/workbench', label: 'Web Lab', d: 'M4 4h16v12H4zM8 21h8M12 16v5' },
  { to: '/whiteboard', label: 'Whiteboard', d: 'M4 20l4-1L20 7l-3-3L5 16zM14 7l3 3' },
  { to: '/files', label: 'Files', d: 'M3 6a2 2 0 012-2h4l2 3h8a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2z' },
  { to: '/leaderboard', label: 'Leaders', d: 'M6 20v-7M12 20V5M18 20v-10' },
  { to: '/dashboard', label: 'My progress', d: 'M4 4h7v9H4zM14 4h6v5h-6zM14 12h6v8h-6zM4 16h7v4H4z' },
]

export default function TopBar({ theme, onToggleTheme, soundEnabled, onToggleSound, onShare }: Props) {
  const { user, logout } = useAuth()
  const { stats } = useProgress()
  const [authOpen, setAuthOpen] = useState(false)
  const [profile, setProfile] = useState(false)
  return (
    <>
      <header className="cx-top">
        <Link to="/" aria-label="CodeNext home"><Logo /></Link>
        <nav aria-label="Main">
          {NAV.map((n) => <NavLink key={n.to} to={n.to} title={n.label} className={({ isActive }) => (isActive ? 'on' : '')}><Icon d={n.d} /><span>{n.label}</span></NavLink>)}
        </nav>
        <div className="cx-top-right">
          <button className="cx-xp" onClick={onShare} title="Share my progress">
            <span className="flame"><svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2c1 4-4 6-4 11a4 4 0 004 4 4 4 0 004-4c0-1-.3-2-.8-2.800C18 11.500 19 13.500 19 15.500A7 7 0 015 15.500C5 9 11 8 12 2z" /></svg>{stats.streak}</span>
            <span className="bolt"><svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M13 2L4 14h7l-1 8 9-12h-7z" /></svg>{stats.xp} XP</span>
          </button>
          <button className="cx-icon" onClick={onToggleSound} aria-pressed={soundEnabled} aria-label={soundEnabled ? 'Turn sound off' : 'Turn sound on'} title={soundEnabled ? 'Sound on' : 'Sound off'}>
            <Icon d={soundEnabled ? 'M11 5L6 9H3v6h3l5 4zM15 9a4 4 0 010 6M18 6a8 8 0 010 12' : 'M11 5L6 9H3v6h3l5 4zM21 9l-5 6M16 9l5 6'} />
          </button>
          <button className="cx-icon" onClick={onToggleTheme} aria-label={theme === 'dark' ? 'Use light colors' : 'Use dark colors'} title="Light or dark">
            <Icon d={theme === 'dark' ? 'M12 8a4 4 0 100 8 4 4 0 000-8zM12 2v2M12 20v2M4.900 4.900l1.400 1.400M17.700 17.700l1.400 1.400M2 12h2M20 12h2M4.900 19.100l1.400-1.400M17.700 6.300l1.400-1.400' : 'M21 13A9 9 0 1111 3a7 7 0 0010 10z'} />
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
