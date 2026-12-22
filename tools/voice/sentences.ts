// Lists every sentence the built-in programs say: npx vite-node tools/voice/sentences.ts out.json
// PYODIDE_DIR=/path/to/pyodide also covers lessons that need the full Python engine.
import { writeFileSync } from 'node:fs'
import { CHALLENGES } from '../../src/challenges/data'
import { runJava, point } from '../../src/java/run'
import { EXAMPLES } from '../../src/lang/examples'
import { run } from '../../src/lang/interpreter'
import { Frame } from '../../src/lang/types'
import { COURSES } from '../../src/lessons/data'
import { PLAIN, spoken } from '../../src/lib/spoken'
import { PY_EXAMPLES } from '../../src/python/examples'
import { runPython } from '../../src/python/pyodideRunner'

const dir = process.env.PYODIDE_DIR
if (dir) {
  const { loadPyodide } = await import(/* @vite-ignore */ `${dir}/pyodide.mjs`)
  Object.assign(globalThis, { loadPyodide: () => loadPyodide({ indexURL: dir }), prompt: () => 'Maya' })
}
const packs: Record<string, string[]> = {}
const add = (id: string, frames: Frame[]) => { packs[id] = [...new Set([...(packs[id] ?? []), ...frames.map(spoken)])] }

const programs = [
  ...EXAMPLES.map((e) => ({ id: 'starters', code: e.code, java: false })),
  ...COURSES.flatMap((c) => c.lessons.map((l) => ({ id: `course-${c.id}`, code: l.code, java: l.lang === 'java' }))),
  ...CHALLENGES.flatMap((c) => [c.starter, c.solution].map((code) => ({ id: `challenge-${c.track.toLowerCase().replace(' ', '-')}`, code, java: false }))),
]
for (const p of programs) {
  const times = /random/i.test(p.code) ? 60 : 1 // dice need many rolls to hear every number
  for (let i = 0; i < times; i++) {
    const j = p.java ? runJava(p.code) : null
    const r = j ?? run(p.code)
    if (!r.unsupported) { add(p.id, r.frames); continue }
    if (!dir) { console.log('needs Pyodide:', p.id); break }
    const raw = await runPython(j?.translation?.python ?? p.code)
    add(p.id, j?.translation ? point(raw, j.translation).frames : raw.frames)
  }
}
if (dir) for (const e of PY_EXAMPLES) { try { const r = await runPython(e.code); if (!r.error) add('python', r.frames); else console.log('skipped', e.id, String(r.error).slice(0, 80)) } catch (x) { console.log('skipped', e.id, String(x).slice(0, 80)) } }
// Learners' own code: common names and numbers, and one plain sentence for everything else.
const say = (note: string) => spoken({ note })
const own: string[] = [...Object.values(PLAIN)]
for (let v = 0; v <= 20; v++) {
  for (const n of ['i', 'j', 'n', 'x']) own.push(say(`Round 1: ${n} is ${v}`))
  for (const n of ['x', 'n', 'score', 'count', 'total']) own.push(say(`Put ${v} into ${n}`))
  if (v < 10) for (const n of ['x', 'n', 'score', 'count', 'total']) own.push(say(`${n} goes from ${v} to ${v + 1}`))
  own.push(say(`Print “${v}”`))
}
packs.own = [...new Set(own)]
writeFileSync(process.argv[2] ?? 'sentences.json', JSON.stringify(packs))
const all = new Set(Object.values(packs).flat())
console.log(Object.keys(packs).length, 'programs', all.size, 'sentences', [...all].join('').length, 'letters')
process.exit(0)
