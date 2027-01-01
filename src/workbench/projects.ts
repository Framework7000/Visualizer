// Projects of the Workbench: a few text files and pictures, kept in this browser.
import type { IconName } from '../components/icons'
import type { Choice } from '../components/Picker'

export type Kind = 'web' | 'python' | 'java'
export interface Doc { name: string; text?: string; url?: string } // text, or a picture or sound as a data address
export interface Project { id: string; kind: Kind; name: string; files: Doc[]; at: number }

const RAW = import.meta.glob('./starters/*/*', { query: '?raw', import: 'default', eager: true }) as Record<string, string>
const RANK = ['index.html', 'style.css', 'script.js', 'main.py', 'Main.java']
const byRank = (a: Doc, b: Doc) => (RANK.indexOf(a.name) + 1 || 99) - (RANK.indexOf(b.name) + 1 || 99) || a.name.localeCompare(b.name)
const filesOf = (id: string): Doc[] => Object.entries(RAW).filter(([p]) => p.startsWith(`./starters/${id}/`)).map(([p, text]) => ({ name: p.split('/').pop()!, text })).sort(byRank)

type Row = [id: string, name: string, sub: string, color: string, icon: IconName]
const ROWS: Record<Kind, Row[]> = {
  web: [
    ['hello', 'My first page', 'Words and a button', '#FF6B6B', 'star'], ['about', 'About me', 'Two pages with links', '#2E9E6B', 'home'], ['stopwatch', 'Stopwatch', 'Time that runs', '#F5A300', 'clock'],
    ['clicker', 'Star Clicker', 'A game of clicks', '#3B5BDB', 'bolt'], ['quiz', 'Space Quiz', 'Ask your own questions', '#7B2FF7', 'quests'], ['todo', 'To-do list', 'It remembers', '#2F6FED', 'list'],
    ['calculator', 'Calculator', 'Keys made by code', '#EF7B45', 'menu'], ['memory', 'Memory cards', 'Find the pairs', '#B5179E', 'copy'], ['draw', 'Drawing board', 'Paint with the mouse', '#E0457B', 'board'],
    ['bounce', 'Bouncing balls', 'Animation on a canvas', '#8A3FFC', 'loop'], ['catch', 'Catch the apples', 'A game with keys', '#2B9348', 'hand'], ['piano', 'Tiny Piano', 'Play real notes', '#5A54D6', 'keys'],
  ],
  python: [
    ['py-hello', 'Hello Python', 'Print and a loop', '#3B82C4', 'star'], ['py-guess', 'Guess the number', 'The program asks you', '#F5A300', 'quests'], ['py-shop', 'Shop receipt', 'A class in its own file', '#2E9E6B', 'list'],
    ['py-chart', 'Step chart', 'Data from a CSV file', '#8B5CF6', 'leaders'], ['py-window', 'Click counter', 'A real window', '#0EA5E9', 'screen'], ['py-ball', 'Paddle ball', 'A game with keys', '#E0457B', 'learn'],
  ],
  java: [
    ['java-hello', 'Hello Java', 'Print and a loop', '#F97316', 'star'], ['java-fib', 'Fibonacci', 'Each number from the last two', '#8B5CF6', 'steps'], ['java-grades', 'Grade book', 'Arrays and methods', '#2E9E6B', 'book'],
    ['java-bank', 'Bank account', 'Two classes', '#0EA5E9', 'files'], ['java-words', 'Word counter', 'A map that sorts itself', '#E0457B', 'list'],
  ],
}
export const starters = (k: Kind): Choice[] => ROWS[k].map(([id, title, sub, color, icon]) => ({ id, title, sub, color, icon }))
const ALL = (Object.keys(ROWS) as Kind[]).flatMap((k) => ROWS[k].map((r) => ({ k, r })))
export const isStarter = (id: string) => ALL.some((x) => x.r[0] === id)
export function starter(id: string): Project {
  const { k, r } = ALL.find((x) => x.r[0] === id) ?? ALL[0]
  return { id: r[0], kind: k, name: r[1], files: filesOf(r[0]), at: 0 }
}
export const changed = (p: Project) => isStarter(p.id) && JSON.stringify(p.files) !== JSON.stringify(starter(p.id).files)

