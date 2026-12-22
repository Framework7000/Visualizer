import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { ApiError, COURSES_URL, getToken, loadProgress, PREVIEW, saveProgress, setToken, signIn, takeTokenFromUrl, whoAmI } from './gradenext'
import { getProgress, onProgress, switchAccount } from './progress'

export interface GradeNextUser { uid: string; displayName: string; email: string; hasAccess: boolean }

interface AuthContextValue {
  user: GradeNextUser | null
  loading: boolean
  offline: boolean // signed in before, but GradeNext could not be reached
  login: (email: string, password: string) => Promise<void>
  logout: () => void
  retry: () => void
  allowed: () => boolean // may this learner run and save code? Opens the course card when not.
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<GradeNextUser | null>(null)
  const [loading, setLoading] = useState(!PREVIEW)
  const [offline, setOffline] = useState(false)
  const [locked, setLocked] = useState(false)

  const check = useCallback(async () => {
    if (PREVIEW) return
    if (!getToken()) { setLoading(false); return }
    setLoading(true)
    setOffline(false)
    try {
      const me = await whoAmI()
      const uid = String(me.id)
      const saved = await loadProgress().catch(() => null) // not on the server yet: use this device
      switchAccount(uid, saved?.progress)
      setUser({ uid, displayName: me.name || 'Student', email: me.email ?? '', hasAccess: !!me.has_access })
    } catch (e) {
      if (e instanceof ApiError && (e.status === 401 || e.status === 403)) setToken(null)
      else setOffline(true)
    } finally { setLoading(false) }
  }, [])

  useEffect(() => { takeTokenFromUrl(); void check() }, [check])

  // Copy progress to the account a moment after it changes.
  const uid = user?.uid
  useEffect(() => {
    if (!uid) return
    let timer = 0
    let off = () => {}
    const push = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => {
        saveProgress(getProgress()).catch((e) => { if (e instanceof ApiError && e.status === 404) off() })
      }, 2500)
    }
    off = onProgress(push)
    push()
    return () => { off(); window.clearTimeout(timer) }
  }, [uid])

  const login = useCallback(async (email: string, password: string) => {
    const { token } = await signIn(email.trim(), password)
    setToken(token)
    await check()
  }, [check])

  const logout = useCallback(() => { setToken(null); switchAccount(null); setUser(null); setOffline(false) }, [])
  const allowed = useCallback(() => {
    if (PREVIEW || user?.hasAccess) return true
    setLocked(true)
    return false
  }, [user])

  const value = useMemo(() => ({ user, loading, offline, login, logout, retry: () => void check(), allowed }), [user, loading, offline, login, logout, check, allowed])
  return (
    <AuthContext.Provider value={value}>
      {children}
      {locked && (
        <div className="cx-find-back" onClick={() => setLocked(false)}>
          <div className="cx-login card" role="dialog" aria-label="Course needed" onClick={(e) => e.stopPropagation()}>
            <h2>Course needed</h2>
            <p>Running and saving code comes with a GradeNext programming course.</p>
            <a className="cx-run big" href={COURSES_URL} target="_blank" rel="noopener noreferrer">See courses</a>
            <button className="cx-text-btn" onClick={() => setLocked(false)}>Keep looking around</button>
          </div>
        </div>
      )}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
