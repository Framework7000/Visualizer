import { execFileSync } from 'node:child_process'
import { describe, expect, it } from 'vitest'
import { CHALLENGES } from '../src/challenges/data'
import { grade } from '../src/challenges/grade'
import { EXAMPLES } from '../src/lang/examples'
import { run } from '../src/lang/interpreter'

const out = (code: string) => {
  const r = run(code)
  expect(r.error).toBeNull()
  return r.output.join('\n')
}

// The same program must print the same thing as real Python.
function python(code: string): string | null {
  try {
    return execFileSync('python3', ['-I', '-c', code], { encoding: 'utf8' }).replace(/\n$/, '')
  } catch (e) {
    if ((e as { code?: string }).code === 'ENOENT') return null // Python is not installed here
    throw e
  }
}

const PROGRAMS: Record<string, string> = {
  'functions, defaults and recursion': `def power(base, exp=2):\n    result = 1\n    for _ in range(exp):\n        result *= base\n    return result\nprint(power(3), power(2, 5), power(exp=3, base=4))\ndef fib(n):\n    return n if n < 2 else fib(n - 1) + fib(n - 2)\nprint([fib(i) for i in range(10)])`,
  'global and local variables': `score = 1\ndef add():\n    global score\n    score += 5\ndef local():\n    score = 99\n    return score\nadd()\nprint(local(), score)`,
  'operators': `print(-7 % 3, -7 // 2, 2 ** 10, 2 ** 3 ** 2, -2 ** 2, 7 // 2 * 2 + 7 % 2)\nprint(1 < 2 < 3, 1 < 3 < 2, not True or True, 3 in [1, 2, 3], "z" not in "abc")\nprint(None is None, 5 and 0, 0 or "x", True + True)`,
  'text': `s = "Hello World"\nprint(s.upper(), s.lower(), s[::-1], s[0:5], s[-3:], len(s), s.count("l"), s.find("z"))\nprint("-".join(["a", "b"]), "a,b,c".split(","), "x" * 3, "  hi ".strip() + "!", s.replace("l", "L"))\nprint("it's", ["it's", 'a"b'], "abc".isalpha(), "12".isdigit(), s.title())`,
  'f-strings': `name = "Ana"\npi = 3.14159\nprint(f"{name} has {2 + 3} cats, {pi:.2f} {{ok}} {name:>5}|{name:<5}|{name:^7}| {1234567:,} {7:03d} {0.256:.1%}")\nd = {"k": 1}\nprint(f"{d['k']} {[1, 2][0]}")`,
  'lists': `a = [3, 1, 2]\na.append(5)\na.insert(1, 9)\na.sort()\nprint(a, a.pop(), a.pop(0), a, a.index(3), a[-1], a[1:], a[::2])\na.extend([1, 1])\na.remove(1)\na.reverse()\nprint(a, sorted(a, reverse=True), sum(a), min(a), max(a), a.count(1))\nb = a\nb.append(0)\nprint(len(a), a == b, [1, 2] + [3], [0] * 3)`,
  'nested lists': `grid = [[1, 2], [3, 4]]\ngrid[1][0] = 9\nfor row in grid:\n    for cell in row:\n        print(cell, end=" ")\n    print()\nprint(grid)`,
  'dictionaries': `d = {"a": 1, 2: "b"}\nd["c"] = [1]\nd["c"].append(2)\nprint(d, len(d), "a" in d, d.get("z"), d.get("z", 0))\nfor k, v in d.items():\n    print(k, v)\ndel d["a"]\nprint(list(d.keys()), list(d.values()))`,
  'tuples and unpacking': `a, b = 1, 2\na, b = b, a\nprint(a, b, (1,), (1, 2))\nfor i, x in enumerate(["p", "q"], 1):\n    print(i, x)\nprint(list(zip([1, 2], "ab")))\ndef both():\n    return 1, 2\nx, y = both()\nprint(x + y, both())`,
  'print options': `print("a", "b", sep="-", end="!\\n")\nprint("x", end="")\nprint("y")\nprint()\nprint(True, None, 1.5)`,
  'loops': `n = 0\nwhile True:\n    n += 1\n    if n == 3:\n        continue\n    if n > 5:\n        break\n    print(n)\nfor i in range(10, 0, -3): print(i)`,
  'multi-line brackets': `nums = [\n    1,\n    2,  # two\n]\nprint(\n    sum(nums),\n    max(nums)\n)`,
  'list shortcuts': `print([x * x for x in range(6) if x % 2 == 0], sum(x for x in range(5)), any([0, 1]), all([]))`,
  'whole decimals': `print(8 / 2, 2.0 * 3, 5 // 2.0, 7.0 % 2, 2 ** -1, 4 ** 0.5, -(6 / 3), abs(-4.0), round(4.4), round(4.04, 1), float(3), int(4.0))\nimport math\nprint(math.sqrt(16), math.floor(2.0), sum([1.0, 2.0]), max(1.0, 0.5), max([2, 3]), min([4.0, 9.0]))\na = [1.0, 2.0]\na.append(6 / 2)\nprint(a, a[0], a.pop(), a[::-1], a + [4.0], sorted(a), [x * 2 for x in a], [x // 1 for x in [3, 4]])\nd = {"k": 10 / 5}\nd["z"] = 1.0\nprint(d, d["k"], d.get("z"), list(d.values()))\ndef half(n):\n    return n / 2\nx = half(8)\ny = half(4.0) + 1\ntotal = 0\nfor v in [1.0, 2.0]:\n    total += v\nn = 10\nn /= 5\nprint(x, y, total, n, str(x) + "!", f"{x} {y:.1f} {x:>6}", 3 if x else 4, x or 1)\np, q = 1.0, 2.0\np, q = q, p\nprint(p, q, 1000.0)\nn = 5\nprint(n, 3.0 == 3, 2.5 + 0.5, 10 / 4 * 2)`,
  'bit operators': `print(12 & 10, 12 | 10, 12 ^ 10, 1 << 5, 200 >> 3, 6 & 3 == 3, 1 | 2 ^ 3 & 4 << 1, True & False, -5 & 255)`,
  'long decimals': `print(0.1 + 0.2, 1 / 3, [2 / 3], 1.1 * 1.1)\nprint(str(0.1 * 3))`,
  'rounding': `print(round(2.5), round(3.5), round(3.14159, 2), int(7.9), int("42"), abs(-3), 0.1 * 3 > 0.3)`,
}

