// Checks a learner's program against the challenge's solution.

import { formatValue, run } from '../lang/interpreter'
import { tokenizeLine } from '../lang/tokenizer'
import { TurtleLine, Value } from '../lang/types'
import { Challenge } from './data'

export interface TestResult {
  label: string
  ok: boolean
  expected?: string
  got?: string
}

export interface GradeResult {
  passed: boolean
  tests: TestResult[]
  message: string
  errorLine: number | null
}

export function grade(challenge: Challenge, code: string): GradeResult {
  const tests: TestResult[] = []
  const { check } = challenge
  let errorLine: number | null = null

  const attempt = (overrides?: Record<string, Value>, probes?: string[]) => {
    const copy = overrides && (JSON.parse(JSON.stringify(overrides)) as Record<string, Value>)
    const mine = run(code, { record: false, overrides: copy, probes })
    if (mine.error && errorLine === null) errorLine = mine.errorLine
    return mine
  }

  if (check.type === 'output') {
    const cases: (Record<string, Value> | undefined)[] = [undefined, ...(check.cases ?? [])]
    for (const values of cases) {
      const want = run(challenge.solution, { record: false, overrides: values && JSON.parse(JSON.stringify(values)) })
      const mine = attempt(values)
      const expected = tidy(want.output)
      const got = mine.error ?? tidy(mine.output)
      tests.push({
        label: values ? `With ${Object.entries(values).map(([k, v]) => `${k} = ${formatValue(v)}`).join(', ')}` : 'Your program',
        ok: !mine.error && expected === got,
        expected,
        got: got || '(nothing printed)',
      })
    }
  } else if (check.type === 'function') {
    for (const call of check.calls) {
      const want = run(challenge.solution, { record: false, probes: [call] })
      const mine = attempt(undefined, [call])
      const expected = formatValue(want.probes[0])
      const got = mine.error ?? formatValue(mine.probes[0])
      tests.push({ label: call, ok: !mine.error && expected === got, expected, got })
    }
  } else {
    const want = drawing(run(challenge.solution, { record: false }).frames.at(-1)?.turtle?.lines)
    const mine = attempt()
    const lines = drawing(mine.frames.at(-1)?.turtle?.lines)
    tests.push({
      label: 'Your drawing',
      ok: !mine.error && shape(lines) === shape(want),
      expected: `${want.length} lines in the right shape`,
      got: mine.error ?? `${lines.length} line${lines.length === 1 ? '' : 's'}`,
    })
  }

  if (challenge.mustUse) {
    const words = new Set(code.split('\n').flatMap((l) => { try { return tokenizeLine(l).map((t) => t.value) } catch { return [] } }))
    tests.push({ label: 'Uses a loop', ok: challenge.mustUse.some((w) => words.has(w)), expected: 'a for or while loop', got: 'no loop yet' })
  }

  const passed = tests.every((t) => t.ok)
  const right = tests.filter((t) => t.ok).length
  return {
    passed,
    tests,
    errorLine,
    message: passed ? 'All checks passed!' : right > 0 ? `${right} of ${tests.length} checks passed. Almost there!` : 'Not yet. Look at the first check below.',
  }
}

// Ignore spaces at line ends, and 5.0 versus 5.
function tidy(lines: string[]): string {
  return lines.map((l) => l.trimEnd().replace(/\b(\d+)\.0\b/g, '$1')).join('\n').trimEnd()
}

// Joins straight lines that continue each other, so 40 + 40 equals 80.
function drawing(lines: TurtleLine[] = []): TurtleLine[] {
  const out: TurtleLine[] = []
  for (const l of lines) {
    if (Math.hypot(l.x2 - l.x1, l.y2 - l.y1) < 0.1) continue
    const p = out[out.length - 1]
    if (p && Math.hypot(p.x2 - l.x1, p.y2 - l.y1) < 0.1) {
      const [ax, ay, bx, by] = [p.x2 - p.x1, p.y2 - p.y1, l.x2 - l.x1, l.y2 - l.y1]
      const size = Math.hypot(ax, ay) * Math.hypot(bx, by)
      if (Math.abs(ax * by - ay * bx) < 0.02 * size && ax * bx + ay * by > 0) {
        out[out.length - 1] = { ...p, x2: l.x2, y2: l.y2 }
        continue
      }
    }
    out.push(l)
  }
  return out
}

// A fingerprint that stays the same when a drawing is moved, turned or mirrored:
// the line lengths, plus the distances between all the line middles.
function shape(lines: TurtleLine[]): string {
  const mid = lines.map((l) => [(l.x1 + l.x2) / 2, (l.y1 + l.y2) / 2])
  const sizes = lines.map((l) => Math.round(Math.hypot(l.x2 - l.x1, l.y2 - l.y1))).sort((a, b) => a - b)
  const gaps: number[] = []
  mid.forEach((a, i) => mid.slice(i + 1).forEach((b) => gaps.push(Math.round(Math.hypot(a[0] - b[0], a[1] - b[1])))))
  return JSON.stringify([sizes, gaps.sort((a, b) => a - b)])
}
