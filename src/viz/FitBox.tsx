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

  useLayoutEffect(() => {
    const box = outer.current
    const el = inner.current
    if (!box || !el) return
    // Never grow back in the middle of a run, so the picture does not pulse.
    let s = smallest.current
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
