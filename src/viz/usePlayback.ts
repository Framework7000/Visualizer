// Plays a list of frames like a video. When the voice is on, each step waits
// for its sentence to finish, so the words always match the picture.
import { useCallback, useEffect, useRef, useState } from 'react'
import { fireConfetti } from '../lib/confetti'
import { soundSynth, speakText, stopSpeech } from '../lib/audio'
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
  play: () => void
  reset: () => void
  setSpeed: (s: number) => void
  setVoice: (v: boolean) => void
}

export function usePlayback(frames: Frame[], celebrate = true): Playback {
  const [index, setIndex] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(1)
  const [voice, setVoiceState] = useState(() => {
    try { return localStorage.getItem(VOICE_KEY) === 'on' } catch { return false }
  })
  const last = Math.max(frames.length - 1, 0)
  const at = Math.min(index, last)
  const stepMs = 850 / speed
  const lastRef = useRef(last)
  lastRef.current = last

  useEffect(() => {
    if (!playing) return
    if (at >= last) {
      setPlaying(false)
      if (last > 0) {
        soundSynth.playDone()
        if (celebrate) fireConfetti()
      }
      return
    }
    let done = false
    const next = () => {
      if (done) return
      done = true
      setIndex(at + 1)
      soundSynth.playStep()
    }
    const canSpeak = voice && speed <= 1 && 'speechSynthesis' in window && window.speechSynthesis.getVoices().length > 0
    if (!canSpeak || at === 0) {
      const t = window.setTimeout(next, at === 0 ? 250 : stepMs)
      return () => { done = true; window.clearTimeout(t) }
    }
    const note = frames[at].note
    const started = Date.now()
    let gap = 0
    speakText(note, speed < 1 ? 0.75 : 0.95, 'female', () => {
      gap = window.setTimeout(next, Math.max(120, stepMs - (Date.now() - started)))
    })
    const failsafe = window.setTimeout(next, 2500 + note.length * 130)
    return () => {
      done = true
      window.clearTimeout(gap)
      window.clearTimeout(failsafe)
      stopSpeech()
    }
  }, [playing, at, last, stepMs, speed, voice, frames, celebrate])

  const seek = useCallback((i: number) => {
    setPlaying(false)
    setIndex(Math.min(Math.max(i, 0), lastRef.current))
  }, [])
  const step = useCallback((by: number) => {
    setPlaying(false)
    setIndex((i) => Math.min(Math.max(Math.min(i, lastRef.current) + by, 0), lastRef.current))
  }, [])
  const play = useCallback(() => {
    setIndex(0)
    setPlaying(true)
  }, [])
  const reset = useCallback(() => {
    setIndex(0)
    setPlaying(false)
  }, [])
  const toggle = useCallback(() => {
    if (!playing && at >= last) setIndex(0)
    setPlaying(!playing)
  }, [playing, at, last])
  const setVoice = useCallback((v: boolean) => {
    setVoiceState(v)
    if (!v) stopSpeech()
    try { localStorage.setItem(VOICE_KEY, v ? 'on' : 'off') } catch { /* private mode */ }
  }, [])

  // Space = play/pause, arrows = step (not while typing or on a button)
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const el = e.target as HTMLElement
      if (/^(TEXTAREA|INPUT|SELECT|BUTTON|A)$/.test(el.tagName) || e.metaKey || e.ctrlKey || lastRef.current === 0) return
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
