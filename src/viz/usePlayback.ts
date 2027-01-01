// Plays a list of frames like a video. When the voice is on, each step waits
// for its sentence to finish, so the words always match the picture.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { fireConfetti } from '../lib/confetti'
import { soundSynth } from '../lib/audio'
import { hush, say, warmUp } from '../lib/voice'
import { Frame } from '../lang/types'

const VOICE_KEY = 'gradenext:voice'

export interface Playback {
  index: number
  playing: boolean
  speed: number
  voice: boolean
  stepMs: number
  seek: (i: number) => void
  step: (by: number) => void
  toggle: () => void
  play: (from?: number) => void
  reset: () => void
  setSpeed: (s: number) => void
  setVoice: (v: boolean) => void
}

export function usePlayback(frames: Frame[], celebrate = true): Playback {
  const [index, setIndex] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(1)
  const [voice, setVoiceState] = useState(() => {
    try { return localStorage.getItem(VOICE_KEY) !== 'off' } catch { return true }
  })
  const last = Math.max(frames.length - 1, 0)
  const at = Math.min(index, last)
  // Long programs: the plain steps, and lines that were explained before, go by quickly and without words.
  const quick = useMemo(() => {
    const seen = new Map<number, number>()
    const long = frames.length > 40
    const again = frames.map((f) => {
      const n = seen.get(f.line) ?? 0
      seen.set(f.line, n + 1)
      return f.line > 0 && (!!f.curve || (long && (n >= 2 || (n >= 1 && f.kind !== 'print') || /^(assign|update|return)$/.test(f.kind))))
    })
    return { again, many: again.filter(Boolean).length }
  }, [frames])
  const fast = !!quick.again[at]
  const stepMs = fast ? Math.max(90, Math.min(360, 20000 / quick.many) / speed) : 850 / speed
  const voiceRef = useRef(voice)
  voiceRef.current = voice
  const framesRef = useRef(frames)
  framesRef.current = frames
  const atRef = useRef(at)
  atRef.current = at
  const lastRef = useRef(last)
  lastRef.current = last

  useEffect(() => {
    if (!playing) return
    if (at >= last) {
      setPlaying(false)
      if (last > 0 && frames[last].ask !== undefined) {
        if (voice && speed <= 1) say(frames[last], () => {})
      } else if (last > 0) {
        if (celebrate) soundSynth.playDone()
        if (voice && speed <= 1) window.setTimeout(() => say(frames[last], () => {}), 350)
        if (celebrate) fireConfetti()
      }
      return
    }
    let done = false
    const next = () => {
      if (done) return
      done = true
      setIndex(at + 1)
      if (!fast) soundSynth.playStep()
    }
    if (!voice || speed > 1 || fast) {
      const t = window.setTimeout(next, at === 0 ? 250 : stepMs)
      return () => { done = true; window.clearTimeout(t) }
    }
    const note = frames[at].note
    const started = Date.now()
    let gap = 0
    // A short breath between sentences; longer at half speed.
    say(frames[at], () => {
      gap = window.setTimeout(next, Math.max(speed < 1 ? 700 : 220, stepMs - (Date.now() - started)))
    })
    warmUp(frames.slice(at + 1, at + 5).filter((_, i) => !quick.again[at + 1 + i]))
    const failsafe = window.setTimeout(next, 5000 + note.length * 150)
    return () => {
      done = true
      window.clearTimeout(gap)
      window.clearTimeout(failsafe)
      hush()
    }
  }, [playing, at, last, stepMs, speed, voice, frames, celebrate, fast, quick])

  const seek = useCallback((i: number) => {
    hush()
    setPlaying(false)
    setIndex(Math.min(Math.max(i, 0), lastRef.current))
  }, [])
  const step = useCallback((by: number) => {
    setPlaying(false)
    const to = Math.min(Math.max(atRef.current + by, 0), lastRef.current)
    setIndex(to)
    // Stepping by hand reads that step out too.
    if (voiceRef.current && to !== atRef.current) window.setTimeout(() => say(framesRef.current[to], () => {}))
  }, [])
  const play = useCallback((from = 0) => {
    if (voiceRef.current) warmUp()
    setIndex(from)
    setPlaying(true)
  }, [])
  const reset = useCallback(() => {
    setIndex(0)
    setPlaying(false)
  }, [])
  const toggle = useCallback(() => {
    if (voiceRef.current && !playing) warmUp()
    if (!playing && at >= last) setIndex(0)
    setPlaying(!playing)
  }, [playing, at, last])
  const setVoice = useCallback((v: boolean) => {
    setVoiceState(v)
    if (v) { warmUp(); setSpeed((s) => Math.min(s, 1)) }
    else hush()
    try { localStorage.setItem(VOICE_KEY, v ? 'on' : 'off') } catch { /* private mode */ }
  }, [])

  // Space = play/pause, arrows = step (not while typing or on a button)
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const el = e.target as HTMLElement
      if (/^(TEXTAREA|INPUT|SELECT|BUTTON|A)$/.test(el.tagName) || el.isContentEditable || e.metaKey || e.ctrlKey || lastRef.current === 0) return
      if (e.key === ' ') toggle()
      else if (e.key === 'ArrowRight') step(1)
      else if (e.key === 'ArrowLeft') step(-1)
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [toggle, step])

  return { index: at, playing, speed, voice, stepMs, seek, step, toggle, play, reset, setSpeed, setVoice }
}
