// The code editor: CodeMirror with the keys people know from VS Code, under the
// marks that make a program come alive (running line, wrong lines, dragging lines).
import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react'
import { autocompletion, closeBrackets, closeBracketsKeymap, completionKeymap, acceptCompletion, startCompletion, closeCompletion, completionStatus, selectedCompletion, selectedCompletionIndex } from '@codemirror/autocomplete'
import { insertNewlineAndIndent, addCursorAbove, addCursorBelow, defaultKeymap, history, historyKeymap, indentLess, indentMore, insertBlankLine, redo, selectLine, toggleComment } from '@codemirror/commands'
import { java as javaLanguage } from '@codemirror/lang-java'
import { python as pythonLanguage } from '@codemirror/lang-python'
import { bracketMatching, HighlightStyle, indentOnInput, indentUnit, syntaxHighlighting } from '@codemirror/language'
import { gotoLine, highlightSelectionMatches, openSearchPanel, search, searchKeymap } from '@codemirror/search'
import { Compartment, EditorState, Prec, StateEffect, StateField } from '@codemirror/state'
import { Decoration, DecorationSet, drawSelection, EditorView, keymap, rectangularSelection, tooltips } from '@codemirror/view'
import { tags as t } from '@lezer/highlight'
import { known, load, suggest } from './suggest'

export interface EditorHandle {
  insertBlock: (snippet: string) => void
  dragOver: (x: number, y: number) => void // shows where a dragged block would land
  dropBlock: (x: number, y: number, snippet: string) => void
  selectAll: () => void
  focus: () => void
  goTo: (line: number) => void
  find: () => void
}

interface Props {
  code: string
  onChange: (code: string) => void
  onRun?: () => void
  onSave?: () => void
  activeLine: number // 1-based; 0 = none
  errorLine?: number | null
  away?: boolean // the line is right, but its library needs a real computer
  wrong?: number[] // other lines that cannot work either
  mended?: { line: number; key: number } | null // a line just repaired: a flash runs over it
  java?: boolean
}

const LINE = 24
const PAD = 12

export const colors = HighlightStyle.define([
  { tag: [t.comment, t.meta], class: 't-com' }, { tag: [t.keyword, t.bool, t.null, t.self, t.operatorKeyword, t.modifier, t.definitionKeyword, t.controlKeyword], class: 't-kw' },
  { tag: [t.string, t.special(t.string), t.character], class: 't-str' }, { tag: t.number, class: 't-num' },
  { tag: [t.standard(t.name), t.typeName, t.className, t.standard(t.typeName)], class: 't-bi' }, { tag: [t.function(t.variableName), t.function(t.propertyName), t.function(t.definition(t.variableName))], class: 't-fn' },
  { tag: [t.operator, t.punctuation, t.bracket, t.separator], class: 't-op' }, { tag: [t.variableName, t.propertyName], class: 't-var' },
])

// The running line stays bright, the others step back.
const setLit = StateEffect.define<number>()
const litLine = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(d, tr) {
    for (const e of tr.effects) if (e.is(setLit)) return e.value > 0 && e.value <= tr.state.doc.lines ? Decoration.set(Decoration.line({ class: 'lit' }).range(tr.state.doc.line(e.value).from)) : Decoration.none
    return tr.docChanged ? Decoration.none : d
  },
  provide: (f) => EditorView.decorations.from(f),
})

