// The program's own window: tkinter, a Streamlit or Gradio page, a Flask page or a game.
import { CSSProperties, Fragment, ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Item, Look, Part, Press, Widget } from '../python/ui'
import { paint } from './gamePaint'
import '../appwindow.css'

export type Send = (p: Press) => void
interface Props { look: Look; send?: Send; playing?: boolean; onPlay?: () => void; onStop?: () => void }

export default function AppWindow({ look, send, playing, onPlay, onStop }: Props) {
  const title = look.title || (look.kind === 'web' ? 'App' : 'Window')
  return (
    <div className={`aw aw-${look.kind} ${send || playing ? 'live' : ''}`} data-look={look.kind}>
      <header><i /><i /><i /><b>{look.kind === 'html' ? look.url : title}</b>
        {playing ? <button className="aw-play on" onClick={onStop}>Stop</button> : onPlay && <button className="aw-play" onClick={onPlay}><svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 3l15 9-15 9z" /></svg>Play it</button>}
      </header>
      {look.kind === 'tk' ? <Tk look={look} send={send} /> : look.kind === 'web' ? <Web look={look} send={send} /> : look.kind === 'html' ? <Html look={look} send={send} /> : <Game look={look} send={playing ? send : undefined} onPlay={playing ? undefined : onPlay} />}
    </div>
  )
}

// ---- Games -----------------------------------------------------------------------
function Game({ look, send, onPlay }: { look: Extract<Look, { kind: 'game' }>; send?: Send; onPlay?: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const draw = () => {
    const c = ref.current, g = c?.getContext('2d')
    if (!c || !g) return
    const k = Math.min(2, window.devicePixelRatio || 1)
    if (c.width !== look.w * k || c.height !== look.h * k) { c.width = look.w * k; c.height = look.h * k }
    g.setTransform(k, 0, 0, k, 0, 0); g.globalAlpha = 1
    paint(g, look.ops, () => requestAnimationFrame(draw))
  }
  useLayoutEffect(draw)
  useKeys(send)
  useEffect(() => { if (send) ref.current?.focus({ preventScroll: true }) }, [!!send]) // eslint-disable-line react-hooks/exhaustive-deps
  const at = (e: React.PointerEvent): [number, number] => { const b = ref.current!.getBoundingClientRect(); return [Math.round((e.clientX - b.left) * look.w / b.width), Math.round((e.clientY - b.top) * look.h / b.height)] }
  return (
    <div className="aw-game">
      <canvas ref={ref} tabIndex={0} style={{ width: look.w, aspectRatio: `${look.w} / ${look.h}` }} aria-label={`Game: ${look.title}`}
        onPointerDown={(e) => { if (!send) return onPlay?.(); e.currentTarget.setPointerCapture(e.pointerId); send({ do: 'click', value: [...at(e), e.button + 1] }) }}
        onPointerUp={(e) => send?.({ do: 'release', value: [...at(e), e.button + 1] })} onPointerMove={(e) => send?.({ do: 'move', value: at(e) })} onContextMenu={(e) => e.preventDefault()} />
      {send && <Pad send={send} />}
    </div>
  )
}
// Arrow keys for fingers.
function Pad({ send }: { send: Send }) {
  const key = (k: string, d: string, name: string) => <button aria-label={name} className={'k' + name} onPointerDown={(e) => { e.preventDefault(); send({ do: 'key', value: k }) }} onPointerUp={() => send({ do: 'keyup', value: k })} onPointerLeave={() => send({ do: 'keyup', value: k })}>{d ? <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d={d} /></svg> : 'Space'}</button>
  return <div className="aw-pad">{key('ArrowLeft', 'M16 4L6 12l10 8z', 'Left')}{key('ArrowUp', 'M4 16l8-10 8 10z', 'Up')}{key('ArrowDown', 'M4 8l8 10 8-10z', 'Down')}{key('ArrowRight', 'M8 4l10 8-10 8z', 'Right')}{key(' ', '', 'Space')}</div>
}
function useKeys(send?: Send) {
  const now = useRef(send)
  now.current = send
  const on = !!send
  useEffect(() => {
    if (!on) return
    const hear = (what: 'key' | 'keyup') => (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, textarea, select, [contenteditable=true]') || e.metaKey || (e.ctrlKey && e.key !== 'Control')) return
      if (/^Arrow| |^Page|Tab|Backspace|^F\d/.test(e.key) && e.key !== 'F5' && e.key !== 'F12') e.preventDefault()
      e.stopPropagation()
      if (!e.repeat) now.current?.({ do: what, value: e.key })
    }
    const d = hear('key'), u = hear('keyup')
    window.addEventListener('keydown', d, true); window.addEventListener('keyup', u, true)
    return () => { window.removeEventListener('keydown', d, true); window.removeEventListener('keyup', u, true) }
  }, [on])
}

// ---- tkinter ---------------------------------------------------------------------
const num = (v: unknown, d = 0) => { const n = parseFloat(String(v ?? '')); return Number.isFinite(n) ? n : d }
const str = (v: unknown) => (v === undefined || v === null ? '' : String(v))
function color(c: unknown): string | undefined {
  const s = str(c).trim()
  if (!s) return undefined
  const gray = /^gr[ae]y(\d+)$/i.exec(s)
  if (gray) { const v = Math.round(Number(gray[1]) * 2.55); return `rgb(${v} ${v} ${v})` }
  if (/^System/i.test(s)) return undefined
  return s.replace(/\s+/g, '').replace(/^([a-z]+?)\d$/i, '$1')
}
function font(f: unknown): CSSProperties {
  if (!f) return {}
  let parts = Array.isArray(f) ? f.map(str) : []
  if (!parts.length) { const m = /^\{?([A-Za-z ]*?)\}?\s*(-?\d+)?\s*([a-z ]*)$/.exec(str(f)); parts = m ? [m[1], m[2] ?? '', m[3]] : [] }
  const size = num(parts[1], 10), style = parts.slice(2).join(' ')
  return { fontFamily: parts[0] ? `"${parts[0]}", Arial, sans-serif` : undefined, fontSize: size < 0 ? -size : size * 1.33, fontWeight: /bold/.test(style) ? 700 : undefined, fontStyle: /italic/.test(style) ? 'italic' : undefined, textDecoration: /underline/.test(style) ? 'underline' : /overstrike/.test(style) ? 'line-through' : undefined }
}
const pair = (v: unknown): [number, number] => (Array.isArray(v) ? [num(v[0]), num(v[1] ?? v[0])] : [num(v), num(v)])

function Tk({ look, send }: { look: Extract<Look, { kind: 'tk' }>; send?: Send }) {
  const fields = useRef<Record<number, string>>({})
  const give: Send | undefined = send && ((p) => { const f = fields.current; fields.current = {}; send(Object.keys(f).length ? { ...p, fields: f } as Press : p) })
  useKeys(look.keys ? give : undefined)
  const [shut, setShut] = useState<string>('')
  const boxes = look.boxes.length ? JSON.stringify(look.boxes) : ''
  return (
    <div className="aw-tk">
      {look.windows.map((w, i) => (
        <div key={w.id} className={`tk-win ${i ? 'extra' : ''}`} style={{ width: w.opts.width ? num(w.opts.width) : undefined, height: w.opts.height ? num(w.opts.height) : undefined, background: color(w.opts.background), padding: `${num(w.opts.pady)}px ${num(w.opts.padx)}px` }}>
          {i > 0 && <div className="tk-bar"><b>{str((w as unknown as { title: string }).title)}</b><button onClick={() => give?.({ id: w.id, do: 'close', label: 'You closed the window' })} aria-label="Close">×</button></div>}
          {!!(w as { menu?: unknown }).menu && <MenuBar menu={(w as unknown as { menu: MenuT }).menu} send={give} />}
          <Kids w={w} send={give} fields={fields} />
        </div>
      ))}
      {!look.windows.length && <p className="tk-gone">The window is closed</p>}
      {boxes && boxes !== shut && <div className="tk-box"><div>{look.boxes.slice(-1).map((b, i) => <Fragment key={i}><b className={b.icon}>{b.title}</b><p>{b.text}</p></Fragment>)}<button onClick={() => { setShut(boxes); give?.({ do: 'box', label: 'You pressed OK' }) }}>OK</button></div></div>}
    </div>
  )
}
interface MenuT { id: number; rows: { kind: string; label: string; menu?: MenuT }[] }
function MenuBar({ menu, send }: { menu: MenuT; send?: Send }) {
  const [open, setOpen] = useState(-1)
  return <div className="tk-menu" onMouseLeave={() => setOpen(-1)}>{menu.rows.map((r, i) => <div key={i}><button onClick={() => (r.menu ? setOpen(open === i ? -1 : i) : send?.({ id: menu.id, do: 'use', value: i, label: `You chose ${r.label}` }))}>{r.label}</button>
    {open === i && r.menu && <div className="tk-drop">{r.menu.rows.map((x, j) => (x.kind === 'separator' ? <hr key={j} /> : <button key={j} onClick={() => { setOpen(-1); send?.({ id: r.menu!.id, do: 'use', value: j, label: `You chose ${x.label}` }) }}>{x.label}</button>))}</div>}</div>)}</div>
}
type Typed = React.MutableRefObject<Record<number, string>>
type W = Widget & { weights?: { r: Record<string, number>; c: Record<string, number> }; hears?: string[]; looks?: Record<string, Record<string, string>>; heads?: string[]; rows?: string[][]; tags?: Record<string, Record<string, unknown>>; tagged?: [string, number, number][] }

// Children are put down the way tkinter does it: pack in order, a grid, or exact places.
function Kids({ w, send, fields }: { w: W; send?: Send; fields: Typed }) {
  const kids = (w.kids ?? []) as W[], one = (k: W, style: CSSProperties) => <One key={k.id} w={k} style={style} send={send} fields={fields} />
  const packed = kids.filter((k) => k.place?.how === 'pack'), grid = kids.filter((k) => k.place?.how === 'grid'), placed = kids.filter((k) => k.place?.how === 'place')
  const margin = (p: Record<string, unknown>) => { const [l, r] = pair(p.padx), [t, b] = pair(p.pady); return { margin: `${t}px ${r}px ${b}px ${l}px`, padding: p.ipadx || p.ipady ? `${num(p.ipady) + 3}px ${num(p.ipadx) + 6}px` : undefined } }
  const pack = (i: number): ReactNode => {
    const k = packed[i]
    if (!k) return null
    const p = k.place!, side = str(p.side) || 'top', across = side === 'left' || side === 'right', fill = str(p.fill), more = !!p.expand && p.expand !== 'no' && p.expand !== '0', anchor = str(p.anchor)
    const wide = across ? /y|both/.test(fill) : /x|both/.test(fill), long = more && (across ? /x|both/.test(fill) : /y|both/.test(fill))
    const align = wide ? 'stretch' : (across ? (/n/.test(anchor) ? 'flex-start' : /s/.test(anchor) ? 'flex-end' : 'center') : /w/.test(anchor) ? 'flex-start' : /e/.test(anchor) ? 'flex-end' : 'center')
    const el = one(k, { ...margin(p), alignSelf: align, flex: long ? '1 1 auto' : '0 0 auto' })
    const mine = more ? <div key={k.id + 'x'} className={across ? 'tk-row' : 'tk-col'} style={{ flex: '1 1 0', justifyContent: 'center', minWidth: 0, minHeight: 0 }}>{el}</div> : el
    const rest = packed[i + 1] ? <div key={k.id + 'r'} className={`${packed[i + 1].place!.side === 'left' || packed[i + 1].place!.side === 'right' ? 'tk-row' : 'tk-col'} tk-rest`} style={more && !packed.slice(i + 1).some((x) => x.place!.expand) ? { flex: '0 1 auto' } : undefined}>{pack(i + 1)}</div> : null
    const same = packed[i + 1] && (str(packed[i + 1].place!.side) || 'top') === side // the same side again: no new box needed
    const next = same ? pack(i + 1) : rest
    return side === 'right' || side === 'bottom' ? <>{same ? next : <>{next}</>}{mine}</> : <>{mine}{next}</>
  }
  const cols = Math.max(0, ...grid.map((k) => num(k.place!.column) + num(k.place!.columnspan, 1))), rows = Math.max(0, ...grid.map((k) => num(k.place!.row) + num(k.place!.rowspan, 1)))
  const track = (n: number, m?: Record<string, number>) => Array.from({ length: n }, (_, i) => (m?.[i] ? `minmax(auto, ${m[i]}fr)` : 'auto')).join(' ')
  const first = str(packed[0]?.place?.side) || 'top'
  return (
    <>
      {packed.length > 0 && <div className={`${first === 'left' || first === 'right' ? 'tk-row' : 'tk-col'} tk-fill ${first === 'right' || first === 'bottom' ? 'tk-end' : ''}`}>{pack(0)}</div>}
      {grid.length > 0 && <div className="tk-grid" style={{ gridTemplateColumns: track(cols, w.weights?.c), gridTemplateRows: track(rows, w.weights?.r), ...(w.weights && Object.values(w.weights.c).some(Boolean) ? { width: '100%' } : {}), ...(w.weights && Object.values(w.weights.r).some(Boolean) ? { height: '100%' } : {}) }}>{grid.map((k) => {
        const p = k.place!, s = str(p.sticky), axis = (a: RegExp, b: RegExp) => (a.test(s) && b.test(s) ? 'stretch' : a.test(s) ? 'start' : b.test(s) ? 'end' : 'center')
        return one(k, { ...margin(p), gridColumn: `${num(p.column) + 1} / span ${num(p.columnspan, 1)}`, gridRow: `${num(p.row) + 1} / span ${num(p.rowspan, 1)}`, justifySelf: axis(/w/, /e/), alignSelf: axis(/n/, /s/) })
      })}</div>}
      {placed.map((k) => {
        const p = k.place!, a = str(p.anchor) || 'nw', fx = /w/.test(a) ? 0 : /e/.test(a) ? -100 : -50, fy = /n/.test(a) ? 0 : /s/.test(a) ? -100 : -50
        return one(k, { position: 'absolute', left: `calc(${num(p.relx) * 100}% + ${num(p.x)}px)`, top: `calc(${num(p.rely) * 100}% + ${num(p.y)}px)`, transform: a === 'nw' ? undefined : `translate(${a === 'n' || a === 's' || a === 'center' ? -50 : fx}%, ${a === 'w' || a === 'e' || a === 'center' ? -50 : fy}%)`, width: p.relwidth ? `${num(p.relwidth) * 100}%` : p.width ? num(p.width) : undefined, height: p.relheight ? `${num(p.relheight) * 100}%` : p.height ? num(p.height) : undefined })
      })}
    </>
  )
}

function One({ w, style, send, fields }: { w: W; style: CSSProperties; send?: Send; fields: Typed }) {
  const o = w.opts, off = o.state === 'disabled', words = w.text ?? ''
  const look: CSSProperties = { ...font(o.font), background: color(o.background), color: color(o.foreground), ...style, textAlign: str(o.justify) as CSSProperties['textAlign'] || undefined, cursor: o.cursor ? 'pointer' : undefined }
  const relief = str(o.relief), bd = num(o.borderwidth, relief && relief !== 'flat' ? 2 : 0)
  if (bd && w.type !== 'button') Object.assign(look, { border: `${bd}px ${relief === 'solid' ? 'solid #444' : relief === 'sunken' ? 'inset #ddd' : relief === 'groove' ? 'groove #ddd' : relief === 'ridge' ? 'ridge #ddd' : relief ? 'outset #eee' : 'solid transparent'}` })
  if (o.padx && !style.padding) look.paddingInline = num(o.padx) + 2
  if (o.pady && !style.padding) look.paddingBlock = num(o.pady) + 2
  const press = (what: string, value?: unknown, label?: string) => send?.({ id: w.id, do: what, value, label })
  const hears = w.hears ?? []
  const spot = (e: React.MouseEvent) => { const b = (e.currentTarget as HTMLElement).getBoundingClientRect(), k = (e.currentTarget as HTMLElement).offsetWidth / (b.width || 1); return [Math.round((e.clientX - b.left) * k), Math.round((e.clientY - b.top) * k)] }
  const mouse = { onClick: hears.includes('click') ? (e: React.MouseEvent) => press('click', [...spot(e), 1], 'You clicked') : undefined, onContextMenu: hears.includes('click') ? (e: React.MouseEvent) => { e.preventDefault(); press('click', [...spot(e), 3], 'You right-clicked') } : undefined, onDoubleClick: hears.includes('double') ? (e: React.MouseEvent) => press('double', [...spot(e), 1]) : undefined, onMouseEnter: hears.includes('Enter') ? () => press('Enter') : undefined, onMouseLeave: hears.includes('Leave') ? () => press('Leave') : undefined }
  const image = o.image as { png?: string; svg?: string; w: number; h: number } | undefined
  const pic = image && typeof image === 'object' ? (image.png ? <img src={`data:image/png;base64,${image.png}`} alt="" /> : image.svg ? <svg width={image.w} height={image.h} dangerouslySetInnerHTML={{ __html: image.svg }} /> : null) : null
  const ch = (n: unknown) => (n ? `calc(${Math.abs(num(n))}ch + 10px)` : undefined)
  const anchor = str(o.anchor), just = /w/.test(anchor) ? 'flex-start' : /e/.test(anchor) ? 'flex-end' : 'center'
  switch (w.type) {
    case 'label': return <div className="tk-label" style={{ minWidth: ch(o.width), minHeight: o.height ? `${num(o.height) * 1.35}em` : undefined, maxWidth: o.wraplength ? num(o.wraplength) : undefined, whiteSpace: o.wraplength ? 'pre-wrap' : 'pre', justifyContent: just, ...look }} {...mouse}>{pic}{(!pic || !!o.compound) && words}</div>
    case 'button': return <button type="button" className={`tk-button ${o.themed ? 'themed' : ''} ${relief}`} disabled={off} style={{ minWidth: ch(o.width), minHeight: o.height ? `${num(o.height) * 1.35 + 0.6}em` : undefined, '--hot': color(o.activebackground), ...look, borderWidth: o.borderwidth !== undefined ? num(o.borderwidth) : undefined } as CSSProperties} onClick={() => press('use', undefined, `You clicked ${words ? `“${words}”` : 'the button'}`)} onMouseEnter={mouse.onMouseEnter} onMouseLeave={mouse.onMouseLeave}>{pic}{(!pic || !!o.compound) && words}</button>
    case 'check': case 'radio': return o.indicatoron === 0 || o.indicatoron === false ? <button type="button" className={`tk-button ${w.value ? 'sunken' : ''}`} style={look} onClick={() => press('use', undefined, `You chose “${words}”`)}>{words}</button>
      : <label className="tk-check" style={look}><input type={w.type === 'check' ? 'checkbox' : 'radio'} checked={!!w.value} disabled={off} onChange={() => press('use', undefined, `You chose “${words}”`)} />{words}</label>
    case 'entry': case 'spin': case 'combo': return <Entry w={w} look={look} send={send} fields={fields} />
    case 'text': return <TextBox w={w} look={look} fields={fields} send={send} />
    case 'scale': { const up = o.orient !== 'horizontal' && !o.themed; return <div className={`tk-scale ${up ? 'up' : ''}`} style={look}>{!!o.label && <span>{str(o.label)}</span>}{o.showvalue !== 0 && !o.themed && <output>{str(w.value)}</output>}<Slide min={num(o.from)} max={num(o.to, 100)} step={num(o.resolution, 1) || 0.01} value={num(w.value)} long={num(o.length, 110)} up={up} onDone={(v) => press('use', v, `You moved it to ${v}`)} /></div> }
    case 'list': return <div className="tk-list" role="listbox" style={{ width: ch(o.width || 20), height: `${num(o.height, 10) * 1.45}em`, ...look }}>{(w.list ?? []).map((r, i) => <div key={i} role="option" aria-selected={(w.value as number[]).includes(i)} className={(w.value as number[]).includes(i) ? 'on' : ''} style={{ background: color(w.looks?.[i]?.bg), color: color(w.looks?.[i]?.fg) }} onClick={() => press('use', i, `You picked “${r}”`)} onDoubleClick={hears.includes('double') ? () => press('double', [0, 0, 1]) : undefined}>{r || '\u00a0'}</div>)}</div>
    case 'choose': return <select className="tk-select" style={look} value={str(w.value)} onChange={(e) => press('use', e.target.value, `You chose “${e.target.value}”`)}>{[...new Set([str(w.value), ...(w.list ?? [])])].map((x) => <option key={x}>{x}</option>)}</select>
    case 'canvas': return <Canvas w={w} look={look} press={press}><Kids w={w} send={send} fields={fields} /></Canvas>
    case 'progress': return <div className={`tk-progress ${o.moving ? 'moving' : ''}`} style={{ width: num(o.length, 110), ...look }}><i style={{ width: `${Math.min(1, num(w.value)) * 100}%` }} /></div>
    case 'line': return <div className={`tk-line ${o.orient === 'vertical' ? 'up' : ''}`} style={style} />
    case 'scrollbar': return null
    case 'tabs': { const kids = (w.kids ?? []) as W[], at = num(w.value); return <div className="tk-tabs" style={look}><nav>{(w.list ?? []).map((n, i) => <button key={i} type="button" className={i === at ? 'on' : ''} onClick={() => press('use', i, `You opened “${n}”`)}>{n}</button>)}</nav>{kids[at] && <div className="tk-page"><Kids w={{ ...w, kids: [kids[at]] }} send={send} fields={fields} /></div>}</div> }
    case 'table': return <div className="tk-table" style={{ ...look, maxHeight: num(o.height, 10) * 26 + 30 }}><table><thead><tr>{w.heads!.map((h, i) => <th key={i}>{h}</th>)}</tr></thead><tbody>{w.rows!.map((r) => <tr key={r[0]} className={(w.value as string[]).includes(r[0]) ? 'on' : ''} onClick={() => press('use', r[0], 'You picked a row')}>{r.slice(1).map((c, i) => <td key={i}>{c}</td>)}</tr>)}</tbody></table></div>
    default: { // frames
      const box = <div className={w.type === 'labelframe' ? 'tk-group' : 'tk-frame'} style={{ width: o.width && !(w.kids?.length) ? num(o.width) : undefined, height: o.height && !(w.kids?.length) ? num(o.height) : undefined, ...look }} {...mouse}>{w.type === 'labelframe' && <span className="tk-legend">{words}</span>}<Kids w={w} send={send} fields={fields} /></div>
      return box
    }
  }
}

function Entry({ w, look, send, fields }: { w: W; look: CSSProperties; send?: Send; fields: Typed }) {
  const o = w.opts, [v, setV] = useState(str(w.value)), list = w.type === 'combo'
  useEffect(() => { setV(str(w.value)) }, [w.value, w.id])
  const keys = (w.hears ?? []).some((h) => h === 'key' || h === 'keyup')
  const style: CSSProperties = { width: `calc(${num(o.width, 20)}ch + 12px)`, ...look }
  if (list && o.state === 'readonly') return <select className="tk-select" style={style} value={v} onChange={(e) => send?.({ id: w.id, do: 'use', value: e.target.value, label: `You chose “${e.target.value}”` })}>{[...new Set([v, ...(w.list ?? [])])].map((x) => <option key={x}>{x}</option>)}</select>
  return (
    <span className="tk-entry" style={{ margin: style.margin, alignSelf: style.alignSelf, justifySelf: style.justifySelf, gridColumn: style.gridColumn, gridRow: style.gridRow, flex: style.flex, position: style.position, left: style.left, top: style.top, transform: style.transform }}>
      <input type={o.show ? 'password' : 'text'} value={v} disabled={o.state === 'disabled'} readOnly={o.state === 'readonly'} list={list ? `tkl${w.id}` : undefined} style={{ ...style, margin: 0, position: undefined, left: undefined, top: undefined, transform: undefined, width: style.flex === '1 1 auto' || style.alignSelf === 'stretch' || style.justifySelf === 'stretch' ? '100%' : style.width }}
        onChange={(e) => { setV(e.target.value); fields.current[w.id] = e.target.value; if (list && w.list?.includes(e.target.value)) send?.({ id: w.id, do: 'use', value: e.target.value }) }}
        onKeyUp={(e) => { if (keys && !e.ctrlKey && !e.metaKey) send?.({ id: w.id, do: 'key', value: e.key, label: e.key === 'Enter' ? 'You pressed Enter' : `You typed “${v}”` }) }}
        onBlur={() => { if (o.textvariable !== undefined && fields.current[w.id] !== undefined) send?.({ id: w.id, do: 'typed', label: `You typed “${v}”` }) }} />
      {list && <datalist id={`tkl${w.id}`}>{w.list?.map((x) => <option key={x} value={x} />)}</datalist>}
      {w.type === 'spin' && <span className="tk-spin"><button type="button" aria-label="More" onClick={() => send?.({ id: w.id, do: 'use', value: 1 })}>▴</button><button type="button" aria-label="Less" onClick={() => send?.({ id: w.id, do: 'use', value: -1 })}>▾</button></span>}
    </span>
  )
}
function TextBox({ w, look, send, fields }: { w: W; look: CSSProperties; send?: Send; fields: Typed }) {
  const o = w.opts, [v, setV] = useState(str(w.value))
  useEffect(() => { setV(str(w.value)) }, [w.value, w.id])
  const size: CSSProperties = { width: `min(100%, calc(${num(o.width, 48)}ch + 12px))`, height: `${num(o.height, 12) * 1.4 + 0.5}em`, ...look }
  if (w.tagged?.length) { // colored words
    const marks = [...new Set([0, v.length, ...w.tagged.flatMap((t) => [t[1], t[2]])])].filter((n) => n <= v.length).sort((a, b) => a - b)
    return <div className="tk-text" style={size}>{marks.slice(0, -1).map((a, i) => { const s: CSSProperties = {}; for (const [n, from, to] of w.tagged!) if (a >= from && a < to) { const t = w.tags?.[n] ?? {}; Object.assign(s, font(t.font), { color: color(t.foreground), background: color(t.background) }) } return <span key={a} style={s}>{v.slice(a, marks[i + 1])}</span> })}</div>
  }
  return <textarea className="tk-text" style={size} value={v} readOnly={o.state === 'disabled'} onChange={(e) => { setV(e.target.value); fields.current[w.id] = e.target.value }} onKeyUp={(e) => { if ((w.hears ?? []).some((h) => /key/.test(h))) send?.({ id: w.id, do: 'key', value: e.key }) }} />
}
function Slide({ min, max, step, value, long, up, onDone }: { min: number; max: number; step: number; value: number; long?: number; up?: boolean; onDone: (v: number) => void }) {
  const [v, setV] = useState(value)
  useEffect(() => setV(value), [value])
  const done = () => { if (v !== value) onDone(v) }
  return <input type="range" min={Math.min(min, max)} max={Math.max(min, max)} step={step} value={v} style={{ width: up ? 22 : long, height: up ? long : undefined, writingMode: up ? 'vertical-lr' : undefined }} onChange={(e) => setV(Number(e.target.value))} onPointerUp={done} onKeyUp={done} onBlur={done} />
}

function Canvas({ w, look, press, children }: { w: W; look: CSSProperties; press: (what: string, value?: unknown, label?: string) => void; children: ReactNode }) {
  const wide = num(w.opts.width, 378), high = num(w.opts.height, 265), hears = w.hears ?? [], ref = useRef<SVGSVGElement>(null), down = useRef(false), last = useRef(0)
  const at = (e: React.PointerEvent) => { const b = ref.current!.getBoundingClientRect(); return [Math.round((e.clientX - b.left) * wide / b.width), Math.round((e.clientY - b.top) * high / b.height), e.button >= 0 ? e.button + 1 : 1] }
  const move = (e: React.PointerEvent) => { const what = down.current ? 'drag' : 'move'; if (!hears.includes(what) || e.timeStamp - last.current < 16) return; last.current = e.timeStamp; press(what, at(e)) }
  return (
    <div className="tk-canvas" style={{ background: '#f0f0f0', ...look, width: look.alignSelf === 'stretch' ? undefined : wide, height: look.flex === '1 1 auto' ? undefined : high, minWidth: wide, minHeight: high }}>
      <svg ref={ref} viewBox={`0 0 ${wide} ${high}`} width={wide} height={high} style={{ touchAction: hears.includes('drag') ? 'none' : undefined }}
        onPointerDown={(e) => { down.current = true; if (hears.includes('drag')) e.currentTarget.setPointerCapture(e.pointerId); if (hears.includes('click')) press('click', at(e), 'You clicked the drawing') }}
        onPointerUp={(e) => { down.current = false; if (hears.includes('release')) press('release', at(e)) }} onPointerMove={move} onContextMenu={(e) => hears.length && e.preventDefault()}>
        {(w.items ?? []).map((i) => <Shape key={i.id} i={i} />)}
      </svg>
      {children}
    </div>
  )
}
function Shape({ i }: { i: Item }) {
  const a = i.at, o = i as unknown as Record<string, unknown>, line = color(o.outline), fill = color(o.fill) ?? 'none', w = num(o.width, 1)
  const pts = Array.from({ length: a.length / 2 }, (_, n) => [a[n * 2], a[n * 2 + 1]]), dash = o.dash ? str(o.dash) : undefined
  const edge = { stroke: 'outline' in o ? line ?? 'none' : '#000', strokeWidth: w, strokeDasharray: dash }
  switch (i.type) {
    case 'line': { const c = color(o.fill) ?? '#000', d = o.smooth && pts.length > 2 ? soft(pts) : 'M' + pts.map((p) => p.join(' ')).join('L'); return <g>{<path d={d} fill="none" stroke={c} strokeWidth={w} strokeDasharray={dash} strokeLinecap={o.capstyle === 'round' ? 'round' : 'butt'} strokeLinejoin="round" />}{o.arrow && o.arrow !== 'none' ? <Arrow from={pts[pts.length - 2]} to={pts[pts.length - 1]} c={c} w={w} /> : null}{o.arrow === 'both' ? <Arrow from={pts[1]} to={pts[0]} c={c} w={w} /> : null}</g> }
    case 'rect': return <rect x={Math.min(a[0], a[2])} y={Math.min(a[1], a[3])} width={Math.abs(a[2] - a[0])} height={Math.abs(a[3] - a[1])} fill={fill} {...edge} />
    case 'oval': return <ellipse cx={(a[0] + a[2]) / 2} cy={(a[1] + a[3]) / 2} rx={Math.abs(a[2] - a[0]) / 2} ry={Math.abs(a[3] - a[1]) / 2} fill={fill} {...edge} />
    case 'polygon': return o.smooth ? <path d={soft(pts, true)} fill={color(o.fill) ?? '#000'} stroke={line ?? 'none'} strokeWidth={w} /> : <polygon points={pts.map((p) => p.join()).join(' ')} fill={'fill' in o ? fill : '#000'} stroke={line ?? 'none'} strokeWidth={w} />
    case 'arc': { const cx = (a[0] + a[2]) / 2, cy = (a[1] + a[3]) / 2, rx = (a[2] - a[0]) / 2, ry = (a[3] - a[1]) / 2, s = num(o.start), e = s + num(o.extent, 90), p = (d: number) => `${cx + rx * Math.cos(d * Math.PI / 180)} ${cy - ry * Math.sin(d * Math.PI / 180)}`, way = e > s ? 0 : 1; return Math.abs(e - s) >= 360 ? <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill={fill} {...edge} /> : <path d={`M${p(s)}A${rx} ${ry} 0 ${Math.abs(e - s) > 180 ? 1 : 0} ${way} ${p(e)}${o.style === 'arc' ? '' : o.style === 'chord' ? 'Z' : `L${cx} ${cy}Z`}`} fill={o.style === 'arc' ? 'none' : fill} {...edge} /> }
    case 'words': { const f = font(o.font), size = num(f.fontSize, 13.3), lines = str(o.text).split('\n'), n = str(o.anchor) || 'center', x = /w/.test(n) ? 'start' : /e/.test(n) && n !== 'center' ? 'end' : 'middle', y = a[1] + (/^n/.test(n) ? size * 0.9 : /^s/.test(n) ? -size * 0.25 - (lines.length - 1) * size * 1.2 : size * 0.35 - (lines.length - 1) * size * 0.6); return <text x={a[0]} y={y} fill={color(o.fill) ?? '#000'} textAnchor={x} style={{ fontSize: size, fontFamily: 'Arial, sans-serif', ...f }}>{lines.map((l, k) => <tspan key={k} x={a[0]} dy={k ? size * 1.2 : 0}>{l}</tspan>)}</text> }
    case 'image': { const im = o.image as { png?: string; svg?: string; w: number; h: number } | undefined, n = str(o.anchor) || 'center', iw = im?.w || 64, ih = im?.h || 64, x = a[0] - (n === 'nw' ? 0 : iw / 2), y = a[1] - (n === 'nw' ? 0 : ih / 2); return im?.svg ? <g transform={`translate(${x} ${y})`} dangerouslySetInnerHTML={{ __html: im.svg }} /> : im?.png ? <image href={`data:image/png;base64,${im.png}`} x={x} y={y} /> : null }
  }
  return null
}
function Arrow({ from, to, c, w }: { from: number[]; to: number[]; c: string; w: number }) { const a = Math.atan2(to[1] - from[1], to[0] - from[0]), s = 8 + w * 1.5, p = (d: number) => `${to[0] - s * Math.cos(a + d)},${to[1] - s * Math.sin(a + d)}`; return <polygon points={`${to[0]},${to[1]} ${p(0.38)} ${p(-0.38)}`} fill={c} /> }
function soft(p: number[][], shut = false) { const q = shut ? [...p, p[0], p[1]] : p; let d = shut ? `M${(q[0][0] + q[1][0]) / 2} ${(q[0][1] + q[1][1]) / 2}` : `M${q[0].join(' ')}`; for (let i = 1; i < q.length - 1; i++) { const end = !shut && i === q.length - 2 ? q[i + 1] : [(q[i][0] + q[i + 1][0]) / 2, (q[i][1] + q[i + 1][1]) / 2]; d += `Q${q[i].join(' ')} ${end.join(' ')}` } return d }

// ---- Streamlit and Gradio pages -----------------------------------------------------
function Web({ look, send }: { look: Extract<Look, { kind: 'web' }>; send?: Send }) {
  const side = look.parts.find((p) => p.type === 'side'), form = useRef<Record<string, unknown>>({})
  return (
    <div className={`aw-web t-${look.theme} ${side?.kids?.length ? 'sided' : ''}`}>
      {!!side?.kids?.length && <aside>{side.kids.map((p, i) => <PartView key={p.id + i} p={p} send={send} form={form} />)}</aside>}
      <main>{look.parts.filter((p) => p.type !== 'side').map((p, i) => <PartView key={p.id + i} p={p} send={send} form={form} />)}</main>
    </div>
  )
}
type Form = React.MutableRefObject<Record<string, unknown>>
function PartView({ p, send, form, inForm }: { p: Part; send?: Send; form: Form; inForm?: boolean }) {
  const kids = (x = p) => x.kids?.map((k, i) => <PartView key={k.id + i} p={k} send={send} form={form} inForm={inForm || p.type === 'form'} />)
  const set = (value: unknown, say?: string) => { if (inForm) form.current[p.id] = value; else send?.({ id: p.id, do: 'set', value, label: say ?? `You changed “${p.label}”` }) }
  const [tab, setTab] = useState(0), [open, setOpen] = useState(!!p.open)
  const name = p.label ? <span className="w-label"><Md t={str(p.label)} line /></span> : null
  switch (p.type) {
    case 'head': { const H = `h${p.level}` as 'h1'; return <><H><Md t={str(p.text)} line /></H>{!!p.line && <hr />}</> }
    case 'words': return p.html ? <div className="w-words" dangerouslySetInnerHTML={{ __html: clean(str(p.text)) }} /> : <div className={`w-words ${p.small ? 'small' : ''}`}><Md t={str(p.text)} /></div>
    case 'mono': return <pre className="w-mono">{p.text}</pre>
    case 'code': return <pre className="w-code">{p.text}</pre>
    case 'latex': return <p className="w-latex">{tex(str(p.text))}</p>
    case 'line': return <hr />
    case 'note': return <div className={`w-note ${p.kind}`}><Md t={str(p.text)} /></div>
    case 'metric': return <div className="w-metric">{name}<b>{p.text}</b>{p.delta !== null && p.delta !== undefined && <i className={p.up === null ? '' : p.up ? 'up' : 'down'}>{p.down ? '↓' : '↑'} {str(p.delta).replace(/^-/, '')}</i>}</div>
    case 'button': return <button type="button" className={`w-button ${p.main ? 'main' : ''}`} disabled={!!p.off} onClick={() => { const f = form.current; if (p.send) form.current = {}; send?.({ id: p.id, do: 'click', label: `You clicked “${p.label}”`, ...(p.send ? { fields: f } : {}) } as Press) }}><Md t={str(p.label)} line /></button>
    case 'download': return <button type="button" className="w-button" onClick={() => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([str(p.text)])); a.download = str(p.name); a.click() }}>{p.label}</button>
    case 'check': return <label className={`w-check ${p.switch ? 'switch' : ''}`}><input type="checkbox" defaultChecked={!!p.value} key={str(p.value)} onChange={(e) => set(e.target.checked)} /><Md t={str(p.label)} line /></label>
    case 'radio': return <div className={`w-radio ${p.across ? 'across' : ''}`}>{name}<div>{p.list!.map((x) => <label key={x}><input type="radio" name={p.id} defaultChecked={x === p.value} key={x + str(p.value)} onChange={() => set(x, `You chose “${x}”`)} /><Md t={x} line /></label>)}</div></div>
    case 'select': return <label className="w-field">{name}<select defaultValue={str(p.value)} key={str(p.value)} onChange={(e) => set(e.target.value, `You chose “${e.target.value}”`)}>{(p.value === null ? ['', ...p.list!] : p.list!).map((x) => <option key={x}>{x}</option>)}</select></label>
    case 'many': { const on = p.value as string[]; return <div className="w-field">{name}<div className="w-many">{p.list!.map((x) => <button type="button" key={x} className={on.includes(x) ? 'on' : ''} onClick={() => set(on.includes(x) ? on.filter((y) => y !== x) : [...on, x])}>{x}</button>)}</div></div> }
    case 'slide': { const two = Array.isArray(p.value), v = (two ? p.value : [p.value]) as number[]; return <div className="w-field w-slide">{name}<output>{v.join(' to ')}</output>{v.map((x, i) => <Slide key={i} min={num(p.min)} max={num(p.max)} step={num(p.step, 1)} value={x} onDone={(n) => set(two ? (i ? [v[0], n] : [n, v[1]]).sort((a, b) => a - b) : n, `You moved “${p.label}” to ${n}`)} />)}</div> }
    case 'type': return <Typing p={p} name={name} set={set} form={inForm ? form : undefined} />
    case 'number': return <label className="w-field">{name}<input type="number" min={p.min ?? undefined} max={p.max ?? undefined} step={p.step} defaultValue={str(p.value)} key={str(p.value)} onBlur={(e) => e.target.value !== str(p.value) && e.target.value !== '' && set(Number(e.target.value))} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} /></label>
    case 'date': case 'time': case 'color': return <label className="w-field">{name}<input type={p.type} defaultValue={str(p.value)} key={str(p.value)} onChange={(e) => e.target.value && set(e.target.value)} /></label>
    case 'file': return <label className="w-field w-file">{name}<input type="file" onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; const b = new Uint8Array(await f.arrayBuffer()); let s = ''; b.forEach((x) => { s += String.fromCharCode(x) }); set({ name: f.name, type: f.type, data: btoa(s) }, `You chose ${f.name}`) }} /><span>{p.value ? str(p.value) : 'Choose a file'}</span></label>
    case 'chat': return <Chat p={p} send={send} />
    case 'message': return <div className={`w-message ${p.who === 'user' ? 'me' : ''}`}><i>{str(p.who).slice(0, 1).toUpperCase()}</i><div>{kids()}</div></div>
    case 'table': return <div className="w-table"><table><thead><tr>{p.cols!.map((c, i) => <th key={i}>{c}</th>)}</tr></thead><tbody>{p.rows!.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className={typeof c === 'number' ? 'n' : ''}>{str(c)}</td>)}</tr>)}</tbody></table></div>
    case 'plot': return <Plot p={p} />
    case 'picture': return <figure className="w-picture"><img src={p.png ? `data:image/png;base64,${p.png}` : str(p.url)} alt={str(p.text) || 'Picture made by the program'} style={{ width: p.w ? num(p.w) : undefined }} />{!!p.text && <figcaption>{p.text}</figcaption>}</figure>
    case 'progress': return <div className="w-progress"><i style={{ width: `${Math.max(0, Math.min(1, num(p.value))) * 100}%` }} />{!!p.text && <span>{p.text}</span>}</div>
    case 'party': return <div className={`w-party ${p.kind}`} aria-hidden="true">{Array.from({ length: 14 }, (_, i) => <i key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i % 7) * 0.18}s`, background: p.kind === 'snow' ? '#BFE3FF' : ['#FF6AC6', '#8B72FF', '#38BDF8', '#FBBF24', '#34D399'][i % 5] }} />)}</div>
    case 'row': return <div className="w-row" style={{ gridTemplateColumns: p.weights!.map((w) => `minmax(0, ${w}fr)`).join(' ') }}>{p.kids!.map((k) => <div key={k.id}>{kids(k)}</div>)}</div>
    case 'tabs': return <div className="w-tabs"><nav>{p.list!.map((n, i) => <button type="button" key={i} className={i === tab ? 'on' : ''} onClick={() => setTab(i)}>{n}</button>)}</nav>{p.kids![tab] && kids(p.kids![tab])}</div>
    case 'fold': return <div className={`w-fold ${open ? 'open' : ''}`}><button type="button" onClick={() => setOpen(!open)}>{p.label}<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M4 8l8 9 8-9z" /></svg></button>{open && <div>{kids()}</div>}</div>
    case 'form': return <div className="w-form">{kids()}</div>
    case 'box': return p.line ? <div className="w-form">{kids()}</div> : <>{kids()}</>
  }
  return null
}
function Typing({ p, name, set, form }: { p: Part; name: ReactNode; set: (v: unknown, say?: string) => void; form?: Form }) {
  const [v, setV] = useState(str(p.value))
  useEffect(() => setV(str(p.value)), [p.value])
  const done = () => { if (v !== str(p.value)) set(v, `You typed “${v.slice(0, 30)}”`) }
  const on = { value: v, placeholder: str(p.hint), onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => { setV(e.target.value); if (form) form.current[p.id] = e.target.value }, onBlur: done }
  return <label className="w-field">{name}{p.tall ? <textarea {...on} rows={4} /> : <input type={p.secret ? 'password' : 'text'} {...on} onKeyDown={(e) => e.key === 'Enter' && done()} />}</label>
}
function Chat({ p, send }: { p: Part; send?: Send }) {
  const [v, setV] = useState('')
  const go = () => { if (v.trim()) { send?.({ id: p.id, do: 'set', value: v, label: `You wrote “${v.slice(0, 30)}”` }); setV('') } }
  return <div className="w-chat"><input value={v} placeholder={str(p.hint)} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && go()} /><button type="button" aria-label="Send" onClick={go}><svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M3 20l19-8L3 4v6l12 2-12 2z" /></svg></button></div>
}
const HUES = ['#4F7CFF', '#FF6AC6', '#F59E0B', '#10B981', '#8B5CF6', '#06B6D4', '#EF4444', '#84CC16']
function Plot({ p }: { p: Part }) {
  const lines = Object.entries(p.lines as Record<string, (number | null)[]>), labels = p.labels as string[], W = 560, H = num(p.h, 240), L = 46, B = 26, dots = p.kind === 'dots' || p.kind === 'map'
  const all = lines.flatMap(([, v]) => v).filter((v): v is number => v !== null)
  if (!all.length) return null
  const xs = labels.map(Number), byNumber = dots && xs.every(Number.isFinite)
  let lo = Math.min(...all), hi = Math.max(...all)
  if (!dots) lo = Math.min(0, lo); if (!dots && p.kind !== 'bar' && Math.min(...all) > hi * 0.5) lo = Math.min(...all) - (hi - Math.min(...all)) * 0.2
  if (hi === lo) hi = lo + 1
  const step = nice((hi - lo) / 4), y0 = Math.floor(lo / step) * step, y1 = Math.ceil(hi / step) * step, n = labels.length
  const Y = (v: number) => 8 + (H - B - 8) * (1 - (v - y0) / (y1 - y0 || 1)), x0 = Math.min(...xs), x1 = Math.max(...xs)
  const X = (i: number) => (byNumber ? L + 10 + (W - L - 20) * ((xs[i] - x0) / (x1 - x0 || 1)) : p.kind === 'bar' ? L + (W - L) * ((i + 0.5) / n) : L + (W - L - 10) * (n > 1 ? i / (n - 1) : 0.5))
  const every = Math.ceil(n / 8), slot = (W - L) / n * 0.72 / lines.length
  return (
    <div className="w-plot"><svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Chart of ${lines.map(([k]) => k).join(', ')}`}>
      {Array.from({ length: Math.round((y1 - y0) / step) + 1 }, (_, i) => y0 + i * step).map((v) => <g key={v}><line x1={L} x2={W} y1={Y(v)} y2={Y(v)} className="g" /><text x={L - 7} y={Y(v) + 4} textAnchor="end">{short(v)}</text></g>)}
      {labels.map((l, i) => (i % every ? null : <text key={i} x={X(i)} y={H - 6} textAnchor="middle">{l.length > 9 ? l.slice(0, 8) + '…' : l}</text>))}
      {lines.map(([k, v], s) => {
        const c = HUES[s % 8], pts = v.map((q, i) => (q === null ? null : [X(i), Y(q)])).filter(Boolean) as number[][]
        if (p.kind === 'bar') return v.map((q, i) => q !== null && <rect key={k + i} x={X(i) - (slot * lines.length) / 2 + s * slot} width={slot * 0.94} y={Math.min(Y(q), Y(0))} height={Math.abs(Y(q) - Y(0))} rx="3" fill={c}><title>{`${labels[i]}: ${q}`}</title></rect>)
        if (dots) return pts.map((q, i) => <circle key={k + i} cx={q[0]} cy={q[1]} r="4.500" fill={c} opacity=".8" />)
        const d = 'M' + pts.map((q) => q.map((z) => z.toFixed(1)).join(' ')).join('L')
        return <g key={k}>{p.kind === 'area' && <path d={`${d}L${pts[pts.length - 1][0]} ${Y(y0)}L${pts[0][0]} ${Y(y0)}Z`} fill={c} opacity=".25" />}<path d={d} fill="none" stroke={c} strokeWidth="2.500" strokeLinejoin="round" /></g>
      })}
    </svg>{lines.length > 1 && <div className="w-key">{lines.map(([k], i) => <span key={k}><i style={{ background: HUES[i % 8] }} />{k}</span>)}</div>}</div>
  )
}
const nice = (v: number) => { const p = 10 ** Math.floor(Math.log10(v || 1)), m = v / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p }
const short = (v: number) => (Math.abs(v) >= 1e6 ? `${+(v / 1e6).toFixed(1)}M` : Math.abs(v) >= 1e4 ? `${+(v / 1e3).toFixed(1)}k` : String(+v.toPrecision(4)))