export const MAIN: Record<Kind, string> = { web: 'index.html', python: 'main.py', java: 'Main.java' }
export function blank(kind: Kind, name: string): Project {
  const files: Record<Kind, Doc[]> = {
    web: [
      { name: 'index.html', text: `<!DOCTYPE html>\n<html lang="en">\n<head>\n  <meta charset="UTF-8">\n  <meta name="viewport" content="width=device-width, initial-scale=1.0">\n  <title>${name.replace(/[<>&]/g, '')}</title>\n  <link rel="stylesheet" href="style.css">\n</head>\n<body>\n  <h1>${name.replace(/[<>&]/g, '')}</h1>\n\n  <script src="script.js"></script>\n</body>\n</html>\n` },
      { name: 'style.css', text: 'body {\n  font-family: system-ui, sans-serif;\n  padding: 40px;\n}\n' }, { name: 'script.js', text: '' },
    ],
    python: [{ name: 'main.py', text: 'print("Hello")\n' }],
    java: [{ name: 'Main.java', text: 'public class Main {\n    public static void main(String[] args) {\n        System.out.println("Hello");\n    }\n}\n' }],
  }
  return { id: `p${Date.now()}`, kind, name, files: files[kind], at: Date.now() }
}

// ---- Kept in the browser ----
let base: Promise<IDBDatabase> | null = null
const open = () => (base ??= new Promise<IDBDatabase>((ok, no) => {
  const r = indexedDB.open('codenext-workbench', 1)
  r.onupgradeneeded = () => r.result.createObjectStore('projects', { keyPath: 'id' })
  r.onsuccess = () => ok(r.result)
  r.onerror = () => no(r.error)
}))
const ask = async <T,>(mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest): Promise<T> => {
  const s = (await open()).transaction('projects', mode).objectStore('projects')
  return new Promise<T>((ok, no) => { const r = work(s); r.onsuccess = () => ok(r.result as T); r.onerror = () => no(r.error) })
}
export async function allProjects(): Promise<Project[]> {
  let list: Project[] = []
  try { list = await ask<Project[]>('readonly', (s) => s.getAll()) } catch { /* private mode */ }
  const old = before()
  if (old && !list.some((p) => p.id === old.id)) { list.push(old); void keepProject(old) }
  return list.sort((a, b) => b.at - a.at)
}
export const keepProject = (p: Project) => ask('readwrite', (s) => s.put(p)).catch(() => {})
export const dropProject = (id: string) => ask('readwrite', (s) => s.delete(id)).catch(() => {})

// The one project the older Workbench could save.
function before(): Project | null {
  const KEY = 'gradenext_workbench_saved'
  try {
    const o = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Record<string, string> | null
    if (!o || typeof o.html !== 'string') return null
    localStorage.removeItem(KEY)
    return { id: 'older', kind: 'web', name: o.projectName || 'My website', at: Date.now(), files: [{ name: 'index.html', text: o.html }, { name: 'style.css', text: o.css ?? '' }, { name: 'script.js', text: o.js ?? '' }] }
  } catch { return null }
}

export const isText = (name: string) => /\.(html?|css|js|mjs|json|txt|md|csv|tsv|svg|xml|py|java|ya?ml)$/i.test(name)
export const asUrl = (b: Blob) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result as string); r.onerror = () => no(r.error); r.readAsDataURL(b) })
export const urlBytes = (url: string) => Uint8Array.from(atob(url.slice(url.indexOf(',') + 1)), (c) => c.charCodeAt(0))
export const bytesOf = (d: Doc) => (d.url ? urlBytes(d.url) : new TextEncoder().encode(d.text ?? ''))