describe('engine matches real Python', () => {
  for (const [name, code] of Object.entries(PROGRAMS)) {
    it(name, () => {
      const real = python(code)
      if (real !== null) expect(out(code)).toBe(real)
    })
  }
  for (const c of CHALLENGES.filter((c) => c.track !== 'Turtle Art')) {
    it(`solution: ${c.title}`, () => {
      const real = python(c.solution)
      if (real !== null) expect(out(c.solution)).toBe(real)
    })
  }
})

describe('challenges', () => {
  for (const c of CHALLENGES) {
    it(`${c.title}: solution passes, starter does not`, () => {
      expect(grade(c, c.solution)).toMatchObject({ passed: true })
      expect(grade(c, c.starter).passed).toBe(false)
    })
  }
  it('typing in the answer by hand does not pass', () => {
    const pizza = CHALLENGES.find((c) => c.id === 'pizza')!
    expect(grade(pizza, 'pizzas = 3\nslices = 8\nprint(24)').passed).toBe(false)
  })
  it('accepts a drawing turned the other way', () => {
    const square = CHALLENGES.find((c) => c.id === 'square')!
    expect(grade(square, 'left(30)\nfor i in range(4):\n    forward(40)\n    forward(40)\n    left(90)').passed).toBe(true)
  })
})

describe('safety and messages', () => {
  it('examples all run', () => EXAMPLES.forEach((e) => out(e.code)))
  it('stops endless loops and endless recursion', () => {
    expect(run('while True:\n    x = 1').error).toMatch(/never stops/)
    expect(run('def f():\n    f()\nf()').error).toMatch(/never stops/)
  })
  it('keeps running when there are too many steps to show', () => {
    const r = run('t = 0\nfor i in range(3000):\n    t += i\nprint(t)')
    expect(r.truncated).toBe(true)
    expect(r.output).toEqual(['4498500'])
  })
  it('hands advanced Python to the full engine, but not typing mistakes', () => {
    for (const code of ['class A:\n    pass', 'import numpy', 'x = input()', 'f = lambda x: x', 'try:\n    x = 1\nexcept:\n    pass', 'x = {1, 2}']) {
      expect(run(code)).toMatchObject({ unsupported: true })
    }
    for (const code of ['if x = 3:\n    pass', 'print("hi)', 'for i in range(3)\n    print(i)', 'print(nam)']) {
      expect(run(code)).toMatchObject({ unsupported: false })
      expect(run(code).error).toBeTruthy()
    }
  })
  it('fills in real values when it checks a rule', () => {
    const r = run('nums = [8, 1]\nj = 0\nif nums[j] > nums[j + 1]:\n    print("swap")')
    expect(r.frames.find((f) => f.check)?.check).toEqual({ text: '8 > 1', ok: true })
  })
})
