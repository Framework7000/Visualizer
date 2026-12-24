// Runs many everyday programs and compares what they print with normal Python.
// Needs a local Pyodide: PYODIDE_DIR=/path/to/pyodide npm test
import { execFileSync, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import { runPython } from '../src/python/pyodideRunner'
import { run } from '../src/lang/interpreter'

const dir = process.env.PYODIDE_DIR
const programs = fs.readFileSync(path.join(__dirname, 'programs/python.txt'), 'utf8').split(/^### /m).slice(1).map((t) => [t.slice(0, t.indexOf('\n')), t.slice(t.indexOf('\n') + 1)])
let normal = false
try { execFileSync('python3', ['--version']); normal = true } catch { /* no python here */ }

function real(code: string) {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'cn-'))
  const r = spawnSync('python3', ['-c', code], { cwd, encoding: 'utf8', env: { ...process.env, PYTHONIOENCODING: 'utf-8' } })
  return { out: r.stdout, error: r.status ? r.stderr.trim().split('\n').pop()! : null }
}

describe.skipIf(!dir || !normal)('everyday programs', () => {
  beforeAll(async () => {
    const { loadPyodide } = await import(/* @vite-ignore */ `${dir}/pyodide.mjs`)
    Object.assign(globalThis, { loadPyodide: () => loadPyodide({ indexURL: dir }) })
    await runPython('x = 1')
  }, 60000)
  it.each(programs)('%s', async (_, code) => {
    const want = real(code)
    const got = await runPython(code)
    expect(got.output).toBe(want.out)
    expect(got.error?.split(':')[0] ?? null).toBe(want.error?.split(':')[0] ?? null)
    expect(got.frames.length).toBeGreaterThan(1)
    for (const f of got.frames) { expect(f.line).toBeLessThanOrEqual(code.split('\n').length); expect(f.note).toBeTruthy() }
    // The easy engine must agree, or say that it cannot run this.
    const easy = run(code)
    if (!easy.unsupported && !easy.error) expect(easy.output.join('\n').trimEnd()).toBe(want.out.trimEnd())
  }, 30000)
})
