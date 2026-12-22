import { useState } from 'react'
import { useAuth } from '../lib/auth'
import { APP_LOGIN, LIVE_SITE, PREVIEW } from '../lib/gradenext'
import { Cap } from './Logo'

// The GradeNext sign-in: used full page before the app opens, and as a card.
export function SignIn({ onDone }: { onDone?: () => void }) {
  const { login, offline, retry } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setBusy(true)
    try { await login(email, password); onDone?.() } catch (err) { setError(err instanceof Error ? err.message : 'Sign in failed') } finally { setBusy(false) }
  }

  if (PREVIEW) return (
    <div className="cx-login card">
      <Cap size={64} />
      <h2>Sign in with GradeNext</h2>
      <p>This is a preview page, so it can’t reach GradeNext accounts. Sign in works on the CodeNext site.</p>
      <a className="cx-run big" href={LIVE_SITE} target="_blank" rel="noopener noreferrer">Open CodeNext</a>
    </div>
  )
  if (offline) return (
    <div className="cx-login card"><Cap size={64} /><h2>Can’t reach GradeNext</h2><p>Check your internet and try again.</p><button className="cx-run big" onClick={retry}>Try again</button></div>
  )
  return (
    <form className="cx-login card" onSubmit={submit}>
      <Cap size={64} />
      <h2>Sign in to CodeNext</h2>
      <p>Use your GradeNext account.</p>
      <label>Email<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" autoFocus /></label>
      <label>Password<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" /></label>
      {error && <span className="cx-login-bad" role="alert">{error}</span>}
      <button className="cx-run big" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      <a className="cx-text-btn" href={APP_LOGIN}>New here, or forgot your password?</a>
    </form>
  )
}

export default function AuthModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  if (!open) return null
  return <div className="cx-find-back" onClick={onClose}><div onClick={(e) => e.stopPropagation()}><SignIn onDone={onClose} /></div></div>
}
