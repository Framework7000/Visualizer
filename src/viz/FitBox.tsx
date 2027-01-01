import { ReactNode, useLayoutEffect, useRef, useState } from 'react'

// Keeps the whole picture inside its box: if the content is taller than the
// space, it is shrunk a little instead of adding a scroll bar.
export default function FitBox({ children, watch, resetKey, roomy }: { children: ReactNode; watch: unknown; resetKey: unknown; roomy: boolean }) {
  const outer = useRef<HTMLDivElement>(null)
  const inner = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(1)
  const smallest = useRef(1)
  const [size, setSize] = useState(0)

  useLayoutEffect(() => {
    if (!outer.current) return
    const ro = new ResizeObserver(() => {
      smallest.current = 1
      setSize((s) => s + 1)
    })
    ro.observe(outer.current)
    return () => ro.disconnect()
  }, [])

  useLayoutEffect(() => { smallest.current = 1 }, [resetKey])

  // What is inside can grow later too (a chart that arrives, a longer answer).
  useLayoutEffect(() => {
    const first = inner.current?.firstElementChild
    if (!first?.classList.contains('aw')) return
    const ro = new ResizeObserver(() => setSize((s) => s + 1))
    ro.observe(first)
    return () => ro.disconnect()
  }, [watch, resetKey])

  useLayoutEffect(() => {
    const box = outer.current
    const el = inner.current
    if (!box || !el) return
    // Never grow back in the middle of a run, so the picture does not pulse.
    let s = smallest.current
    // A small window or game is shown bigger, so it is easy to read and press.
    const win = el.querySelector<HTMLElement>(':scope > .aw-tk, :scope > .aw-pygame, :scope > .aw-game')
    if (win && s >= 1) {
      el.style.width = el.style.height = '100%'
      const k = Math.min(1.7, 0.94 * box.clientWidth / win.offsetWidth, 0.94 * box.clientHeight / Math.max(el.childElementCount > 1 ? el.scrollHeight : 0, win.offsetHeight + 12))
      if (k > 1.05) { el.style.width = el.style.height = `${100 / k}%`; setScale(k); return }
    }
    for (let i = 0; i < 4; i++) {
      el.style.width = `${100 / s}%`
      el.style.height = `${100 / s}%`
      const need = el.scrollHeight
      const have = box.clientHeight / s
      if (need <= have + 1 || s <= 0.45) break
      s = Math.max(0.45, s * Math.max(have / need, 0.7) - 0.005)
    }
    smallest.current = s
    el.style.width = `${100 / s}%`
    el.style.height = `${100 / s}%`
    setScale(s)
  }, [watch, resetKey, size])

  return (
    <div className="cx-fit" ref={outer}>
      <div className={`cx-fit-in ${roomy ? 'roomy' : ''}`} ref={inner} style={{ transform: `scale(${scale})` }}>{children}</div>
    </div>
  )
}
