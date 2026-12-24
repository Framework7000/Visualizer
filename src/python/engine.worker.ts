import { boot, checkIn, runIn, tryIn } from './engine'

type Ask = { id: number; do: 'start' | 'run' | 'check' | 'try'; base: string; code: string; answers: string[]; seed: number }
const post = (m: object) => (self as unknown as Worker).postMessage(m)

let line: Promise<void> = Promise.resolve() // one at a time
self.onmessage = (e: MessageEvent<Ask>) => {
  const m = e.data
  line = line.then(async () => {
    const say = (what: string) => post({ id: m.id, say: what })
    try {
      const py = await boot(m.base, say)
      post({ id: m.id, awake: true })
      const done = m.do === 'run' ? await runIn(py, m.code, m.answers, m.seed, say) : m.do === 'check' ? checkIn(py, m.code) : m.do === 'try' ? await tryIn(py, m.code) : ''
      post({ id: m.id, done })
    } catch (err) {
      post({ id: m.id, failed: err instanceof Error ? err.message : String(err) })
    }
  })
}
