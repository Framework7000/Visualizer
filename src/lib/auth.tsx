import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { onProgress, getProgress, statsOf, switchAccount } from './progress'

export interface GradeNextUser {
  uid: string
  displayName: string
  email: string
  role: 'student' | 'mentor'
}

interface AuthContextValue {
  user: GradeNextUser | null
  loading: boolean
  login: (email: string, password: string) => Promise<void>
  register: (name: string, email: string, password: string, role: 'student' | 'mentor') => Promise<void>
  logout: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

// Firebase is large, so it loads in the background after the page is on screen.
const firebase = async () => {
  const [{ auth, db }, a, f] = await Promise.all([import('./firebase'), import('firebase/auth'), import('firebase/firestore')])
  return { auth, db, a, f }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<GradeNextUser | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let stop = () => {}
    let gone = false
    firebase().then(({ auth, db, a, f }) => {
      if (gone) return
      stop = a.onAuthStateChanged(auth, async (fb) => {
        if (!fb) {
          switchAccount(null)
          setUser(null)
          setLoading(false)
          return
        }
        let data: Record<string, unknown> = {}
        try {
          data = (await f.getDoc(f.doc(db, 'users', fb.uid))).data() ?? {}
        } catch { /* offline: use what is on this device */ }
        if (auth.currentUser?.uid !== fb.uid) return
        switchAccount(fb.uid, data.progress)
        setUser({
          uid: fb.uid,
          displayName: String(data.displayName ?? fb.displayName ?? 'Student'),
          email: fb.email ?? '',
          role: data.role === 'mentor' ? 'mentor' : 'student',
        })
        setLoading(false)
      })
    }).catch(() => setLoading(false))
    return () => { gone = true; stop() }
  }, [])

  // Copy progress to the account a moment after it changes.
  const uid = user?.uid
  useEffect(() => {
    if (!uid) return
    let timer = 0
    const push = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(async () => {
        const { db, f } = await firebase()
        const p = getProgress()
        const { xp, streak, solved } = statsOf(p)
        await f.setDoc(f.doc(db, 'users', uid), { xp, streak, exercisesDone: solved, progress: p }, { merge: true })
      }, 2500)
    }
    push()
    const off = onProgress(push)
    return () => { off(); window.clearTimeout(timer) }
  }, [uid])

  const login = useCallback(async (email: string, password: string) => {
    const { auth, a } = await firebase()
    await a.signInWithEmailAndPassword(auth, email, password)
  }, [])

  const register = useCallback(async (name: string, email: string, password: string, role: 'student' | 'mentor') => {
    const { auth, db, a, f } = await firebase()
    const cred = await a.createUserWithEmailAndPassword(auth, email, password)
    await a.updateProfile(cred.user, { displayName: name })
    try {
      // No email here: the leaderboard reads this collection.
      await f.setDoc(f.doc(db, 'users', cred.user.uid), { displayName: name, role, joinedAt: f.serverTimestamp() }, { merge: true })
    } catch { /* saved again with the next progress update */ }
    setUser((u) => (u ? { ...u, displayName: name, role } : u))
  }, [])

  const logout = useCallback(async () => {
    const { auth, a } = await firebase()
    await a.signOut(auth)
  }, [])

  const value = useMemo(() => ({ user, loading, login, register, logout }), [user, loading, login, register, logout])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
