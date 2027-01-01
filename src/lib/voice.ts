// The teacher's voice. Every sentence of the built-in programs is recorded with
// a natural American voice (public/voice, made by tools/voice). The learner's own
// code uses the same recordings, with a plainer sentence where none fits. Only if
// the recordings cannot be loaded does the browser's own voice speak.
import { Frame } from '../lang/types'
import { plain, spoken } from './spoken'

interface Clip { pack: string; at: number; size: number }
const base = `${import.meta.env.BASE_URL}voice/`
let index: Promise<Map<string, Clip>> | null = null
const packs = new Map<string, Promise<ArrayBuffer>>()
const decoded = new Map<string, Promise<AudioBuffer>>()
let ctx: AudioContext | null = null
let playing: AudioBufferSourceNode | null = null
let turn = 0

function audio(): AudioContext {
  ctx ??= new (window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)()
  if (ctx.state === 'suspended') void ctx.resume()
  return ctx
}
async function load(path: string): Promise<Response> {
  const r = await fetch(base + path)
  if (!r.ok) throw new Error(`voice ${r.status}`)
  return r
}
const getIndex = () => (index ??= load('index.json').then((r) => r.json()).then((rows: (Clip & { text: string })[]) => new Map(rows.map((r) => [r.text, r]))).catch((e) => { index = null; throw e }))
function getPack(name: string): Promise<ArrayBuffer> {
  let p = packs.get(name)
  if (!p) packs.set(name, (p = load(`${name}.mp3`).then((r) => r.arrayBuffer()).catch((e) => { packs.delete(name); throw e })))
  return p
}
const pick = (all: Map<string, Clip>, frame: Frame): [string, Clip] | null => {
  for (const text of [spoken(frame), plain(frame)]) { const c = all.get(text); if (c) return [text, c] }
  return null
}
async function clip(frame: Frame): Promise<AudioBuffer> {
  const found = pick(await getIndex(), frame)
  if (!found) throw new Error('no recording')
  const [text, c] = found
  let p = decoded.get(text)
  if (!p) {
    p = getPack(c.pack).then((b) => audio().decodeAudioData(b.slice(c.at, c.at + c.size)))
    p.catch(() => decoded.delete(text))
    decoded.set(text, p)
    if (decoded.size > 400) decoded.delete(decoded.keys().next().value!)
  }
  return p
}

// Call from a click: browsers only allow sound after one. Then loads what is coming.
export function warmUp(frames: Frame[] = []): void {
  try { audio() } catch { return }
  frames.forEach((f) => { clip(f).catch(() => {}) })
}

export function say(frame: Frame, onEnd: () => void): void {
  const mine = ++turn
  silence()
  clip(frame).then((buffer) => {
    if (mine !== turn) return
    const source = audio().createBufferSource()
    source.buffer = buffer
    source.connect(audio().destination)
    source.onended = () => { if (mine === turn) onEnd() }
    source.start()
    playing = source
  }).catch(() => { if (mine === turn) browserVoice(spoken(frame), () => { if (mine === turn) onEnd() }) })
}

export function hush(): void {
  turn++
  silence()
  try { window.speechSynthesis?.cancel() } catch { /* no speech here */ }
}
function silence(): void {
  if (playing) { playing.onended = null; try { playing.stop() } catch { /* already over */ } playing = null }
}

// Backup only: the most natural American voice this device has.
function browserVoice(text: string, onEnd: () => void): void {
  const speech = window.speechSynthesis
  const voices = speech?.getVoices().filter((v) => /^en[-_]US/i.test(v.lang)) ?? []
  if (!voices.length) return onEnd()
  const score = (v: SpeechSynthesisVoice) => (/natural|neural|premium|enhanced/i.test(v.name) ? 8 : 0) + (/\b(Ava|Jenny|Aria|Emma|Michelle|Allison|Samantha)\b/i.test(v.name) ? 3 : 0) + (/Google US/i.test(v.name) ? 4 : 0) - (/Zira|David|Mark|eSpeak|Albert|Fred|Junior|Ralph|Kathy|Compact/i.test(v.name) ? 5 : 0)
  const u = new SpeechSynthesisUtterance(text)
  u.voice = [...voices].sort((a, b) => score(b) - score(a))[0]
  u.lang = 'en-US'
  u.onend = u.onerror = onEnd
  speech.cancel()
  speech.speak(u)
}
