import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { COURSES } from '../lessons/data'
import { CHALLENGES } from '../challenges/data'
import { EXAMPLES } from '../lang/examples'
import { PY_EXAMPLES } from '../python/examples'

interface Item { title: string; group: string; go: () => void }

export default function CommandPalette({ isOpen, onClose, onToggleSound, onToggleTheme }: {
  isOpen: boolean; onClose: () => void; onToggleSound: () => void; onToggleTheme: () => void
}) {
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [at, setAt] = useState(0)
  useEffect(() => { if (isOpen) { setQuery(''); setAt(0) } }, [isOpen])
  if (!isOpen) return null

  const page = (title: string, to: string): Item => ({ title, group: 'Page', go: () => navigate(to) })
  const items: Item[] = [
    page('Lessons', '/lessons'), page('Studio', '/visualiser'), page('Challenges', '/exercises'), page('Workbench', '/workbench'), page('Whiteboard', '/whiteboard'),
    page('Files', '/files'), page('Leaderboard', '/leaderboard'), page('My progress', '/dashboard'),
    ...EXAMPLES.map((e) => ({ title: e.title, group: 'Example', go: () => navigate('/visualiser', { state: { mode: 'learn', example: e.id } }) })),
    ...PY_EXAMPLES.map((e) => ({ title: e.title, group: 'Real Python', go: () => navigate('/visualiser', { state: { mode: 'python', example: e.id } }) })),
    ...COURSES.flatMap((c) => c.lessons.map((l) => ({ title: l.title, group: `Lesson · ${c.name}`, go: () => navigate('/visualiser', { state: { lesson: l.id } }) }))),
    ...CHALLENGES.map((c) => ({ title: c.title, group: `Challenge · ${c.track}`, go: () => navigate(`/exercises/${c.id}`) })),
    { title: 'Sound on or off', group: 'Setting', go: onToggleSound },
    { title: 'Light or dark colors', group: 'Setting', go: onToggleTheme },
  ]
  const q = query.trim().toLowerCase()
  const list = (q ? items.filter((i) => `${i.title} ${i.group}`.toLowerCase().includes(q)) : items).slice(0, 40)
  const pick = (i: Item | undefined) => { if (i) { onClose(); i.go() } }

  return (
    <div className="cx-find-back" onClick={onClose}>
      <div className="cx-find" role="dialog" aria-label="Search" onClick={(e) => e.stopPropagation()}>
        <input
          autoFocus value={query} placeholder="Search pages, examples and challenges" onChange={(e) => { setQuery(e.target.value); setAt(0) }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') onClose()
            if (e.key === 'Enter') pick(list[at])
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setAt((n) => Math.min(Math.max(n + (e.key === 'ArrowDown' ? 1 : -1), 0), list.length - 1)) }
          }}
        />
        <div>{list.length ? list.map((i, n) => <button key={i.group + i.title} className={n === at ? 'on' : ''} onMouseEnter={() => setAt(n)} onClick={() => pick(i)}><b>{i.title}</b><small>{i.group}</small></button>) : <p>Nothing matches that.</p>}</div>
      </div>
    </div>
  )
}
