import { useState } from 'react'
import { Link } from 'react-router-dom'
import Icon from '../components/icons'
import { COURSES, LESSONS } from '../lessons/data'
import { useWatched } from '../lib/lessons'

const KEY = 'gradenext:course'

export default function LessonsPage() {
  const watched = useWatched()
  const [id, setId] = useState(() => { try { return localStorage.getItem(KEY) ?? COURSES[0].id } catch { return COURSES[0].id } })
  const course = COURSES.find((c) => c.id === id) ?? COURSES[0]
  const pick = (next: string) => { setId(next); try { localStorage.setItem(KEY, next) } catch { /* private mode */ } }
  const next = course.lessons.find((l) => !watched.includes(l.id))
  return (
    <div className="cx-page cx-lessons">
      <nav aria-label="Courses">
        <h1 className="cx-title">Lessons <em>{LESSONS.length}</em></h1>
        {COURSES.map((c) => {
          const n = c.lessons.filter((l) => watched.includes(l.id)).length
          return (
            <button key={c.id} className={c === course ? 'on' : ''} aria-pressed={c === course} onClick={() => pick(c.id)} style={{ '--c': c.color, '--part': n / c.lessons.length } as React.CSSProperties}>
              <span className="cx-tile"><Icon name={c.icon} size={24} /></span><span><b>{c.name}</b><small>{c.who}</small></span><i>{n}/{c.lessons.length}</i>
            </button>
          )
        })}
      </nav>
      <section key={course.id} style={{ '--c': course.color } as React.CSSProperties}>
        {course.lessons.map((l, i) => (
          <Link key={l.id} to="/visualiser" state={{ lesson: l.id }} className={`${watched.includes(l.id) ? 'done' : ''} ${l === next ? 'next' : ''}`} style={{ '--d': `${i * 28}ms` } as React.CSSProperties}>
            <i>{watched.includes(l.id) ? <Icon name="check" size={26} /> : i + 1}</i><span><b>{l.title}</b><small>{l.idea}</small></span><em>{l.ref}</em>
          </Link>
        ))}
      </section>
    </div>
  )
}
