import { useEffect, useRef } from 'react'
const KEY = 'gradenext:split'
const apply = (el: HTMLElement, v: number) => (el.parentElement as HTMLElement).style.setProperty('--split', `${v}fr`)

// Drag to give the code or the animation more room. Double-click to reset.
export default function Divider() {
  const ref = useRef<HTMLDivElement>(null)
  const set = (v: number) => {
    const part = Math.min(68, Math.max(28, v))
    apply(ref.current!, part / (100 - part))
    ref.current!.setAttribute('aria-valuenow', String(Math.round(part)))
    try { localStorage.setItem(KEY, String(part)) } catch { /* private mode */ }
  }
  const now = () => Number(ref.current!.getAttribute('aria-valuenow'))
  useEffect(() => {
    let v = 44
    try { v = Number(localStorage.getItem(KEY)) || 44 } catch { /* default */ }
    set(v)
  }, [])
  return (
    <div
      ref={ref} className="cx-divider" role="separator" aria-orientation="vertical" aria-label="Resize code and animation" aria-valuemin={28} aria-valuemax={68} aria-valuenow={44} tabIndex={0}
      onDoubleClick={() => set(44)}
      onKeyDown={(e) => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.stopPropagation(); set(now() + (e.key === 'ArrowLeft' ? -3 : 3)) } }}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        e.currentTarget.classList.add('live')
      }}
      onPointerMove={(e) => {
        if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
        const box = e.currentTarget.parentElement!.getBoundingClientRect()
        set(((e.clientX - box.left) / box.width) * 100)
      }}
      onPointerUp={(e) => e.currentTarget.classList.remove('live')}
    />
  )
}
