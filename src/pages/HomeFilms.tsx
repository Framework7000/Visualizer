// Two hand-made films for the home page, drawn on a canvas at full frame rate.
import { useEffect, useRef } from 'react'

type Draw = (g: CanvasRenderingContext2D, w: number, h: number, p: number, ink: { soft: string; ink: string }) => void
const clamp = (x: number) => Math.min(1, Math.max(0, x))
const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2)

// ---- Towers of Hanoi: every disk is lifted, carried over and set down ----
const DISKS = 4
const MOVES: [number, number, number][] = [] // disk, from, to
;(function move(n: number, a: number, b: number, c: number) {
  if (!n) return
  move(n - 1, a, c, b)
  MOVES.push([n - 1, a, c])
  move(n - 1, b, a, c)
})(DISKS, 0, 1, 2)
const PAINT = [['#7DD3FC', '#0EA5E9'], ['#A5B4FC', '#5B5FF0'], ['#C4A5FF', '#8B4DFF'], ['#FF9ADB', '#E0409F']]

const hanoi: Draw = (g, w, h, p, ink) => {
  const s = Math.min(w / 520, h / 200)
  const gap = 172 * s, mid = w / 2, floor = h - 14 * s, dh = 25 * s, top = floor - 150 * s
  const x = (peg: number) => mid + (peg - 1) * gap
  const line = (x0: number, y0: number, x1: number, y1: number) => { g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke() }
  g.lineCap = 'round'
  g.strokeStyle = ink.soft
  g.lineWidth = 5 * s
  g.globalAlpha = 0.38
  for (let k = 0; k < 3; k++) { line(x(k), top + 24 * s, x(k), floor - 4 * s); line(x(k) - 74 * s, floor + 4 * s, x(k) + 74 * s, floor + 4 * s) }
  g.globalAlpha = 1
  const at = p * MOVES.length
  const now = Math.min(MOVES.length - 1, Math.floor(at))
  const pegs: number[][] = [Array.from({ length: DISKS }, (_, i) => DISKS - 1 - i), [], []]
  for (let k = 0; k < now; k++) pegs[MOVES[k][2]].push(pegs[MOVES[k][1]].pop()!)
  const [disk, a, b] = MOVES[now]
  const f = clamp(at - now)
  const y = (level: number) => floor - dh * (level + 0.5)
  const paint = (d: number, cx: number, cy: number, squash: number) => {
    const dw = (58 + d * 29) * s * (1 + squash * 0.06), hh = (dh - 3 * s) * (1 - squash * 0.16)
    const fill = g.createLinearGradient(0, cy - hh / 2, 0, cy + hh / 2)
    fill.addColorStop(0, PAINT[d][0]); fill.addColorStop(1, PAINT[d][1])
    g.fillStyle = fill
    g.beginPath(); g.roundRect(cx - dw / 2, cy - hh / 2 + (squash * dh) / 12, dw, hh, hh / 2); g.fill()
  }
  pegs.forEach((stack, k) => stack.forEach((d, level) => { if (!(k === a && d === disk)) paint(d, x(k), y(level), 0) }))
  const y0 = y(pegs[a].length - 1), y1 = y(pegs[b].length), sky = top - 2 * s
  // Up, across and down overlap, so the disk travels in one soft curve.
  const up = ease(clamp(f / 0.42)), across = ease(clamp((f - 0.22) / 0.5)), down = clamp((f - 0.56) / 0.34)
  const cy = f < 0.56 ? y0 + (sky - y0) * up : sky + (y1 - sky) * down * down
  paint(disk, x(a) + (x(b) - x(a)) * across, cy, f > 0.9 ? Math.sin(((f - 0.9) / 0.1) * Math.PI) : 0)
}