export default forwardRef<EditorHandle, Props>(function Editor({ code, onChange, onRun, onSave, activeLine, errorLine, away, wrong = [], mended, java = false }, ref) {
  const bad = useMemo(() => [...new Set([...(errorLine ? [errorLine] : []), ...wrong])], [errorLine, wrong])
  const text = useMemo(() => code.split('\n'), [code])
  const count = text.length
  const opens = (l: string) => (java ? /\{\s*(\/\/.*)?$/ : /:\s*(#.*)?$/).test(l)
  const host = useRef<HTMLDivElement>(null)
  const view = useRef<EditorView>()
  const back = useRef<HTMLDivElement>(null)
  const gutter = useRef<HTMLDivElement>(null)
  const now = useRef({ onChange, onRun, onSave, java })
  now.current = { onChange, onRun, onSave, java }
  const lang = useRef(new Compartment())

  useEffect(load, [])
  useEffect(() => {
    const sync = (v: EditorView) => {
      const { scrollTop, scrollLeft } = v.scrollDOM
      if (back.current) back.current.style.transform = `translate(${-scrollLeft}px, ${-scrollTop}px)`
      if (gutter.current) gutter.current.style.transform = `translateY(${-scrollTop}px)`
    }
    const run = () => { now.current.onRun?.(); return true }
    const v = new EditorView({
      parent: host.current!,
      state: EditorState.create({
        doc: code,
        extensions: [
          history(), drawSelection(), EditorState.allowMultipleSelections.of(true), rectangularSelection(), EditorView.clickAddsSelectionRange.of((e) => e.altKey),
          closeBrackets(), bracketMatching(), indentOnInput(), indentUnit.of('    '), EditorState.tabSize.of(4), highlightSelectionMatches(), search({ top: false }),
          autocompletion({ override: [(c) => suggest(c, now.current.java)], icons: false, defaultKeymap: false, maxRenderedOptions: 40, activateOnTypingDelay: 60 }),
          tooltips({ position: 'fixed', parent: document.body }), syntaxHighlighting(colors), litLine, lang.current.of([]),
          Prec.highest(keymap.of([
            { key: 'Mod-Enter', run }, { key: 'F5', run, preventDefault: true },
            { key: 'Mod-s', run: () => { now.current.onSave?.(); return true }, preventDefault: true },
            { key: 'Tab', run: (x) => acceptCompletion(x) || (x.state.selection.ranges.some((r) => !r.empty) ? indentMore(x) : tab(x)), shift: indentLess },
            { key: 'Enter', run: enter }, { key: 'Ctrl-Space', run: startCompletion }, { key: 'Mod-i', run: startCompletion },
          ])),
          keymap.of([
            { key: 'Mod-l', run: selectLine }, { key: 'Mod-g', run: gotoLine }, { key: 'Mod-h', run: openSearchPanel }, { key: 'Mod-y', run: redo }, { key: 'Mod-/', run: toggleComment },
            { key: 'Shift-Enter', run: insertBlankLine }, { key: 'Mod-Shift-Enter', run: lineAbove }, { key: 'Mod-Alt-ArrowUp', run: addCursorAbove }, { key: 'Mod-Alt-ArrowDown', run: addCursorBelow },
            ...closeBracketsKeymap, ...completionKeymap, ...searchKeymap, ...historyKeymap, ...defaultKeymap,
            { key: 'Escape', run: (x) => { x.contentDOM.blur(); return true } }, // lets keyboard users leave the editor
          ]),
          EditorView.contentAttributes.of({ 'aria-label': 'Code editor', spellcheck: 'false', autocapitalize: 'off', autocorrect: 'off', 'data-gramm': 'false' }),
          EditorView.updateListener.of((u) => { if (u.docChanged) now.current.onChange(u.state.doc.toString()) }),
          EditorView.domEventHandlers({ scroll: (_, x) => sync(x) }),
        ],
      }),
    })
    view.current = v
    v.scrollDOM.addEventListener('scroll', () => sync(v), { passive: true })
    return () => { v.destroy(); view.current = undefined }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { view.current?.dispatch({ effects: lang.current.reconfigure(java ? javaLanguage() : pythonLanguage().language) }) }, [java])
  // A program opened from outside replaces the text; typing already has it.
  useEffect(() => {
    const v = view.current
    if (!v || v.state.doc.toString() === code) return
    const old = v.state.doc.toString()
    let a = 0, b = 0
    const most = Math.min(old.length, code.length)
    while (a < most && old[a] === code[a]) a++
    while (b < most - a && old[old.length - 1 - b] === code[code.length - 1 - b]) b++
    v.dispatch({ changes: { from: a, to: old.length - b, insert: code.slice(a, code.length - b) } })
  }, [code])

  const [gap, setGap] = useState<number | null>(null) // drop marker: before line gap+1
  const [lifted, setLifted] = useState<number | null>(null)

  const gapAt = (x: number, y: number): number | null => {
    const el = view.current!.scrollDOM, box = el.getBoundingClientRect()
    if (x < box.left - 50 || x > box.right || y < box.top - 8 || y > box.bottom) return null
    return Math.max(0, Math.min(count, Math.round((y - box.top - PAD + el.scrollTop) / LINE)))
  }
  // Replaces the whole program in one undo step.
  const rewrite = (lines: string[], at?: number) => {
    const v = view.current!, insert = lines.join('\n')
    v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert } })
    if (at !== undefined) v.dispatch({ selection: { anchor: v.state.doc.line(Math.max(1, Math.min(v.state.doc.lines, at))).to } })
    v.focus()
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
      to = gapAt(view.current!.scrollDOM.getBoundingClientRect().left + 5, ev.clientY)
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
      const [moved] = lines.splice(line, 1)
      const at = to > line ? to - 1 : to
      lines.splice(at, 0, moved)
      rewrite(lines, at + 1)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
  }

  // Keep the running line lit and in view.
  useEffect(() => {
    const v = view.current
    if (!v) return
    v.dispatch({ effects: setLit.of(activeLine) })
    if (!activeLine) return
    if (v.scrollDOM.scrollLeft && !v.hasFocus) v.scrollDOM.scrollLeft = 0
    const el = v.scrollDOM, y = PAD + (activeLine - 1) * LINE
    if (y < el.scrollTop + LINE || y > el.scrollTop + el.clientHeight - LINE * 2) el.scrollTo({ top: y - el.clientHeight / 2, behavior: 'smooth' })
  }, [activeLine, code])

  useImperativeHandle(ref, () => ({
    selectAll() { const v = view.current!; v.focus(); v.dispatch({ selection: { anchor: 0, head: v.state.doc.length } }) },
    focus: () => view.current?.focus(),
    goTo(n) { const v = view.current!, l = v.state.doc.line(Math.max(1, Math.min(v.state.doc.lines, n))); v.dispatch({ selection: { anchor: l.to }, effects: EditorView.scrollIntoView(l.from, { y: 'center' }) }); v.focus() },
    find() { const v = view.current!; v.focus(); openSearchPanel(v) },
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
      if (code.trim() === '') rewrite(block, block.length)
      else rewrite([...lines.slice(0, at), ...block, ...lines.slice(at)], at + block.length)
    },
    insertBlock(snippet) {
      const v = view.current!, line = v.state.doc.lineAt(v.hasFocus || v.state.selection.main.head ? v.state.selection.main.head : v.state.doc.length)
      const pad = /^ */.exec(line.text)![0] + (opens(line.text) ? '    ' : '')
      const body = snippet.split('\n').map((l) => pad + l).join('\n'), empty = line.text.trim() === ''
      const from = empty ? line.from : line.to, insert = (empty ? '' : '\n') + body
      v.dispatch({ changes: { from, to: line.to, insert }, selection: { anchor: from + insert.length }, scrollIntoView: true })
      v.focus()
    },
  }))

  return (
    <div className="cx-editor">
      <div className="cx-gutter" aria-hidden="true"><div ref={gutter}>
        {Array.from({ length: count }, (_, i) => <div key={i} onPointerDown={(e) => lift(e, i)} className={`${bad.includes(i + 1) ? 'bad' : i + 1 === activeLine ? 'now' : ''} ${lifted === i ? 'lifted' : ''}`}>{i + 1}</div>)}
      </div></div>
      <div className={`cx-code ${activeLine > 0 ? 'running' : ''}`}>
        <div className="cx-code-back" ref={back} aria-hidden="true">
          {activeLine > 0 && <div className="cx-now" style={{ transform: `translateY(${PAD + (activeLine - 1) * LINE}px)` }}><i key={activeLine} /></div>}
          {gap !== null && <div className="cx-gap" style={{ transform: `translateY(${PAD + gap * LINE - 1.5}px)` }} />}
          {mended && <div key={mended.key} className="cx-mended" style={{ transform: `translateY(${PAD + (mended.line - 1) * LINE}px)` }}><i /></div>}
          {bad.map((n) => <div key={n} className={`cx-bad ${away ? 'away' : ''}`} style={{ transform: `translateY(${PAD + (n - 1) * LINE}px)` }}>{/^\s*/.exec(text[n - 1] ?? '')![0]}<span>{(text[n - 1] ?? '').trim() || ' '}<i /></span><b>{away ? 'Only on a computer' : 'This line is wrong'}</b></div>)}
        </div>
        <div className="cx-cm" ref={host} />
      </div>
    </div>
  )
})

