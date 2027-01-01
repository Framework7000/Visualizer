// A big, friendly drop-down: a button that says what is open, and a picture menu under it.
import { useEffect, useRef, useState } from 'react'
import Icon, { IconName } from './icons'

export interface Choice { id: string; title: string; sub?: string; icon?: IconName; color: string; done?: boolean }

export default function Picker({ label, value, now, choices, onPick, onMove, wide = false, numbered = false }: {
  label: string; value: string; now: Choice; choices: Choice[]; onPick: (id: string) => void
  onMove?: (ids: string[]) => void // set when items can be dragged into another order
  wide?: boolean; numbered?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [order, setOrder] = useState<string[] | null>(null)
  const held = useRef<string | null>(null)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }
    const key = (e: KeyboardEvent) => {
      const all = [...(box.current?.querySelectorAll<HTMLElement>('.cx-pick-menu button') ?? [])]
      const at = all.indexOf(document.activeElement as HTMLElement)
      if (e.key === 'Escape') { setOpen(false); box.current?.querySelector('button')?.focus() }
      else if (e.key === 'ArrowDown' || e.key === 'ArrowRight') all[(at + 1) % all.length]?.focus()
      else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') all[(at - 1 + all.length) % all.length]?.focus()
      else return
      e.preventDefault()
      e.stopPropagation()
    }
    window.addEventListener('pointerdown', away)
    window.addEventListener('keydown', key, true)
    return () => { window.removeEventListener('pointerdown', away); window.removeEventListener('keydown', key, true) }
  }, [open])
  const ids = order ?? choices.map((c) => c.id)
  const mark = (c: Choice, i: number) => <i style={{ '--c': c.color } as React.CSSProperties}>{c.icon && !numbered ? <Icon name={c.icon} size={19} /> : i + 1}</i>
  const nth = choices.findIndex((c) => c.id === value)
  return (
    <div className={`cx-pick ${open ? 'open' : ''} ${wide ? 'wide' : ''}`} ref={box}>
      <button className="cx-pick-now" aria-haspopup="menu" aria-expanded={open} aria-label={`${label}: ${now.title}`} onClick={() => setOpen(!open)}>
        {numbered && nth < 0 ? <i style={{ '--c': now.color } as React.CSSProperties}><Icon name="star" size={17} /></i> : mark(now, Math.max(0, nth))}
        <b>{now.title}</b>
        <svg className="down" width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M4.400 7.500h15.200a1.600 1.600 0 011.200 2.700l-7.600 8.200a1.600 1.600 0 01-2.400 0L3.200 10.200a1.600 1.600 0 011.200-2.700z" /></svg>
      </button>
      {open && (
        <div className="cx-pick-menu" role="menu" aria-label={label}>
          {ids.map((id, i) => {
            const c = choices.find((x) => x.id === id)!
            return (
              <button key={id} role="menuitem" className={id === value ? 'on' : ''} draggable={!!onMove}
                onDragStart={(e) => { held.current = id; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', c.title) }}
                onDragEnter={() => {
                  const from = held.current
                  if (!from || from === id) return
                  const next = ids.filter((x) => x !== from)
                  next.splice(ids.indexOf(id), 0, from)
                  setOrder(next)
                }}
                onDragOver={(e) => { if (held.current) e.preventDefault() }}
                onDragEnd={() => { held.current = null; if (order) onMove?.(order); setOrder(null) }}
                onClick={() => { setOpen(false); onPick(id) }}>
                {mark(c, i)}
                <span><b>{c.title}</b>{c.sub && <small>{c.sub}</small>}</span>
                {c.done && <em aria-label="Done"><Icon name="check" size={19} /></em>}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
