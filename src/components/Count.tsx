import { useEffect, useState } from 'react'
// Counts up to a number when it first appears.
export default function Count({ to }: { to: number }) {
  const [n, setN] = useState(0)
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || to === 0) return setN(to)
    const start = performance.now()
    let raf = requestAnimationFrame(function tick(t) {
      const p = Math.min(1, (t - start) / 900)
      setN(Math.round(to * (1 - (1 - p) ** 4)))
      if (p < 1) raf = requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(raf)
  }, [to])
  return <>{n}</>
}
