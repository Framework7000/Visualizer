// Regenerates expected.json with the real compiler: npx vite-node tests/java/record.ts
import { execFileSync } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { CSA, UIL_JAVA } from '../../src/java/lessons'
import { PROGRAMS } from './programs'
const all: Record<string, string> = { ...PROGRAMS, ...Object.fromEntries([...CSA, ...UIL_JAVA].map((l) => [l.id, l.code])) }
const out: Record<string, string> = {}
for (const [k, code] of Object.entries(all)) {
  const dir = mkdtempSync(join(tmpdir(), 'java-'))
  writeFileSync(join(dir, 'Main.java'), code)
  try {
    execFileSync('javac', ['-d', dir, join(dir, 'Main.java')], { stdio: ['ignore', 'ignore', 'pipe'] })
    out[k] = execFileSync('java', ['-cp', dir, 'Main'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
  } catch (e) { console.log(k, String((e as { stderr?: Buffer }).stderr)) }
}
writeFileSync('tests/java/expected.json', JSON.stringify(out, null, 1))
console.log(Object.keys(out).length, 'of', Object.keys(all).length)
