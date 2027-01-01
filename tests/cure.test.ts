// The lightning button on mistakes that only show when the program runs.
import { beforeAll, describe, expect, it } from 'vitest'
import { run } from '../src/lang/interpreter'
import { fixCode, fixLive, whatChanged } from '../src/lib/fix'
import { tryPython, runPython } from '../src/python/pyodideRunner'

const dir = process.env.PYODIDE_DIR
const wake = async () => {
  const { loadPyodide } = await import(/* @vite-ignore */ `${dir}/pyodide.mjs`)
  Object.assign(globalThis, { loadPyodide: () => loadPyodide({ indexURL: dir }), fetch })
}
const easy = (c: string) => { const r = run(c, { record: false, maxSteps: 20000 }); return { error: r.error, line: r.errorLine, unsupported: r.unsupported } }
const real = async (c: string) => { const r = await tryPython(c); return { error: r?.text ?? null, line: r?.line ?? null } }
const stars = `stars = 0
for i in range(1, 6):
    stars = stars + i
    print("Step", i, "-> Total stars:", stars)
print("Final star count:", stars)
forward(50)
while score > 0:
    score -= 1
    right(90)
    if score > 5:
        print("Big")
    else:
        print("Small")`
const cases: [string, string, string?][] = [
  ['a name with no value', stars, stars.replace('while score', 'score = 10\nwhile score')],
  ['a library that is not imported', 'print(random.randint(1, 6))', 'import random\nprint(random.randint(1, 6))'],
  ['a tool that is not imported', 'print(sqrt(16))'],
  ['np without import', 'x = math.floor(3.7)\nprint(x)', 'import math\nx = math.floor(3.7)\nprint(x)'],
  ['a name spelled in two ways, twice', 'score = 5\nprint(scroe)\nprint(scroe + 1)', 'score = 5\nprint(score)\nprint(score + 1)'],
  ['words without quotes', 'print(hello)', 'print("hello")'],
  ['a function that does not exist', 'jump(3)\nprint("done")'],
  ['a number from input', 'age = input("Age? ")\nif age > 10:\n    print("big")', 'age = int(input("Age? "))\nif age > 10:\n    print("big")'],
  ['going through a number', 'for i in 5:\n    print(i)', 'for i in range(5):\n    print(i)'],
  ['dividing by zero', 'a = 10\nprint(a / 0)', 'a = 10\nprint(a / 1)'],
  ['one step too far in a list', 'nums = [1, 2, 3]\nfor i in range(4):\n    print(nums[i])', 'nums = [1, 2, 3]\nfor i in range(len(nums)):\n    print(nums[i])'],
  ['a place that is not there', 'nums = [1, 2, 3]\nprint(nums[7])', 'nums = [1, 2, 3]\nprint(nums[-1])'],
  ['a key that is not there', 'ages = {"Ana": 9}\nprint(ages["Leo"])', 'ages = {"Ana": 9}\nprint(ages.get("Leo", 0))'],
  ['push instead of append', 'a = [1]\na.push(2)\nprint(a)', 'a = [1]\na.append(2)\nprint(a)'],
  ['length like in other languages', 'a = "hello"\nprint(a.length)', 'a = "hello"\nprint(len(a))'],
  ['a loop that never ends', 'n = 5\nwhile n > 0:\n    x = n', 'n = 5\nwhile n > 0:\n    x = n\n    n -= 1'],
  ['a score changed inside a function', 'score = 0\ndef win():\n    score += 1\nwin()\nprint(score)', 'score = 0\ndef win():\n    global score\n    score += 1\nwin()\nprint(score)'],
  ['a function without its input', 'def greet(name):\n    print("Hi", name)\ngreet()', 'def greet(name):\n    print("Hi", name)\ngreet("Sam")'],
  ['too many inputs', 'def greet(name):\n    print("Hi", name)\ngreet("Ana", 3)', 'def greet(name):\n    print("Hi", name)\ngreet("Ana")'],
  ['text plus number', 'a = 3\nprint("I have " + a)', 'a = 3\nprint("I have " + str(a))'],
  ['a line nothing can save', 'print("a")\n$$ !! 4x ((\nprint("b")'],
]
describe.skipIf(!dir)('the bolt with real Python', () => {
  beforeAll(wake, 60000)
  it.each(cases)('%s', async (_, broken, wanted) => {
    expect((await real(broken)).error).toBeTruthy()
    const done = await fixLive(broken, real)
    expect(done, 'a repair').toBeTruthy()
    expect((await real(done!.code)).error).toBeNull()
    if (wanted) expect(done!.code).toBe(wanted)
    expect(whatChanged(broken, done!.code)).toMatch(/line|lines|Line/)
  }, 30000)
})
describe('the bolt with the easy engine', () => {
  it('gives score a value above the loop', () => {
    const done = fixCode(stars, easy)!
    expect(done.code).toContain('score = 10\nwhile score > 0:')
    expect(easy(done.code).error).toBeNull()
    expect(whatChanged(stars, done.code)).toBe('Added on line 7: score = 10')
  })
})
describe.skipIf(!dir)('every wrong line is found', () => {
  beforeAll(wake, 60000)
  it('two missing names are two wrong lines', async () => {
    const r = await runPython('print(aa)\nprint("fine")\nprint(bb + aa)')
    expect(r.wrong.map((w) => w.line)).toEqual([1, 3])
  }, 30000)
  it('forward and right work without an import, score does not', async () => {
    const r = await runPython(stars)
    expect(r.error).toBe("NameError: name 'score' is not defined")
    expect(r.errorLine).toBe(7)
    expect(r.wrong.map((w) => w.line)).toEqual([7])
  }, 30000)
})
