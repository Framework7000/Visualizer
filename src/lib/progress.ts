// Real learning progress: solved challenges, XP, streak and minutes per day.
// Kept on this device, and copied to the learner's account when signed in.
import { useSyncExternalStore } from 'react'
import { CHALLENGES, XP } from '../challenges/data'

export interface Solved { at: number; stars: number }
export interface Progress {
  solved: Record<string, Solved>
  days: Record<string, number> // local date -> active minutes
}

const PREFIX = 'gradenext:progress:'
let owner = 'guest'
let state: Progress = load(owner)
const listeners = new Set<() => void>()

function clean(raw: unknown): Progress {
  const out: Progress = { solved: {}, days: {} }
  const r = raw as Partial<Progress> | null
  for (const c of CHALLENGES) {
    const s = r?.solved?.[c.id]
    if (s && Number.isFinite(s.at)) out.solved[c.id] = { at: s.at, stars: Math.min(3, Math.max(1, Math.round(s.stars) || 1)) }
  }
  for (const [d, m] of Object.entries(r?.days ?? {})) {
    if (/^\d{4}-\d\d-\d\d$/.test(d) && Number.isFinite(m)) out.days[d] = Math.min(1440, Math.max(0, m))
  }
  return out
}

function load(who: string): Progress {
  try { return clean(JSON.parse(localStorage.getItem(PREFIX + who) ?? 'null')) } catch { return { solved: {}, days: {} } }
}

function set(next: Progress): void {
  state = next
  try { localStorage.setItem(PREFIX + owner, JSON.stringify(next)) } catch { /* private mode */ }
  listeners.forEach((fn) => fn())
}

function merge(a: Progress, b: Progress): Progress {
  const out = clean(a)
  for (const [id, s] of Object.entries(b.solved)) {
    const mine = out.solved[id]
    out.solved[id] = mine ? { at: Math.min(mine.at, s.at), stars: Math.max(mine.stars, s.stars) } : s
  }
  for (const [d, m] of Object.entries(b.days)) out.days[d] = Math.max(out.days[d] ?? 0, m)
  return out
}

export const getProgress = () => state

// Work done before signing in moves into the account; signing out starts clean.
export function switchAccount(uid: string | null, saved?: unknown): void {
  const next = uid ?? 'guest'
  if (next === owner) return
  const guest = owner === 'guest' ? state : null
  owner = next
  if (!uid) return set(load('guest'))
  let merged = merge(load(uid), clean(saved))
  if (guest) {
    merged = merge(merged, guest)
    try { localStorage.removeItem(PREFIX + 'guest') } catch { /* private mode */ }
  }
  set(merged)
}

// Work done on another device, read again while signed in.
export function addSaved(uid: string, saved: unknown): void {
  if (uid === owner && saved) set(merge(state, clean(saved)))
}

export const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

export function addMinutes(m: number): void {
  const k = dayKey()
  set({ ...state, days: { ...state.days, [k]: Math.round(((state.days[k] ?? 0) + m) * 10) / 10 } })
}

export function markSolved(id: string, stars: number): { first: boolean } {
  const old = state.solved[id]
  const k = dayKey()
  set({
    solved: { ...state.solved, [id]: { at: old?.at ?? Date.now(), stars: Math.max(old?.stars ?? 0, stars) } },
    days: { ...state.days, [k]: state.days[k] ?? 1 },
  })
  return { first: !old }
}

export interface Stats { xp: number; level: number; intoLevel: number; streak: number; solved: number; today: number }

export function statsOf(p: Progress): Stats {
  const xp = CHALLENGES.reduce((sum, c) => sum + (p.solved[c.id] ? XP[c.level] : 0), 0)
  const day = new Date()
  let streak = 0
  if (!p.days[dayKey(day)]) day.setDate(day.getDate() - 1) // today still counts as open
  while (p.days[dayKey(day)]) {
    streak++
    day.setDate(day.getDate() - 1)
  }
  return { xp, level: Math.floor(xp / 100) + 1, intoLevel: xp % 100, streak, solved: Object.keys(p.solved).length, today: Math.round(p.days[dayKey()] ?? 0) }
}

const subscribe = (fn: () => void) => {
  listeners.add(fn)
  return () => { listeners.delete(fn) }
}
export const onProgress = subscribe
export function useProgress(): { progress: Progress; stats: Stats } {
  const progress = useSyncExternalStore(subscribe, getProgress)
  return { progress, stats: statsOf(progress) }
}

// Counts minutes only while the page is open and being used.
export function startActivityTimer(): () => void {
  let last = 0
  const seen = () => { last = Date.now() }
  const events = ['pointerdown', 'keydown'] as const
  events.forEach((e) => window.addEventListener(e, seen, { passive: true }))
  const timer = window.setInterval(() => {
    if (!document.hidden && Date.now() - last < 60000) addMinutes(0.5)
  }, 30000)
  return () => {
    events.forEach((e) => window.removeEventListener(e, seen))
    window.clearInterval(timer)
  }
}
