import { boot, bring, Carried, checkIn, liveIn, pressIn, Pyodide, quietIn, runIn, tryIn, warmIn } from './engine'

type Ask = { id: number; do: 'start' | 'run' | 'check' | 'try' | 'warm' | 'take' | 'live' | 'press' | 'quiet'; base: string; code: string; answers: string[]; seed: number; presses?: unknown[]; press?: unknown; files?: Carried[] }
const post = (m: object) => (self as unknown as Worker).postMessage(m)

let line: Promise<void> = Promise.resolve() // one at a time
let awake: Pyodide | null = null
self.onmessage = (e: MessageEvent<Ask>) => {
  const m = e.data
  if (m.do === 'press') { if (awake) pressIn(awake, m.press); return }
  if (m.do !== 'live' && awake) quietIn(awake) // whatever was being played stops for the next program
  if (m.do === 'quiet') return
  line = line.then(async () => {
    const say = (what: string) => post({ id: m.id, say: what })
    try {
      const py = awake = await boot(m.base, say)
      if (m.files) await bring(py, m.files)
      const begin = () => post({ id: m.id, awake: true }) // the clock starts when the program does, not while libraries load
      const done = m.do === 'run' ? await runIn(py, m.code, m.answers, m.seed, say, m.presses, begin)
        : m.do === 'live' ? await liveIn(py, m.code, m.answers, m.seed, (s) => post({ id: m.id, live: s }))
        : m.do === 'take' ? (begin(), py.FS.readFile(`/content/${m.code}`)) : m.do === 'warm' ? await warmIn(py, m.code) : m.do === 'check' ? (begin(), checkIn(py, m.code)) : m.do === 'try' ? await tryIn(py, m.code, begin) : (begin(), '')
      post({ id: m.id, done })
    } catch (err) {
      post({ id: m.id, failed: err instanceof Error ? err.message : String(err) })
    }
  })
}
