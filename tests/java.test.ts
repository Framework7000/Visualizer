import { execFileSync } from 'node:child_process'
import { describe, expect, it } from 'vitest'
import { CSA, UIL_JAVA } from '../src/java/lessons'
import { runJava } from '../src/java/run'
import expected from './java/expected.json'
import { PROGRAMS } from './java/programs'

const tidy = (s: string) => s.replace(/[ \t]+$/gm, '').trimEnd()
const all: Record<string, string> = { ...PROGRAMS, ...Object.fromEntries([...CSA, ...UIL_JAVA].map((l) => [l.id, l.code])) }

// expected.json was made by the real Java compiler (tests/java/record.ts).
describe('Java matches real Java', () => {
  for (const [name, code] of Object.entries(all)) {
    it(name, () => {
      const r = runJava(code)
      expect(r.error).toBeNull()
      if (code.includes('Math.random')) return
      // Programs with classes run in full Python, as they do in the browser.
      const out = r.unsupported ? execFileSync('python3', ['-I', '-c', r.translation!.python], { encoding: 'utf8' }) : r.output.join('\n')
      expect(tidy(out)).toBe(tidy((expected as Record<string, string>)[name]))
      if (!r.unsupported) expect(r.frames.every((f) => f.line >= 0 && f.line <= code.split('\n').length)).toBe(true)
    })
  }
})

const inMain = (s: string) => `public class Main {\n    public static void main(String[] args) {\n${s}\n    }\n}`
const MISTAKES: [string, string, number, RegExp][] = [
  ['missing semicolon', 'int a = 5\nint b = 6;', 3, /;/],
  ['wrong type', 'int a = 2.5;', 3, /decimal/i],
  ['text into int', 'int a = "5";', 3, /int.*String/],
  ['unknown name', 'int a = 1;\na = c + 1;', 4, /"c"/],
  ['= in an if', 'int a = 1;\nif (a = 2) { }', 4, /==/],
  ['== on text', 'String s = "a";\nboolean b = s == "a";', 4, /equals/],
  ['declared twice', 'int a = 1;\nint a = 2;', 4, /already/],
  ['unclosed text', 'String s = "abc;', 3, /quote/],
  ['HashMap order', 'java.util.HashMap x = null;', 3, /./],
  ['off the end', 'int[] a = {1, 2};\nSystem.out.println(a[2]);', 4, /outside/],
  ['negative position', 'int[] a = {1, 2};\nint i = -1;\nSystem.out.println(a[i]);', 5, /outside/],
  ['divide by zero', 'int z = 0;\nSystem.out.println(5 / z);', 4, /zero/],
  ['endless loop', 'while (true) { }', 3, /never stops/],
]
describe('Java mistakes get a clear message on the right line', () => {
  for (const [name, code, line, words] of MISTAKES) {
    it(name, () => {
      const r = runJava(inMain(code))
      expect(r.error).toMatch(words)
      expect(r.errorLine).toBe(line)
    })
  }
  it('missing main', () => expect(runJava('public class Main { }').error).toMatch(/main/))
  it('missing brace', () => expect(runJava('public class Main {\n    public static void main(String[] args) {\n        int a = 1;\n    }').error).toMatch(/}/))
  it('never crashes on half-typed code', () => {
    const code = CSA.map((l) => l.code).concat(Object.values(PROGRAMS)).join('\n')
    for (let i = 0; i < code.length; i += 97) {
      const r = runJava(code.slice(0, i), false)
      expect(r.error ?? '').not.toMatch(/could not read/)
    }
  })
})
