// The learner's own files: data, pictures, anything. They stay in this browser
// and lie beside the program, so open("data.csv") simply works.
import { useSyncExternalStore } from 'react'

export interface Brought { name: string; at: number; data: Blob }
export interface Made { name: string; size: number }
interface State { files: Brought[]; made: Made[]; turn: number }

export const MOST = 200 * 1024 * 1024
let state: State = { files: [], made: [], turn: 0 } // turn goes up when the brought files change
const ears = new Set<() => void>()
const set = (next: Partial<State>) => { state = { ...state, ...next }; ears.forEach((f) => f()) }
const order = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, undefined, { numeric: true })

// ---- Kept in the browser. In private mode they live until the page closes. ----
let base: Promise<IDBDatabase> | null = null
const open = () => (base ??= new Promise<IDBDatabase>((ok, no) => {
  const r = indexedDB.open('codenext-drive', 1)
  r.onupgradeneeded = () => r.result.createObjectStore('files', { keyPath: 'name' })
  r.onsuccess = () => ok(r.result)
  r.onerror = () => no(r.error)
}))
async function keep(work: (s: IDBObjectStore) => void): Promise<void> {
  try { const t = (await open()).transaction('files', 'readwrite'); work(t.objectStore('files')) } catch { /* only for now */ }
}
let asked = false
export function loadDrive() {
  if (asked || typeof indexedDB === 'undefined') return
  asked = true
  open().then((db) => {
    const r = db.transaction('files').objectStore('files').getAll()
    r.onsuccess = () => {
      const had = r.result as Brought[], now = new Set(state.files.map((f) => f.name))
      if (had.length) set({ files: [...state.files, ...had.filter((f) => !now.has(f.name))].sort(order), turn: state.turn + 1 })
    }
  }).catch(() => {})
}

export const driveNow = () => state
export const useDrive = () => useSyncExternalStore((f) => { ears.add(f); return () => ears.delete(f) }, driveNow)

export function bringFiles(list: { name: string; data: Blob }[]): { added: string[]; big: string[] } {
  const big = list.filter((f) => f.data.size > MOST).map((f) => f.name)
  const fresh = list.filter((f) => f.data.size <= MOST).map((f) => ({ ...f, name: f.name.replace(/^\/+/, ''), at: Date.now() + Math.random() }))
  if (fresh.length) {
    const names = new Set(fresh.map((f) => f.name))
    set({ files: [...state.files.filter((f) => !names.has(f.name)), ...fresh].sort(order), made: state.made.filter((m) => !names.has(m.name)), turn: state.turn + 1 })
    void keep((s) => fresh.forEach((f) => s.put(f)))
  }
  return { added: fresh.map((f) => f.name), big }
}
export function dropFile(name: string) {
  set({ files: state.files.filter((f) => f.name !== name), turn: state.turn + 1 })
  void keep((s) => s.delete(name))
}
export const setMade = (made: Made[]) => { if (made.length || state.made.length) set({ made }) }

// Everything in a drop, folders too.
export async function dropped(d: DataTransfer): Promise<{ name: string; data: Blob }[]> {
  const entries = [...d.items].map((i) => (i.kind === 'file' ? i.webkitGetAsEntry?.() : null)).filter((e): e is FileSystemEntry => !!e)
  if (!entries.length) return [...d.files].map((f) => ({ name: f.name, data: f }))
  const out: { name: string; data: Blob }[] = []
  const walk = async (e: FileSystemEntry): Promise<void> => {
    if (e.name.startsWith('.') || out.length > 2000) return
    if (e.isFile) { const f = await new Promise<File>((ok, no) => (e as FileSystemFileEntry).file(ok, no)); out.push({ name: e.fullPath.slice(1) || f.name, data: f }); return }
    const r = (e as FileSystemDirectoryEntry).createReader()
    for (;;) { const some = await new Promise<FileSystemEntry[]>((ok, no) => r.readEntries(ok, no)); if (!some.length) break; await Promise.all(some.map(walk)) }
  }
  await Promise.all(entries.map((e) => walk(e).catch(() => {})))
  return out
}

