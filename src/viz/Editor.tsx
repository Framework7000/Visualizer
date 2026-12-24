import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react'
import { highlightCode } from '../lib/highlight'

export interface EditorHandle {
  insertBlock: (snippet: string) => void
  dragOver: (x: number, y: number) => void // shows where a dragged block would land
  dropBlock: (x: number, y: number, snippet: string) => void
}

interface Props {
  code: string
  onChange: (code: string) => void
  onRun?: () => void
  activeLine: number // 1-based; 0 = none
  errorLine?: number | null
  wrong?: number[] // other lines that cannot work either
  mended?: { line: number; key: number } | null // a line just repaired: a flash runs over it
  java?: boolean
}

const LINE = 24
const PAD = 12

export default forwardRef<EditorHandle, Props>(function Editor({ code, onChange, onRun, activeLine, errorLine, wrong = [], mended, java = false }, ref) {
  const bad = useMemo(() => [...new Set([...(errorLine ? [errorLine] : []), ...wrong])], [errorLine, wrong])
  const text = useMemo(() => code.split('\n'), [code])
  const count = useMemo(() => code.split('\n').length, [code])
  const html = useMemo(() => highlightCode(code, java) + '\n', [code, java])
  const opens = (l: string) => (java ? /\{\s*(\/\/.*)?$/ : /:\s*(#.*)?$/).test(l)
  const area = useRef<HTMLTextAreaElement>(null)
  const back = useRef<HTMLDivElement>(null)
  const gutter = useRef<HTMLDivElement>(null)

  const [gap, setGap] = useState<number | null>(null) // drop marker: before line gap+1
  const [lifted, setLifted] = useState<number | null>(null)

  const gapAt = (x: number, y: number): number | null => {
    const box = area.current!.getBoundingClientRect()
    if (x < box.left - 50 || x > box.right || y < box.top - 8 || y > box.bottom) return null
    return Math.max(0, Math.min(count, Math.round((y - box.top - PAD + area.current!.scrollTop) / LINE)))
  }
  // Replaces the whole program in one undo step.
  const rewrite = (lines: string[]) => {
    area.current!.focus()
    area.current!.select()
    type(lines.join('\n'))
  }

  // Drag a line number to move that line.
  function lift(e: React.PointerEvent, line: number) {
    if (count < 2) return
    e.preventDefault()
    let to: number | null = null
    const y0 = e.clientY
    let moving = false
    const move = (ev: PointerEvent) => {
      if (!moving && Math.abs(ev.clientY - y0) < 5) return
      moving = true
      setLifted(line)
      to = gapAt(area.current!.getBoundingClientRect().left + 5, ev.clientY)
      setGap(to)
    }
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
      setGap(null)
      setLifted(null)
      if (to === null || to === line || to === line + 1) return
      const lines = code.split('\n')
      const [text] = lines.splice(line, 1)
      lines.splice(to > line ? to - 1 : to, 0, text)
      rewrite(lines)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
  }

  function sync() {
    const { scrollTop, scrollLeft } = area.current!
    back.current!.style.transform = `translate(${-scrollLeft}px, ${-scrollTop}px)`
    gutter.current!.style.transform = `translateY(${-scrollTop}px)`
  }

  // Keep the running line in view.
  useEffect(() => {
    const el = area.current
    if (!el || !activeLine) return
    const y = PAD + (activeLine - 1) * LINE
    if (y < el.scrollTop + LINE || y > el.scrollTop + el.clientHeight - LINE * 2) {
      el.scrollTo({ top: y - el.clientHeight / 2, behavior: 'smooth' })
    }
  }, [activeLine])

  // insertText keeps the browser's undo working.
  function type(text: string) {
    const el = area.current!
    el.focus()
    if (!document.execCommand('insertText', false, text)) {
      const { selectionStart: a, selectionEnd: b } = el
      onChange(code.slice(0, a) + text + code.slice(b))
      requestAnimationFrame(() => el.setSelectionRange(a + text.length, a + text.length))
    }
  }

  useImperativeHandle(ref, () => ({
    dragOver: (x, y) => setGap(gapAt(x, y)),
    dropBlock(x, y, snippet) {
      const at = gapAt(x, y)
      setGap(null)
      if (at === null) return
      const lines = code.split('\n')
      // Match the indentation of the line above.
      const above = lines.slice(0, at).reverse().find((l) => l.trim()) ?? ''
      const pad = /^ */.exec(above)![0] + (opens(above) ? '    ' : '')
      const block = snippet.split('\n').map((l) => pad + l)
      if (code.trim() === '') rewrite(block)
      else rewrite([...lines.slice(0, at), ...block, ...lines.slice(at)])
    },
    insertBlock(snippet) {
      const el = area.current!
      const at = el.selectionStart || code.length
      const lineStart = code.lastIndexOf('\n', at - 1) + 1
      const lineEnd = code.indexOf('\n', at) < 0 ? code.length : code.indexOf('\n', at)
      const line = code.slice(lineStart, lineEnd)
      const pad = /^ */.exec(line)![0] + (opens(line) ? '    ' : '')
      const body = snippet.split('\n').map((l) => pad + l).join('\n')
      el.focus()
      if (line.trim() === '') el.setSelectionRange(lineStart, lineEnd)
      else el.setSelectionRange(lineEnd, lineEnd)
      type((line.trim() === '' ? '' : '\n') + body)
    },
  }))

  function onKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    const el = e.currentTarget
    const { selectionStart: a, selectionEnd: b } = el
    const line = code.slice(code.lastIndexOf('\n', a - 1) + 1, a)
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault()
      onRun?.()
    } else if (e.key === 'Tab' && !e.shiftKey && a === b) {
      e.preventDefault()
      type(' '.repeat(4 - (line.length % 4)))
    } else if (e.key === 'Enter' && a === b) {
      // New lines keep the spaces, and add 4 more after a colon.
      e.preventDefault()
      type('\n' + /^ */.exec(line)![0] + (opens(line) ? '    ' : ''))
    } else if (java && e.key === '}' && a === b && /^ {4,}$/.test(line)) {
      // A closing brace steps back to line up with its opening line.
      e.preventDefault()
      el.setSelectionRange(a - 4, a)
      type('}')
    } else if (e.key === 'Backspace' && a === b && line.length > 0 && /^ +$/.test(line)) {
      e.preventDefault()
      el.setSelectionRange(a - (line.length % 4 || 4), a)
      document.execCommand('delete')
    } else if (e.key === 'Escape') {
      el.blur() // lets keyboard users leave the editor
    }
  }

  return (
    <div className="cx-editor">
      <div className="cx-gutter" aria-hidden="true"><div ref={gutter}>
        {Array.from({ length: count }, (_, i) => <div key={i} onPointerDown={(e) => lift(e, i)} className={`${bad.includes(i + 1) ? 'bad' : i + 1 === activeLine ? 'now' : ''} ${lifted === i ? 'lifted' : ''}`}>{i + 1}</div>)}
      </div></div>
      <div className="cx-code">
        <div className="cx-code-back" ref={back} aria-hidden="true">
          {activeLine > 0 && <div className="cx-now" style={{ transform: `translateY(${PAD + (activeLine - 1) * LINE}px)` }}><i key={activeLine} /></div>}
          {gap !== null && <div className="cx-gap" style={{ transform: `translateY(${PAD + gap * LINE - 1.5}px)` }} />}
          {mended && <div key={mended.key} className="cx-mended" style={{ transform: `translateY(${PAD + (mended.line - 1) * LINE}px)` }}><i /></div>}
          {bad.map((n) => <div key={n} className="cx-bad" style={{ transform: `translateY(${PAD + (n - 1) * LINE}px)` }}>{/^\s*/.exec(text[n - 1] ?? '')![0]}<span>{(text[n - 1] ?? '').trim() || ' '}<i /></span><b>This line is wrong</b></div>)}
          <pre className={activeLine > 0 ? 'dim' : ''} dangerouslySetInnerHTML={{ __html: html }} />
          {activeLine > 0 && <pre className="lit" style={{ clipPath: `inset(${PAD + (activeLine - 1) * LINE}px -900px calc(100% - ${PAD + activeLine * LINE}px) 0)` }} dangerouslySetInnerHTML={{ __html: html }} />}
        </div>
        <textarea
          ref={area} value={code} onChange={(e) => onChange(e.target.value)} onKeyDown={onKeyDown} onScroll={sync}
          spellCheck={false} autoCapitalize="off" autoCorrect="off" autoComplete="off" wrap="off" aria-label="Code editor"
        />
      </div>
    </div>
  )
})
