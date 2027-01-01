// Runs only where a local Pyodide is available: PYODIDE_DIR=/path/to/pyodide npm test
import { beforeAll, describe, expect, it } from 'vitest'
import { runPython } from '../src/python/pyodideRunner'

const dir = process.env.PYODIDE_DIR

describe.skipIf(!dir)('full Python engine', () => {
  beforeAll(async () => {
    const { loadPyodide } = await import(/* @vite-ignore */ `${dir}/pyodide.mjs`)
    Object.assign(globalThis, { loadPyodide: () => loadPyodide({ indexURL: dir }), fetch })
  }, 60000)

  it('pairs each line with what that line did', async () => {
    const r = await runPython('x = 5\nx = x + 1\nif x > 5:\n    print("big", x)\nfor i in [7, 8]:\n    x += i\n')
    expect(r.error).toBeNull()
    expect(r.frames.map((f) => [f.line, f.note, f.vars.x, f.check?.text])).toEqual([
      [1, 'Ready! Press play to watch your code.', undefined, undefined],
      [1, 'Put 5 into x', 5, undefined],
      [2, 'x goes from 5 to 6', 6, undefined],
      [3, 'True! Do the lines inside', 6, '6 > 5'],
      [4, 'Print “big 6”', 6, undefined],
      [5, 'Round 1: i is 7', 6, undefined],
      [6, 'x goes from 6 to 13', 13, undefined],
      [5, 'Round 2: i is 8', 13, undefined],
      [6, 'x goes from 13 to 21', 21, undefined],
      [5, 'No more items, so the loop is done', 21, undefined],
      [0, 'All done!', 21, undefined],
    ])
  })
  it('shows classes, sets, None, try/except, lambda and nested functions', async () => {
    const r = await runPython(`class Dog:\n    def __init__(self, name):\n        self.name = name\n        self.tricks = []\n    def learn(self, t):\n        self.tricks.append(t)\nd = Dog("Rex")\nd.learn("sit")\ns = {3, 1}\nn = None\ntry:\n    1 / 0\nexcept ZeroDivisionError:\n    n = "caught"\nf = lambda v: v * 2\nprint(f(4), sorted(s, key=lambda q: -q))\n`)
    expect(r.error).toBeNull()
    expect(r.output).toBe('8 [3, 1]\n')
    const end = r.frames.at(-1)!.vars
    expect(end.d).toMatchObject({ __kind__: 'dict', typeName: 'Dog', entries: [['name', 'Rex'], ['tricks', ['sit']]] })
    expect(end).toMatchObject({ s: [1, 3], n: 'caught' })
    expect(r.frames.some((f) => f.note.startsWith('Jump into learn('))).toBe(true)
  })
  it('builds the recursion tree', async () => {
    const r = await runPython('def fib(n):\n    if n <= 1:\n        return n\n    return fib(n - 1) + fib(n - 2)\nprint(fib(4))')
    expect(r.tree).toHaveLength(9)
    expect(r.frames.filter((f) => f.note.startsWith('Give back')).at(-1)!.note).toBe('Give back 3')
  })
  it('supports input() and turtle', async () => {
    const r = await runPython('name = input("Name? ")\nimport turtle\nt = turtle.Turtle()\nt.color("red")\nfor _ in range(4):\n    t.forward(50)\n    t.left(90)\nprint("Hi", name)', { answers: ['Maya'] })
    expect(r.error).toBeNull()
    expect(r.output).toBe('Name? Maya\nHi Maya\n')
    expect(r.frames.at(-1)!.turtle!.lines).toHaveLength(4)
    const all = await runPython('from turtle import *\nspeed(0)\nbegin_fill()\ncircle(40)\nend_fill()\ndone()')
    expect(all.error).toBeNull()
    expect(all.frames.at(-1)!.turtle!.fills).toHaveLength(1)
  })
  it('gives short errors with a line number, and stops endless loops', async () => {
    expect(await runPython('x = 1\nprint(y)')).toMatchObject({ error: "NameError: name 'y' is not defined", errorLine: 2 })
    expect(await runPython('x = (1')).toMatchObject({ errorLine: 1 })
    expect((await runPython('while True:\n    x = 1')).error).toMatch(/never stops/)
  }, 30000)
})
