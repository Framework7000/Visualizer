import { collection, limit, onSnapshot, orderBy, query } from 'firebase/firestore'
import { db } from './firebase'

export interface LeaderboardEntry { uid: string; name: string; xp: number; streak: number; solved: number }

// Learners are children, so the board shows a first name and one initial only.
export function publicName(full: unknown): string {
  const [first, ...rest] = String(full ?? '').trim().split(/\s+/)
  if (!first || first.includes('@')) return 'Learner'
  return rest.length ? `${first} ${rest[rest.length - 1][0].toUpperCase()}.` : first
}

export function subscribeLeaderboard(count: number, onUpdate: (entries: LeaderboardEntry[]) => void, onError: () => void): () => void {
  return onSnapshot(query(collection(db, 'users'), orderBy('xp', 'desc'), limit(count)), (snap) => {
    onUpdate(snap.docs.map((d) => {
      const u = d.data()
      return { uid: d.id, name: publicName(u.displayName), xp: Number(u.xp) || 0, streak: Number(u.streak) || 0, solved: Number(u.exercisesDone) || 0 }
    }).filter((e) => e.xp > 0))
  }, onError)
}
