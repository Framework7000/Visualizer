// Our own libraries and the ones that come with the site, in real Python.
import { beforeAll, describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { giveOwn } from '../src/python/engine'
import { runPython } from '../src/python/pyodideRunner'
import type { Press } from '../src/python/ui'

const root = path.resolve(__dirname, '..'), dir = path.join(root, 'public/py')
const has = fs.existsSync(path.join(dir, 'pyodide.js')) && !!process.env.PYODIDE_DIR
beforeAll(async () => {
  if (!has) return
  const home = process.env.PYODIDE_DIR!, { loadPyodide } = await import(/* @vite-ignore */ `${home}/pyodide.mjs`)
  Object.assign(globalThis, { loadPyodide: () => loadPyodide({ indexURL: home }) })
  const own: Record<string, string> = {}, libs = path.join(root, 'tools/python/libs')
  for (const f of fs.readdirSync(libs, { recursive: true }) as string[]) if (f.endsWith('.py')) own[f.replace(/\\/g, '/')] = fs.readFileSync(path.join(libs, f), 'utf8')
  giveOwn(own, 'http://site/py/')
  const real = globalThis.fetch
  globalThis.fetch = (async (u: string | URL | Request, o?: RequestInit) => {
    const url = String(u instanceof Request ? u.url : u), m = /^http:\/\/site\/py\/(.*)$/.exec(url)
    if (!m) return real(u, o)
    const f = path.join(dir, m[1])
    return fs.existsSync(f) ? new Response(fs.readFileSync(f)) : new Response('', { status: 404 })
  }) as typeof fetch
})
export const play = (code: string, presses: Press[] = [], answers: string[] = []) => runPython(code, { presses, answers, seed: 3 })
const ok = async (code: string, presses: Press[] = [], answers: string[] = []) => { const r = await play(code, presses, answers); expect(r.error, r.error ?? '').toBeNull(); return r }
const find = (w: any, test: (x: any) => boolean): any => { for (const k of w ?? []) { if (test(k)) return k; const d = find(k.kids, test); if (d) return d } }

describe.skipIf(!has)('windows', () => {
  it('tkinter draws and hears clicks', async () => {
    const code = `import tkinter as tk
n = 0
root = tk.Tk()
root.title("Counter")
label = tk.Label(root, text="0", font=("Arial", 30))
label.pack(pady=10)
name = tk.Entry(root)
name.pack()
def add():
    global n
    n += 1
    label.config(text=name.get() + str(n))
tk.Button(root, text="Add", command=add).pack()
root.mainloop()
print("bye", n)`
    const a = await ok(code)
    expect(a.ui?.kind).toBe('tk'); expect(a.waits).toBe(true)
    const win = (a.ui as any).windows[0], b = find(win.kids, (x) => x.type === 'button'), e = find(win.kids, (x) => x.type === 'entry')
    const p1: Press = { id: b.id, do: 'use', label: 'You clicked Add', fields: { [e.id]: 'Hi ' } } as Press
    const r = await ok(code, [p1])
    expect(find((r.ui as any).windows[0].kids, (x) => x.type === 'label').text).toBe('Hi 1')
    expect(r.frames.length).toBeGreaterThan(3)
    const again = await ok(code, [p1, p1])
    expect(find((again.ui as any).windows[0].kids, (x) => x.type === 'label').text).toBe('Hi 2')
    const cold = await ok(code + '\n', [p1, p1, p1]) // replays everything
    expect(find((cold.ui as any).windows[0].kids, (x) => x.type === 'label').text).toBe('Hi 3')
  }, 60000)
  it('streamlit runs again after a click', async () => {
    const code = `import streamlit as st
st.title("My app")
if "n" not in st.session_state:
    st.session_state.n = 0
name = st.text_input("Name", "Ana")
age = st.slider("Age", 1, 20, 9)
if st.button("Add"):
    st.session_state.n += 1
a, b = st.columns(2)
a.metric("Count", st.session_state.n)
with b:
    st.write("Hello", name, age)
st.line_chart([1, 5, 2])`
    const a = await ok(code)
    const parts = (a.ui as any).parts, b = parts.find((p: any) => p.type === 'button'), t = parts.find((p: any) => p.type === 'type')
    const r = await ok(code, [{ id: b.id, do: 'click' }, { id: t.id, do: 'set', value: 'Leo' }, { id: b.id, do: 'click' }])
    expect(JSON.stringify(r.ui)).toContain('"text":"2"'); expect(JSON.stringify(r.ui)).toContain('Leo')
  }, 60000)
})
