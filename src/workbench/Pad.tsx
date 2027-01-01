// The editor of the Workbench: one CodeMirror, and every file keeps its own undo history in it.
import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'
import { acceptCompletion, autocompletion, closeBrackets, closeBracketsKeymap, completeFromList, CompletionContext, completionKeymap, snippetCompletion, startCompletion } from '@codemirror/autocomplete'
import { addCursorAbove, addCursorBelow, defaultKeymap, history, historyKeymap, indentLess, indentMore, insertBlankLine, redo, selectLine, toggleComment } from '@codemirror/commands'
import { css, cssLanguage } from '@codemirror/lang-css'
import { html } from '@codemirror/lang-html'
import { java } from '@codemirror/lang-java'
import { javascript, javascriptLanguage, scopeCompletionSource } from '@codemirror/lang-javascript'
import { json } from '@codemirror/lang-json'
import { pythonLanguage } from '@codemirror/lang-python'
import { bracketMatching, foldGutter, foldKeymap, HighlightStyle, indentOnInput, indentUnit, syntaxHighlighting, syntaxTree } from '@codemirror/language'
import { gotoLine, highlightSelectionMatches, openSearchPanel, search, searchKeymap } from '@codemirror/search'
import { EditorState, Extension, Prec, StateEffect, StateField } from '@codemirror/state'
import { Decoration, DecorationSet, drawSelection, EditorView, highlightActiveLine, highlightActiveLineGutter, keymap, lineNumbers, rectangularSelection, tooltips, ViewPlugin, ViewUpdate, WidgetType } from '@codemirror/view'
import { tags as t } from '@lezer/highlight'
import { colors, enter, lineAbove, tab } from '../viz/Editor'
import { suggest } from '../viz/suggest'
import type { Doc } from './projects'

export interface PadHandle { goTo: (line: number) => void; insert: (text: string) => void; find: () => void; focus: () => void }
export interface Mark { file: string; line: number; text: string; soft?: boolean }
interface Props { project: string; docs: Doc[]; file: string; marks: Mark[]; onChange: (file: string, text: string) => void; onRun: () => void; onFormat: () => void }

const web = HighlightStyle.define([
  ...colors.specs.filter((x) => !String(x.class).startsWith('t-bi')), { tag: [t.standard(t.name), t.className, t.standard(t.typeName)], class: 't-bi' },
  { tag: [t.tagName, t.angleBracket], class: 't-tag' }, { tag: t.attributeName, class: 't-attr' }, { tag: t.attributeValue, class: 't-str' },
  { tag: [t.definitionKeyword, t.moduleKeyword], class: 't-kw' }, { tag: [t.color, t.unit, t.atom], class: 't-num' }, { tag: t.documentMeta, class: 't-com' },
])

// ---- Marks on wrong lines ----
const setMarks = StateEffect.define<{ line: number; text: string; soft?: boolean }[]>()
class Words extends WidgetType {
  constructor(readonly text: string, readonly soft?: boolean) { super() }
  eq(o: Words) { return o.text === this.text && o.soft === this.soft }
  toDOM() { const b = document.createElement('b'); b.className = `bx-why ${this.soft ? 'soft' : ''}`; b.textContent = this.text; return b }
}
const marked = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(d, tr) {
    for (const e of tr.effects) if (e.is(setMarks)) return Decoration.set(e.value.filter((m) => m.line > 0 && m.line <= tr.state.doc.lines).sort((a, b) => a.line - b.line).filter((m, i, all) => !i || all[i - 1].line !== m.line).flatMap((m) => {
      const l = tr.state.doc.line(m.line)
      return [Decoration.line({ class: m.soft ? 'bx-bad soft' : 'bx-bad' }).range(l.from), Decoration.widget({ widget: new Words(m.text, m.soft), side: 1 }).range(l.to)]
    }))
    return tr.docChanged ? d.map(tr.changes) : d
  },
  provide: (f) => EditorView.decorations.from(f),
})

