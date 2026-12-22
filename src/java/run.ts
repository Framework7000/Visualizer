// Runs Java by translating it, then points every step back at the Java line.
import { run } from '../lang/interpreter'
import { Frame, RunResult, TreeNode } from '../lang/types'
import { JavaError, translate, Translation } from './translate'

function mapFrames(frames: Frame[], t: Translation): Frame[] {
  return frames.filter((f) => f.kind === 'done' || f.kind === 'start' || (t.map[f.line - 1] ?? 0) > 0).map((f) => ({
    ...f,
    vars: Object.fromEntries(Object.entries(f.vars).map(([k, v]) => [javaName(k), v])),
    changed: f.changed?.map(javaName),
    decimals: f.decimals?.map(javaName),
    accesses: f.accesses.map((a) => ({ ...a, name: javaName(a.name) })),
    line: f.line ? t.map[f.line - 1] ?? 0 : 0,
    check: f.check && { ...f.check, text: words(f.check.text) },
    note: f.note.replace(/\b([A-Za-z]\w*)_(?!\w)/g, '$1').replace(/\bself\b/g, 'this').replace(/^Learn a new command: (\w+)\(\)/, 'Learn a new method: $1()').replace(/ with str\( \)/, ''),
  }))
}
// Names that Python keeps for itself get a _ while running.
const javaName = (n: string) => (n === 'self' ? 'this' : n.replace(/(\w)_$/, '$1'))
const words = (s: string) => s.replace(/"[^"]*"|\b(?:True|False|None|and|or)\b|\bnot /g, (w) => ({ True: 'true', False: 'false', None: 'null', and: '&&', or: '||', 'not ': '!' })[w] ?? w)

export interface JavaResult extends RunResult { translation: Translation | null }

export function runJava(source: string, record = true, maxSteps?: number): JavaResult {
  const none: JavaResult = { frames: [], tree: [], output: [], error: null, errorLine: null, unsupported: false, truncated: false, probes: [], translation: null }
  let t: Translation
  try {
    t = translate(source)
  } catch (e) {
    if (e instanceof JavaError) return { ...none, error: e.message, errorLine: e.line }
    return { ...none, error: 'I could not read this Java program.' }
  }
  if (t.full) return { ...none, unsupported: true, translation: t }
  const r = run(t.python, { java: true, record, maxSteps })
  return { ...r, ...point(r, t), translation: t, errorLine: r.errorLine ? t.map[r.errorLine - 1] || null : null }
}

// Steps on lines we added ourselves are dropped, which shifts the numbers in the call tree.
export function point(r: { frames: Frame[]; tree: TreeNode[] }, t: Translation): { frames: Frame[]; tree: TreeNode[] } {
  let n = 0
  const place = r.frames.map((f) => (f.kind === 'done' || f.kind === 'start' || (t.map[f.line - 1] ?? 0) > 0 ? n++ : Math.max(0, n - 1)))
  return {
    frames: mapFrames(r.frames, t),
    tree: r.tree.map((x) => ({ ...x, born: place[x.born] ?? x.born, dead: x.dead < 0 ? -1 : place[x.dead] ?? n - 1 })),
  }
}
