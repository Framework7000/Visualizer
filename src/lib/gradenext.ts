// GradeNext's own login service: the one app.gradenext.com and the live CodeNext use.
const API = 'https://api.gradenext.com'
export const APP_LOGIN = 'https://app.gradenext.com/login'
export const COURSES_URL = 'https://app.gradenext.com/courses'
export const LIVE_SITE = 'https://codenext.gradenext.com'
const KEY = 'gn_token'

// The claude.ai preview page cannot reach GradeNext's servers, so it never asks for a password.
export const PREVIEW = import.meta.env.MODE === 'preview'

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) { super(message); this.status = status }
}

export const getToken = () => { try { return localStorage.getItem(KEY) } catch { return null } }
export const setToken = (t: string | null) => { try { if (t) localStorage.setItem(KEY, t); else localStorage.removeItem(KEY) } catch { /* private mode */ } }

// app.gradenext.com opens CodeNext as /?token=…; keep it, then clear it from the address.
export function takeTokenFromUrl(): void {
  const q = new URLSearchParams(window.location.search)
  const t = q.get('token')
  if (!t) return
  setToken(t)
  q.delete('token')
  const rest = q.toString()
  window.history.replaceState({}, '', window.location.pathname + (rest ? `?${rest}` : '') + window.location.hash)
}

async function call<T>(path: string, options: { method?: string; body?: unknown; auth?: boolean } = {}): Promise<T> {
  const headers: Record<string, string> = {}
  if (options.body !== undefined) headers['Content-Type'] = 'application/json'
  if (options.auth !== false) headers.Authorization = `Token ${getToken() ?? ''}`
  let res: Response
  try {
    res = await fetch(API + path, { method: options.method ?? 'GET', headers, body: options.body === undefined ? undefined : JSON.stringify(options.body) })
  } catch { throw new ApiError(0, 'No connection. Check your internet and try again.') }
  const data = await res.json().catch(() => null)
  if (!res.ok) throw new ApiError(res.status, typeof data?.error === 'string' ? data.error : 'That did not work. Please try again.')
  return data as T
}

export interface Account { id: number | string; name: string; email: string; grade?: string | number | null; has_access: boolean }
export const signIn = (email: string, password: string) => call<{ token: string }>('/api/auth/login/', { method: 'POST', body: { email, password }, auth: false })
export const whoAmI = () => call<Account>('/api/auth/visualizer-access/')

// Progress and leaders. These two addresses still have to be added on the server: see docs/leaders-api.md.
export interface Leader { id: number | string; name: string; xp: number; streak: number; solved: number }
export const loadProgress = () => call<{ progress: unknown }>('/api/codenext/progress/')
export const saveProgress = (progress: unknown) => call('/api/codenext/progress/', { method: 'PUT', body: { progress } })
export const loadLeaders = () => call<{ leaders: Leader[] }>('/api/codenext/leaders/')

// Learners are children, so the board shows a first name and one initial only.
export function publicName(full: unknown): string {
  const [first, ...rest] = String(full ?? '').trim().split(/\s+/)
  if (!first || first.includes('@')) return 'Learner'
  return rest.length ? `${first} ${rest[rest.length - 1][0].toUpperCase()}.` : first
}