// ---- A little square beside every colour. A click opens the colour picker. ----
const COLOR = /#(?:[\da-f]{6}|[\da-f]{3})\b/gi
class Swatch extends WidgetType {
  constructor(readonly color: string) { super() }
  eq(o: Swatch) { return o.color === this.color }
  ignoreEvent() { return true }
  toDOM(v: EditorView) {
    const i = document.createElement('input')
    i.type = 'color'
    i.className = 'bx-swatch'
    i.tabIndex = -1
    i.setAttribute('aria-label', `Color ${this.color}`)
    i.value = this.color.length === 4 ? '#' + [...this.color.slice(1)].map((c) => c + c).join('') : this.color
    i.oninput = () => { const at = v.posAtDOM(i), old = /^#[\da-f]{3,6}/i.exec(v.state.sliceDoc(at, at + 7))?.[0]; if (old) v.dispatch({ changes: { from: at, to: at + old.length, insert: i.value } }) }
    return i
  }
  updateDOM(el: HTMLElement) { const i = el as HTMLInputElement; i.value = this.color.length === 4 ? '#' + [...this.color.slice(1)].map((c) => c + c).join('') : this.color; return true }
}
const swatches = ViewPlugin.fromClass(class {
  decorations: DecorationSet
  constructor(v: EditorView) { this.decorations = this.find(v) }
  update(u: ViewUpdate) { if (u.docChanged || u.viewportChanged) this.decorations = this.find(u.view) }
  find(v: EditorView) {
    const out = []
    for (const { from, to } of v.visibleRanges) for (const m of v.state.sliceDoc(from, to).matchAll(COLOR)) out.push(Decoration.widget({ widget: new Swatch(m[0]), side: -1 }).range(from + m.index))
    return Decoration.set(out)
  }
}, { decorations: (p) => p.decorations })

// ---- Short words that grow: ul>li*3 and the Tab key ----
type Grow = (text: string, options: object) => string
let grow: { expand: Grow; extract: (line: string, pos: number, o?: object) => { abbreviation: string; location: number } | undefined } | null = null
const loadGrow = () => {
  if (grow) return
  // @ts-expect-error the library hides its types
  void import('emmet').then((m: { default: unknown; extract: unknown }) => { grow = { expand: m.default as unknown as Grow, extract: m.extract as never } }).catch(() => {})
}
function growTab(kind: string) {
  return (v: EditorView) => {
    const { head, empty } = v.state.selection.main
    if (!grow || !empty || (kind !== 'html' && kind !== 'css')) return false
    const inner = syntaxTree(v.state).resolveInner(head, -1), line = v.state.doc.lineAt(head), type = kind === 'css' ? 'stylesheet' : 'markup'
    if (type === 'markup' && /Script|Style|Attribute|OpenTag|Comment|TagName/.test(inner.name)) return false
    const hit = grow.extract(line.text, head - line.from, { type })
    if (!hit || !/^[a-z!.#(]/i.test(hit.abbreviation)) return false
    const word = hit.abbreviation
    if (type === 'markup' && /^[a-z]+$/i.test(word) && !/^(a|p|ul|ol|li|h[1-6]|div|span|img|input|button|form|table|tr|td|th|nav|main|header|footer|section|article|label|select|option|textarea|video|audio|canvas|link|script|style|br|hr|b|i|strong|em)$/i.test(word)) return false
    if (type === 'stylesheet' && /[:;]/.test(line.text)) return false
    try {
      const pad = /^\s*/.exec(line.text)![0]
      const text = grow.expand(word, { type, options: { 'output.indent': '  ', 'output.field': (i: number) => `\uE000${i}\uE001` } }).replace(/\n/g, '\n' + pad)
      if (!text || text === word || type === 'stylesheet' && text.replace(/\uE000\d+\uE001/g, '').startsWith(word + ':')) return false
      const stop = text.indexOf('\uE000'), plain = text.replace(/\uE000\d+\uE001/g, ''), from = line.from + hit.location
      v.dispatch({ changes: { from, to: head, insert: plain }, selection: { anchor: from + (stop < 0 ? plain.length : stop) }, userEvent: 'input.complete', scrollIntoView: true })
      return true
    } catch { return false }
  }
}

// ---- What is offered while typing ----
const piece = (label: string, text: string, detail: string) => snippetCompletion(text, { label, detail, type: 'snippet', boost: 4 })
const JS = completeFromList([
  piece('click', 'document.getElementById("${1:id}").addEventListener("click", () => {\n  ${}\n});', 'when it is clicked'), piece('log', 'console.log(${});', 'write in the console'),
  piece('getid', 'document.getElementById("${id}")', 'find one element'), piece('wait', 'setTimeout(() => {\n  ${}\n}, ${1000});', 'do it later'), piece('every', 'setInterval(() => {\n  ${}\n}, ${1000});', 'again and again'),
  piece('forof', 'for (const ${item} of ${list}) {\n  ${}\n}', 'loop over a list'), piece('fori', 'for (let i = 0; i < ${10}; i++) {\n  ${}\n}', 'loop'), piece('func', 'function ${name}(${}) {\n  ${}\n}', 'function'),
])
const scope = scopeCompletionSource(globalThis)
// Names used in the other files: ids and classes of the page, for CSS and JavaScript.
const names = (docs: () => Doc[]) => (c: CompletionContext) => {
  const before = c.matchBefore(/[#.]?[\w-]*$/)
  const quote = c.matchBefore(/(?:getElementById\(|querySelector(?:All)?\(|classList\.\w+\()\s*["'`][#.]?[\w-]*$/), css = syntaxTree(c.state).topNode.type.name === 'StyleSheet'
  if (!before || (!quote && !(css && /^[#.]/.test(before.text)))) return null
  const page = docs().filter((d) => d.name.endsWith('.html')).map((d) => d.text).join('\n')
  const ids = [...new Set([...page.matchAll(/\bid\s*=\s*["']?([\w-]+)/g)].map((m) => m[1]))], classes = [...new Set([...page.matchAll(/\bclass\s*=\s*["']([^"']+)/g)].flatMap((m) => m[1].split(/\s+/)))]
  const q = quote?.text ?? '', sign = css || /querySelector/.test(q)
  const list = [...(/classList/.test(q) ? [] : ids.map((x) => ({ label: (sign ? '#' : '') + x, type: 'variable', detail: 'id' }))), ...(/getElementById/.test(q) ? [] : classes.map((x) => ({ label: (sign ? '.' : '') + x, type: 'class', detail: 'class' })))]
  return { from: before.from, options: list, validFor: /^[#.]?[\w-]*$/ }
}

const kindOf = (n: string) => n.split('.').pop()!.toLowerCase()
function language(name: string, docs: () => Doc[]): Extension {
  const k = kindOf(name), pop = { icons: false, maxRenderedOptions: 40, activateOnTypingDelay: 60 }, mine = { autocomplete: names(docs) }
  if (k === 'html' || k === 'htm') return [html({ autoCloseTags: true }), autocompletion(pop), javascriptLanguage.data.of({ autocomplete: scope })]
  if (k === 'css') return [css(), cssLanguage.data.of(mine), autocompletion(pop), swatches]
  if (k === 'js' || k === 'mjs') return [javascript(), javascriptLanguage.data.of(mine), javascriptLanguage.data.of({ autocomplete: JS }), javascriptLanguage.data.of({ autocomplete: scope }), autocompletion(pop), swatches]
  if (k === 'json') return json()
  if (k === 'py') return [pythonLanguage, autocompletion({ ...pop, defaultKeymap: false, override: [(c) => suggest(c, false)] })]
  if (k === 'java') return [java(), autocompletion({ ...pop, defaultKeymap: false, override: [(c) => suggest(c, true)] })]
  return []
}

export default forwardRef<PadHandle, Props>(function Pad({ project, docs, file, marks, onChange, onRun, onFormat }, ref) {
  const host = useRef<HTMLDivElement>(null), view = useRef<EditorView>(), states = useRef(new Map<string, EditorState>()), here = useRef('')
  const now = useRef({ docs, onChange, onRun, onFormat })
  now.current = { docs, onChange, onRun, onFormat }

  const fresh = (name: string, text: string) => {
    const k = kindOf(name), own = k === 'py' || k === 'java', step = own ? '    ' : '  ', run = () => { now.current.onRun(); return true }
    return EditorState.create({ doc: text, extensions: [
      lineNumbers(), foldGutter({ markerDOM: (o) => { const s = document.createElement('span'); s.textContent = o ? '⌄' : '›'; return s } }), history(), drawSelection(), EditorState.allowMultipleSelections.of(true), rectangularSelection(), EditorView.clickAddsSelectionRange.of((e) => e.altKey),
      closeBrackets(), bracketMatching(), indentOnInput(), indentUnit.of(step), EditorState.tabSize.of(step.length), highlightActiveLine(), highlightActiveLineGutter(), highlightSelectionMatches(), EditorView.lineWrapping, search({ top: false }),
      tooltips({ position: 'fixed', parent: document.body }), syntaxHighlighting(name.endsWith('.py') || name.endsWith('.java') ? colors : web), marked, language(name, () => now.current.docs),
      Prec.highest(keymap.of([
        { key: 'Mod-Enter', run }, { key: 'F5', run, preventDefault: true }, { key: 'Mod-s', run: () => true, preventDefault: true }, { key: 'Shift-Alt-f', run: () => { now.current.onFormat(); return true } },
        { key: 'Tab', run: (x) => acceptCompletion(x) || growTab(k)(x) || (x.state.selection.ranges.some((r) => !r.empty) ? indentMore(x) : own ? tab(x) : (x.dispatch(x.state.update(x.state.replaceSelection('  '), { userEvent: 'input' })), true)), shift: indentLess },
        ...(own ? [{ key: 'Enter', run: enter }] : []), { key: 'Ctrl-Space', run: startCompletion }, { key: 'Mod-i', run: startCompletion },
      ])),
      keymap.of([
        { key: 'Mod-l', run: selectLine }, { key: 'Mod-g', run: gotoLine }, { key: 'Mod-h', run: openSearchPanel }, { key: 'Mod-y', run: redo }, { key: 'Mod-/', run: toggleComment },
        { key: 'Shift-Enter', run: insertBlankLine }, { key: 'Mod-Shift-Enter', run: lineAbove }, { key: 'Mod-Alt-ArrowUp', run: addCursorAbove }, { key: 'Mod-Alt-ArrowDown', run: addCursorBelow },
        ...closeBracketsKeymap, ...completionKeymap, ...searchKeymap, ...foldKeymap, ...historyKeymap, ...defaultKeymap, { key: 'Escape', run: (x) => { x.contentDOM.blur(); return true } },
      ]),
      EditorView.contentAttributes.of({ 'aria-label': 'Code editor', spellcheck: 'false', autocapitalize: 'off', autocorrect: 'off', 'data-gramm': 'false' }),
      EditorView.updateListener.of((u) => { if (u.docChanged) now.current.onChange(here.current, u.state.doc.toString()) }),
    ] })
  }

  useEffect(() => { loadGrow(); const v = (view.current = new EditorView({ parent: host.current! })); return () => { v.destroy(); view.current = undefined } }, [])
  const kept = useRef(project)
  useEffect(() => {
    const v = view.current!
    if (kept.current !== project) { kept.current = project; states.current.clear(); here.current = '' }
    const text = docs.find((d) => d.name === file)?.text ?? ''
    if (here.current !== file) {
      if (here.current) states.current.set(here.current, v.state)
      const was = states.current.get(file)
      here.current = file
      v.setState(was && was.doc.toString() === text ? was : fresh(file, text))
      v.scrollDOM.scrollTop = 0
    } else if (v.state.doc.toString() !== text) v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: text }, selection: { anchor: Math.min(v.state.selection.main.head, text.length) } })
  }, [project, file, docs]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { view.current!.dispatch({ effects: setMarks.of(marks.filter((m) => m.file === file)) }) }, [marks, file, project])

  useImperativeHandle(ref, () => ({
    focus: () => view.current?.focus(),
    find() { const v = view.current!; v.focus(); openSearchPanel(v) },
    goTo(n) { const v = view.current!, l = v.state.doc.line(Math.max(1, Math.min(v.state.doc.lines, n))); v.dispatch({ selection: { anchor: l.from + /^\s*/.exec(l.text)![0].length }, effects: EditorView.scrollIntoView(l.from, { y: 'center' }) }); v.focus() },
    insert(text) {
      const v = view.current!, { head } = v.state.selection.main, line = v.state.doc.lineAt(head), last = head === 0 && v.state.doc.lines > 3 ? spot(v.state, kindOf(here.current)) : line
      const pad = /^\s*/.exec(last.text)![0] + (/[{:]\s*$|<(?:body|main|div|section|nav)[^>]*>\s*$/.test(last.text) ? v.state.facet(indentUnit) : ''), empty = !last.text.trim()
      const body = text.split('\n').map((l) => (l ? pad + l : l)).join('\n'), insert = (empty ? '' : '\n') + body, from = empty ? last.from : last.to
      v.dispatch({ changes: { from, to: last.to, insert }, selection: { anchor: from + insert.length }, scrollIntoView: true, userEvent: 'input' })
      v.focus()
    },
  }))
  return <div className="cx-cm bx-pad" ref={host} />
})

// Where a piece goes when nobody has clicked into the code yet.
function spot(s: EditorState, kind: string) {
  for (let n = s.doc.lines; n > 1; n--) { const l = s.doc.line(n); if (kind === 'html' ? /^\s*<script|<\/body/.test(l.text) && !/<script/.test(s.doc.line(n - 1).text) : l.text.trim()) return kind === 'html' ? s.doc.line(n - 1) : l }
  return s.doc.line(s.doc.lines)
}