// Tab goes to the next stop of four.
export function tab(v: EditorView) {
  const at = v.state.selection.main.head, col = at - v.state.doc.lineAt(at).from
  v.dispatch(v.state.update(v.state.replaceSelection(' '.repeat(4 - (col % 4))), { scrollIntoView: true, userEvent: 'input' }))
  return true
}
export function lineAbove(v: EditorView) {
  const line = v.state.doc.lineAt(v.state.selection.main.head), pad = /^ */.exec(line.text)![0]
  v.dispatch({ changes: { from: line.from, insert: pad + '\n' }, selection: { anchor: line.from + pad.length }, userEvent: 'input' })
  return true
}

// Enter takes a suggestion only when it finishes a word. A word that is already whole gets its new line.
export function enter(v: EditorView): boolean {
  if (completionStatus(v.state) !== 'active') return false
  const at = v.state.selection.main.head, line = v.state.doc.lineAt(at), word = /[\w$]*$/.exec(line.text.slice(0, at - line.from))![0]
  const picked = selectedCompletion(v.state), whole = word.length > 0 && (v.state.doc.toString().match(new RegExp(`(?<![\\w$])${word.replace(/\$/g, '\\$&')}(?![\\w$])`, 'g')) ?? []).length > 1
  const begins = picked?.label === word && /^(for|while|if|elif|def|class|with)$/.test(word) // can never stand alone, so Enter fills in the rest
  if (begins || (selectedCompletionIndex(v.state) ?? 0) > 0 || (word.length > 1 && picked?.label !== word && !whole && !known(word))) return false
  closeCompletion(v)
  return insertNewlineAndIndent(v)
}
