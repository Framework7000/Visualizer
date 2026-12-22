import { execFileSync } from 'node:child_process'
import { describe, expect, it } from 'vitest'
import { run } from '../src/lang/interpreter'
import { COURSES, LESSONS } from '../src/lessons/data'

describe('lessons', () => {
  it('have unique ids', () => expect(new Set(LESSONS.map((l) => l.id)).size).toBe(LESSONS.length))
  for (const c of COURSES) for (const l of c.lessons.filter((x) => x.lang !== 'java')) {
    it(`${c.name}: ${l.title}`, () => {
      const r = run(l.code)
      if (r.unsupported) { console.log('PYTHON ENGINE', l.id, r.error); return }
      expect(r.error).toBeNull()
      expect(r.frames.length).toBeGreaterThan(3)
      expect(r.truncated).toBe(false)
      if (/random|forward\(/.test(l.code)) return
      expect(r.output.join('\n').trimEnd()).toBe(execFileSync('python3', ['-I', '-c', l.code], { encoding: 'utf8' }).trimEnd())
    })
  }
})