// ---- Drawing: for i in range(110): forward(i), right(59) ----
const PATH = (() => {
  const pts = [[0, 0]]
  let a = 0
  for (let i = 1; i <= 110; i++) {
    const [x, y] = pts[pts.length - 1]
    pts.push([x + Math.cos(a) * i, y + Math.sin(a) * i])
    a += (59 * Math.PI) / 180
  }
  // Centered on the middle of the finished picture.
  const last = pts.slice(-7), cx = last.reduce((t, q) => t + q[0], 0) / 7, cy = last.reduce((t, q) => t + q[1], 0) / 7
  const at = pts.map(([x, y]) => [x - cx, y - cy])
  return { at, r: Math.max(...at.map(([x, y]) => Math.hypot(x, y))) }
})()
const WHEEL = [[142, 91, 255], [56, 189, 248], [52, 211, 153], [251, 191, 36], [255, 106, 198]]
const mix = (t: number) => {
  const k = (((t % 1) + 1) % 1) * WHEEL.length, i = Math.floor(k), f = k - i, a = WHEEL[i], b = WHEEL[(i + 1) % WHEEL.length]
  return `rgb(${a.map((v, j) => Math.round(v + (b[j] - v) * f)).join(' ')})`
}

const spiral: Draw = (g, w, h, p, ink) => {
  const { at, r } = PATH, n = at.length - 1
  const pen = n * (1 - Math.pow(1 - clamp(p / 0.86), 1.25)), done = Math.floor(pen)
  const s = (h / 2 - 8) / r, turn = -0.5 + p * 0.5
  const c = Math.cos(turn) * s, d = Math.sin(turn) * s
  const pos = (x: number, y: number): [number, number] => [w / 2 + x * c - y * d, h / 2 + x * d + y * c]
  g.lineCap = 'round'
  g.lineWidth = Math.max(1.6, h / 110)
  let tip = pos(at[0][0], at[0][1])
  for (let i = 0; i < Math.min(n, done + 1); i++) {
    const f = i < done ? 1 : pen - done
    const to = pos(at[i][0] + (at[i + 1][0] - at[i][0]) * f, at[i][1] + (at[i + 1][1] - at[i][1]) * f)
    g.strokeStyle = mix(i / 60 + 0.05)
    g.beginPath(); g.moveTo(...pos(at[i][0], at[i][1])); g.lineTo(...to); g.stroke()
    tip = to
  }
  const fade = 1 - clamp((p - 0.86) / 0.08)
  if (fade > 0) {
    g.globalAlpha = fade * 0.25
    g.fillStyle = mix(done / 60 + 0.05)
    g.beginPath(); g.arc(tip[0], tip[1], h / 18, 0, 7); g.fill()
    g.globalAlpha = fade
    g.fillStyle = ink.ink
    g.beginPath(); g.arc(tip[0], tip[1], h / 42, 0, 7); g.fill()
    g.globalAlpha = 1
  }
}

export const FILMS = { hanoi: { draw: hanoi, ms: 9400 }, spiral: { draw: spiral, ms: 8200 } }

export function Film({ name, still, onProgress, onDone }: { name: keyof typeof FILMS; still: boolean; onProgress: (p: number) => void; onDone: () => void }) {
  const box = useRef<HTMLCanvasElement>(null)
  const calls = useRef({ onProgress, onDone })
  calls.current = { onProgress, onDone }
  useEffect(() => {
    const el = box.current!
    const g = el.getContext('2d')!
    const { draw, ms } = FILMS[name]
    let t = still ? ms : 0, before = 0, frame = 0, ended = false
    const tick = (now: number) => {
      const dt = before ? Math.min(50, now - before) : 0
      before = now
      t += still ? 0 : dt
      const w = el.clientWidth, h = el.clientHeight, k = Math.min(3, window.devicePixelRatio || 1)
      if (el.width !== Math.round(w * k) || el.height !== Math.round(h * k)) { el.width = Math.round(w * k); el.height = Math.round(h * k) }
      const css = getComputedStyle(document.documentElement)
      g.setTransform(k, 0, 0, k, 0, 0)
      g.clearRect(0, 0, w, h)
      const p = clamp(t / ms)
      if (h > 20) draw(g, w, h, p, { soft: css.getPropertyValue('--soft'), ink: css.getPropertyValue('--ink') })
      if (!ended) calls.current.onProgress(p)
      if (t > ms + 1300 && !ended) { ended = true; calls.current.onDone() }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [name, still])
  return <canvas ref={box} className="cx-film" aria-hidden="true" />
}