export const sizeOf = (n: number) => (n < 1000 ? `${n} B` : n < 1e6 ? `${(n / 1e3).toFixed(n < 1e4 ? 1 : 0)} KB` : `${(n / 1e6).toFixed(1)} MB`)
export const kindOf = (name: string): 'table' | 'picture' | 'code' | 'data' | 'sound' | 'text' | 'other' => {
  const x = name.split('.').pop()!.toLowerCase()
  return /^(csv|tsv|xlsx?|parquet)$/.test(x) ? 'table' : /^(png|jpe?g|gif|webp|bmp|svg)$/.test(x) ? 'picture' : /^(py|ipynb|java|js|html|css)$/.test(x) ? 'code'
    : /^(json|npy|npz|db|sqlite3?|pkl|xml|ya?ml|pt|h5|zip)$/.test(x) ? 'data' : /^(mp3|wav|ogg|mp4)$/.test(x) ? 'sound' : /^(txt|md|log|text|ini|cfg)$/.test(x) ? 'text' : 'other'
}
// The lines that read this file.
export function readCode(name: string, code: string): string {
  const x = name.split('.').pop()!.toLowerCase(), q = JSON.stringify(name)
  const need = (lib: string) => (code.includes(lib) ? '' : lib + '\n')
  const pd = (how: string) => `${need('import pandas as pd')}data = pd.${how}\nprint(data.head())`
  if (x === 'csv') return pd(`read_csv(${q})`)
  if (x === 'tsv') return pd(`read_csv(${q}, sep="\\t")`)
  if (x === 'xlsx' || x === 'xls') return pd(`read_excel(${q})`)
  if (x === 'json') return `${need('import json')}with open(${q}) as file:\n    data = json.load(file)\nprint(data)`
  if (x === 'npy' || x === 'npz') return `${need('import numpy as np')}data = np.load(${q})\nprint(data)`
  if (/^(db|sqlite3?)$/.test(x)) return `${need('import sqlite3')}base = sqlite3.connect(${q})\nprint(base.execute("SELECT name FROM sqlite_master").fetchall())`
  if (x === 'zip') return `${need('import zipfile')}with zipfile.ZipFile(${q}) as box:\n    print(box.namelist())\n    box.extractall()`
  if (kindOf(name) === 'picture' && x !== 'svg') return `${need('import matplotlib.pyplot as plt')}picture = plt.imread(${q})\nplt.imshow(picture)\nplt.show()`
  if (x === 'py') return `import ${name.replace(/\.py$/, '').replace(/\//g, '.')}`
  if (/^(text|code|other)$/.test(kindOf(name)) || /^(xml|ya?ml|svg)$/.test(x)) return `with open(${q}) as file:\n    text = file.read()\nprint(text)`
  return `with open(${q}, "rb") as file:\n    data = file.read()\nprint(len(data))`
}
// A program inside a file: plain code, or the code cells of a notebook.
export function programIn(name: string, text: string): string {
  if (!name.endsWith('.ipynb')) return text
  const cells = (JSON.parse(text) as { cells?: { cell_type: string; source: string | string[] }[] }).cells ?? []
  return cells.filter((c) => c.cell_type === 'code').map((c) => (Array.isArray(c.source) ? c.source.join('') : c.source).trimEnd()).filter(Boolean).join('\n\n')
}

export async function copyText(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true } catch { /* older way */ }
  const t = document.createElement('textarea')
  t.value = text
  t.style.cssText = 'position:fixed;opacity:0'
  document.body.append(t)
  t.select()
  const ok = document.execCommand('copy')
  t.remove()
  return ok
}
export function download(name: string, data: Blob) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(data)
  a.download = name.split('/').pop()!
  a.click()
  window.setTimeout(() => URL.revokeObjectURL(a.href), 20000)
}
