// Six real programs that solve themselves, one after another, sliding left.
import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useMemo, useRef, useState } from 'react'
import { run } from '../lang/interpreter'
import { findLesson } from '../lessons/data'
import { Film } from './HomeFilms'
import { ShowStage } from '../viz/VizPanel'

const SORT = `nums = [5, 2, 8, 1, 9, 3, 7]
for i in range(6):
    for j in range(6 - i):
        if nums[j] > nums[j + 1]:
            nums[j], nums[j + 1] = nums[j + 1], nums[j]`
const from = (id: string) => findLesson(id)?.code ?? ''
const SHOWS: { title: string; code?: string; steps?: number; film?: 'hanoi' | 'spiral' }[] = [
  { title: 'Sorting numbers', code: SORT, steps: 26 },
  { title: 'Towers of Hanoi', film: 'hanoi' },
  { title: 'Drawing with code', film: 'spiral' },
  { title: 'Finding the way', code: from('bfs'), steps: 16 },
  { title: 'Fibonacci tree', code: from('fib').replace(/fib\(5\)/, 'fib(4)'), steps: 20 },
  { title: 'Binary search', code: from('binary-search'), steps: 12 },
]

export default function HomeShow() {
  const [n, setN] = useState(0)
  const [i, setI] = useState(0)
  const still = useRef(window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const show = SHOWS[n]
  const film = useMemo(() => {
    if (!show.code) return null
    const r = run(show.code)
    const all = r.frames
    // Fewer steps than a lesson: only a taste, always ending on the finished picture.
    const moving = all.map((_, k) => k).filter((k) => k > 0 && k < all.length - 1 && JSON.stringify([all[k].vars, all[k].turtle, all[k].nodeId]) !== JSON.stringify([all[k - 1].vars, all[k - 1].turtle, all[k - 1].nodeId]))
    const every = Math.max(1, moving.length / show.steps!)
    const pick = Array.from({ length: Math.min(moving.length, show.steps!) }, (_, k) => moving[Math.floor(k * every)])
    return { frames: all, tree: r.tree, pick: [...new Set([...pick, all.length - 1])] }
  }, [show])
  useEffect(() => {
    if (!film) return
    if (still.current) { setI(film.pick.length - 1); return }
    const end = i >= film.pick.length - 1
    const t = window.setTimeout(() => {
      if (document.hidden) return setI((x) => x)
      if (end) { setN((x) => (x + 1) % SHOWS.length); setI(0) } else setI(i + 1)
    }, end ? 1900 : 420)
    return () => window.clearTimeout(t)
  }, [i, film])
  const bar = useRef<HTMLElement>(null)
  const go = (k: number) => { setN(k); setI(0) }
  return (
    <div className="cx-reel" style={{ '--move': '.38s' } as React.CSSProperties}>
      <div className="cx-reel-view" aria-label={`${show.title}, playing step by step`} role="img">
        <AnimatePresence initial={false} mode="popLayout">
          <motion.div key={n} className="cx-reel-slide" initial={{ x: '70%', opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: '-70%', opacity: 0 }} transition={{ duration: 0.6, ease: [0.3, 0.7, 0.2, 1] }}>
            {show.film ? <Film name={show.film} still={still.current} onProgress={(p) => { if (bar.current) bar.current.style.transform = `scaleX(${p})` }} onDone={() => { if (!still.current) go((n + 1) % SHOWS.length) }} /> : film && <ShowStage frames={film.frames} tree={film.tree} index={film.pick[Math.min(i, film.pick.length - 1)]} />}
          </motion.div>
        </AnimatePresence>
      </div>
      <b key={show.title}>{show.title}</b>
      <div className="cx-dots">{SHOWS.map((s, k) => <button key={s.title} className={k === n ? 'on' : ''} onClick={() => go(k)} aria-label={s.title} aria-pressed={k === n}><i key={k === n ? 'on' : 'off'} ref={k === n ? bar : undefined} style={k === n && film ? { transform: `scaleX(${(i + 1) / film.pick.length})` } : undefined} /></button>)}</div>
    </div>
  )
}
