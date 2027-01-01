import { existsSync, readFileSync, statSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { run } from '../src/lang/interpreter'
import { runJava } from '../src/java/run'
import { LESSONS } from '../src/lessons/data'
import { PLAIN, spoken } from '../src/lib/spoken'

const say = (note: string, text?: string, ok = true) => spoken({ note, check: text ? { text, ok } : undefined })
describe('what the voice says', () => {
  it.each([
    ['Put 5 into n', 'Put five into n.'],
    ['total goes from 15 to 21', 'Total goes from fifteen to twenty-one.'],
    ['x = 6 // 2 = 3', 'Six divided by two makes three. That is x.'],
    ['Print “Best: 44”', 'Print: Best, forty-four.'],
    ['Give back 1.25', 'Give back one point two five.'],
    ['Put [1, 2] into high_scores', 'High scores is a list.'],
    ['Jump into fib(4)', 'Call fib with four.'],
    ['Round 3: letter is "S"', 'Letter is S.'],
    ['Turn left -120°', 'Turn left minus one hundred twenty degrees.'],
  ])('%s', (note, out) => expect(say(note)).toBe(out))
  it('asks and answers checks', () => {
    expect(say('True! Do the lines inside', '84 >= 80')).toBe('Is eighty-four at least eighty? Yes.')
    expect(say('No, so the loop stops', '5 <= 4', false)).toBe('Is five at most four? No, so the loop stops.')
  })
  it('never reads out symbols', () => {
    for (const l of LESSONS) for (const f of (l.lang === 'java' ? runJava(l.code) : run(l.code)).frames) expect(spoken(f)).not.toMatch(/[[\]{}<>=_\\|~`@#^&*+/%]|undefined|NaN/)
  })
  it.skipIf(!existsSync('public/voice/index.json'))('has a recording for every lesson sentence', () => {
    const rows: { text: string; pack: string; at: number; size: number }[] = JSON.parse(readFileSync('public/voice/index.json', 'utf8'))
    const known = new Set(rows.map((r) => r.text))
    for (const t of Object.values(PLAIN)) expect(known).toContain(t)
    const missing = LESSONS.filter((l) => !/random/i.test(l.code)).flatMap((l) => (l.lang === 'java' ? runJava(l.code) : run(l.code)).frames.map(spoken)).filter((t) => !known.has(t))
    expect(missing).toEqual([])
    for (const r of rows) expect(r.at + r.size).toBeLessThanOrEqual(statSync(`public/voice/${r.pack}.mp3`).size)
  })
})
