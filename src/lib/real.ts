// Runs a program in real Python. Java is translated first and its steps are pointed back at the Java lines.
import { point, runJava } from '../java/run'
import { Frame, TreeNode } from '../lang/types'
import type { Press } from '../python/ui'
import type { Brought } from './drive'

export interface Ran { frames: Frame[]; tree: TreeNode[]; images: string[]; error: string | null; errorLine: number | null; errorAt?: [string, number]; ask: boolean; waits?: boolean; play?: boolean; output: string; broken?: boolean; wrong: number[] }
export interface How { answers?: string[]; seed?: number; presses?: Press[]; extra?: Brought[]; onStatus?: (s: string) => void }

export async function runReal(text: string, isJava: boolean, o: How = {}): Promise<Ran> {
  const { runPython } = await import('../python/pyodideRunner')
  const java = isJava ? runJava(text).translation : null
  const raw = await runPython(java?.python ?? text, o)
  const r = java ? { ...raw, ...point(raw, java), errorLine: raw.errorLine ? java.map[raw.errorLine - 1] || null : null } : raw
  return { frames: r.frames, tree: r.tree, images: r.images, error: r.error, errorLine: r.errorLine, errorAt: raw.errorAt, ask: r.ask !== null, waits: raw.waits, play: raw.play, output: raw.output, broken: raw.broken, wrong: java ? [] : raw.wrong.flatMap((w) => w.line ?? []) }
}