// Just enough markdown.
function Md({ t, line }: { t: string; line?: boolean }) {
  const s = t.replace(/:([a-z_]+)\[([^\]]*)\]/g, '$2')
  const inline = (x: string): ReactNode[] => x.split(/(\*\*.+?\*\*|`[^`]+`|\*[^*\s][^*]*\*|~~.+?~~|\$[^$]+\$|!?\[[^\]]*\]\([^)]+\))/).map((b, i) => {
    if (b.startsWith('**')) return <b key={i}>{inline(b.slice(2, -2))}</b>
    if (b.startsWith('`')) return <code key={i}>{b.slice(1, -1)}</code>
    if (b.startsWith('~~')) return <s key={i}>{b.slice(2, -2)}</s>
    if (b.startsWith('$') && b.length > 2) return <i key={i}>{tex(b.slice(1, -1))}</i>
    const link = /^\[([^\]]*)\]\(([^)]+)\)$/.exec(b)
    if (link) return <span key={i} className="w-link" title={link[2]}>{link[1]}</span>
    if (b.length > 2 && b.startsWith('*') && b.endsWith('*')) return <em key={i}>{b.slice(1, -1)}</em>
    return b
  })
  if (line) return <>{inline(s)}</>
  return <>{s.split(/\n{2,}|\n(?=\s*(?:[-*#>]|\d+\.)\s)/).filter((x) => x.trim()).map((b, i) => {
    const x = b.trim(), h = /^(#{1,6})\s+(.*)$/s.exec(x), li = /^(?:[-*]|\d+\.)\s+/.test(x)
    if (/^(---+|\*\*\*+)$/.test(x)) return <hr key={i} />
    if (h) { const H = `h${Math.min(6, h[1].length)}` as 'h1'; return <H key={i}>{inline(h[2])}</H> }
    if (x.startsWith('```')) return <pre key={i} className="w-code">{x.replace(/^```\w*\n?|```$/g, '')}</pre>
    if (x.startsWith('|')) { const rows = x.split('\n').filter((r) => !/^\|[\s:|-]+\|?$/.test(r)).map((r) => r.replace(/^\||\|$/g, '').split('|')); return <div key={i} className="w-table"><table><tbody>{rows.map((r, j) => <tr key={j}>{r.map((c, k) => (j ? <td key={k}>{inline(c.trim())}</td> : <th key={k}>{inline(c.trim())}</th>))}</tr>)}</tbody></table></div> }
    if (li) return <p key={i} className="w-li"><span>{/^\d+\./.exec(x)?.[0] ?? '•'}</span><span>{inline(x.replace(/^(?:[-*]|\d+\.)\s+/, ''))}</span></p>
    if (x.startsWith('>')) return <blockquote key={i}>{inline(x.replace(/^>\s?/gm, ''))}</blockquote>
    return <p key={i}>{inline(x)}</p>
  })}</>
}
const GREEK: Record<string, string> = { alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', theta: 'θ', lambda: 'λ', mu: 'μ', pi: 'π', sigma: 'σ', omega: 'ω', Delta: 'Δ', Sigma: 'Σ', sum: '∑', int: '∫', infty: '∞', times: '×', cdot: '·', div: '÷', pm: '±', leq: '≤', geq: '≥', neq: '≠', approx: '≈', sqrt: '√', to: '→', rightarrow: '→', partial: '∂' }
const UP: Record<string, string> = { 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹', n: 'ⁿ', i: 'ⁱ', '-': '⁻', '+': '⁺' }, LOW: Record<string, string> = { 0: '₀', 1: '₁', 2: '₂', 3: '₃', 4: '₄', 5: '₅', 6: '₆', 7: '₇', 8: '₈', 9: '₉', n: 'ₙ', i: 'ᵢ' }
const tex = (s: string) => s.replace(/\\frac\{([^{}]*)\}\{([^{}]*)\}/g, '($1)/($2)').replace(/\\(?:text|mathrm|mathbf)\{([^}]*)\}/g, '$1').replace(/\\([A-Za-z]+)/g, (_, n: string) => GREEK[n] ?? n).replace(/\^\{?([\w+-]+)\}?/g, (m, n: string) => [...n].every((c) => UP[c]) ? [...n].map((c) => UP[c]).join('') : m).replace(/_\{?([\w]+)\}?/g, (m, n: string) => [...n].every((c) => LOW[c]) ? [...n].map((c) => LOW[c]).join('') : m).replace(/[{}\\]/g, '')
function clean(h: string) { const d = new DOMParser().parseFromString(h, 'text/html'); d.querySelectorAll('script, iframe, object, embed, link, base, meta, form').forEach((e) => e.remove()); d.querySelectorAll('*').forEach((e) => [...e.attributes].forEach((a) => { if (/^on/i.test(a.name) || /^\s*javascript:/i.test(a.value)) e.removeAttribute(a.name) })); return d.body.innerHTML }

// ---- Flask, FastAPI and other pages made of HTML ---------------------------------------
const LISTEN = `<script>addEventListener('click',function(e){var a=e.target.closest('a[href]');if(!a)return;e.preventDefault();parent.postMessage({gnPage:1,path:a.getAttribute('href'),method:'GET'},'*')});addEventListener('submit',function(e){e.preventDefault();var f=e.target,d={};new FormData(f,e.submitter).forEach(function(v,k){d[k]=String(v)});parent.postMessage({gnPage:1,path:f.getAttribute('action')||'',method:(f.method||'get').toUpperCase(),form:d},'*')})</script>`
function Html({ look, send }: { look: Extract<Look, { kind: 'html' }>; send?: Send }) {
  const ref = useRef<HTMLIFrameElement>(null), now = useRef(send)
  now.current = send
  useEffect(() => {
    const hear = (e: MessageEvent) => { const d = e.data as { gnPage?: number; path: string; method: string; form?: Record<string, string> }; if (!d?.gnPage || e.source !== ref.current?.contentWindow) return; now.current?.({ do: 'go', value: { path: d.path, method: d.method, form: d.form }, label: `You opened ${d.path || look.url}` }) }
    window.addEventListener('message', hear)
    return () => window.removeEventListener('message', hear)
  }, [look.url])
  return <iframe ref={ref} className="aw-html" title={look.url} sandbox="allow-scripts allow-forms" srcDoc={`<style>body{font:16px/1.5 system-ui,sans-serif;margin:16px;color:#1E1338;background:#fff}</style>${look.html}${LISTEN}`} />
}
