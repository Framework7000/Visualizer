// The right-hand side of the studio: narration, stage, output and player.
// Everything is sized to fit one screen.
import { AnimatePresence, motion, MotionConfig } from 'framer-motion'
import { ReactNode, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { formatValue, valueWords } from '../lang/interpreter'
import { Frame, isDict, isObj, StepKind, TreeNode, Value } from '../lang/types'
import { bare } from '../python/terminal'
import { trackIds } from './barIds'
import AppWindow, { Send } from './AppWindow'
import FitBox from './FitBox'
import { Links, Pegs } from './Links'
import { Bars, Chips, Dict, Fork, Grid, Pointer, Shelves, shown, Tree, TurtleView, Vars } from './pieces'
import { fitOutput, rowsOf } from './outputFit'
import { Answer, Art, DataTable, Ink, Learning, Linked, planOf, Spotlight, trimArt } from './scenes'
import type { Look as AppLook } from '../python/ui'
import { Look, looks } from './shapes'
import { Playback } from './usePlayback'

const KIND: Record<StepKind, string> = {
  start: 'Start', assign: 'Store', print: 'Print', check: 'Check', loop: 'Loop', update: 'Do', call: 'Call', return: 'Return', oops: 'Oops', ask: 'Ask', done: 'Done',
}

interface Props {
  java?: boolean
  frames: Frame[]
  tree: TreeNode[]
  images?: string[]
  playback: Playback
  busy?: string | null // message while the Python engine is getting ready
  empty?: ReactNode
  plain?: boolean // only the output, without the animation
  onAnswer?: (text: string) => void // the program asked something and got this answer
  app?: AppControls // the program's own window: who hears its clicks
  oops?: Oops // the code has a mistake: said at the end of the steps, or at once when there are none
}

export interface AppControls { send?: Send; now?: { ui?: AppLook; output?: string }; onPlay?: () => void; onStop?: () => void }
const INDEX_NAMES = new Set(['i', 'j', 'k', 'idx', 'index', 'pos', 'lo', 'hi', 'low', 'high', 'mid', 'left', 'right', 'start', 'end', 'min_index', 'max_index', 'pivot', 'smallest'])

export default function VizPanel({ java = false, frames, tree, images = [], playback, busy, empty, oops, plain, onAnswer, app }: Props) {
  const { index, playing, stepMs } = playback
  valueWords(java)
  const root = useRef<HTMLDivElement>(null)
  // The room shared by the picture and the output
  const [box, setBox] = useState({ w: 600, h: 400 })
  useLayoutEffect(() => {
    const el = root.current!
    const measure = () => {
      const taken = [...el.children].reduce((n, c) => n + (c.matches('.cx-note, .cx-player') ? (c as HTMLElement).offsetHeight : 0), 0)
      const next = { w: el.clientWidth, h: el.clientHeight - taken }
      setBox((b) => (b.w === next.w && b.h === next.h ? b : next))
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [plain])
  const all = useMemo(() => frames[frames.length - 1]?.output ?? [], [frames])
  const frame = frames[index] as Frame | undefined
  const end = index === frames.length - 1
  const windowed = useMemo(() => frames.some((f) => f.ui), [frames])
  const playing_ = app?.now // really being played right now
  const ids = useMemo(() => trackIds(frames), [frames])
  const look = useMemo(() => looks(frames), [frames])
  const asking = !busy && !playing && index === frames.length - 1 && frame?.ask !== undefined && onAnswer ? onAnswer : undefined
  const hasTurtle = useMemo(() => frames.some((f) => f.turtle), [frames])
  // Few, simple values: draw them big. Decided once per run so nothing jumps.
  const roomy = useMemo(() => {
    if (hasTurtle || isTree(tree) || images.length > 0) return false
    let most = 0
    for (const f of frames) {
      const vs = Object.values(f.vars)
      if (f.heap || vs.some((v) => (typeof v === 'string' && v.includes('\n')) || (isObj(v) && !!v.table) || Array.isArray(v) && (v.length > 10 || v.some((x) => typeof x === 'number' || Array.isArray(x))))) return false
      most = Math.max(most, vs.reduce<number>((n, v) => n + (Array.isArray(v) || isDict(v) ? 3 : typeof v === 'string' && v.length > 30 ? 9 : 1), 0))
    }
    return most <= 9
  }, [frames, hasTurtle, tree, images])
  const move = Math.min(0.62, (stepMs / 1000) * 0.74)
  useFlyingValues(root, frame, index, playing, move)

  return (
    <MotionConfig reducedMotion="user" transition={{ type: 'spring', duration: move, bounce: 0.1 }}>
      <div className="cx-viz" ref={root} style={{ '--move': `${move}s` } as React.CSSProperties}>
        {plain && !busy && frame ? <Output plain lines={all} all={all} fresh={false} room={box.h} width={box.w} images={images} onAnswer={asking} /> : <>
        <Narration frame={busy ? undefined : frame} index={index} oops={busy ? undefined : !frame || index === frames.length - 1 ? oops : undefined} />
        <div className="cx-stage">
          {busy ? (
            <div className="cx-busy"><div className="cx-snake"><i /><i /><i /><i /><i /></div><b>{busy}</b><span>The first run takes a few seconds.</span></div>
          ) : !frame ? (
            <div className="cx-busy">{empty}</div>
          ) : (
            <FitBox watch={playing_ ? 'app' : index} resetKey={playing_ ? 'app' : frames} roomy={roomy}>
              {windowed && (playing_?.ui ?? frame.ui) && <AppWindow look={(playing_?.ui ?? frame.ui)!} send={playing_ || (end && !playing) ? app?.send : undefined} playing={!!playing_} onPlay={end && !playing ? app?.onPlay : undefined} onStop={app?.onStop} />}
              {!playing_ && !(windowed && end) && <Stage frame={frame} prev={frames[index - 1]} before={ids[index - 1] ?? {}} frames={frames} index={index} look={look} roomy={roomy} ids={ids[index] ?? {}} tree={tree} hasTurtle={hasTurtle} images={images} last={index === frames.length - 1} app={windowed && !!frame.ui} />}
            </FitBox>
          )}
        </div>
        <Output lines={busy ? [] : playing_ ? (playing_.output ?? '').split('\n').filter((l, i, a) => l || i < a.length - 1) : frame?.output ?? []} all={playing_ ? ['', '', ''] : all} fresh={frame?.kind === 'print'} room={box.h} width={box.w} images={[]} onAnswer={asking} />
        <PlayerBar playback={playback} total={frames.length} />
        </>}
      </div>
    </MotionConfig>
  )
}

// The picture alone, for the moving demos on the home page.
export function ShowStage({ frames, tree, index }: { frames: Frame[]; tree: TreeNode[]; index: number }) {
  const ids = useMemo(() => trackIds(frames), [frames])
  const look = useMemo(() => looks(frames), [frames])
  const frame = frames[index]
  return (
    <MotionConfig reducedMotion="user" transition={{ type: 'spring', duration: 0.38, bounce: 0.18 }}>
      <FitBox watch={index} resetKey={frames} roomy={false}>
        <Stage frame={frame} prev={frames[index - 1]} before={ids[index - 1] ?? {}} frames={frames} index={index} look={look} roomy={false} ids={ids[index] ?? {}} tree={tree} hasTurtle={frames.some((f) => f.turtle)} images={[]} last={index === frames.length - 1} />
      </FitBox>
    </MotionConfig>
  )
}

export interface Oops { title: string; why: string; away?: boolean; bolt?: React.ReactNode }
function Narration({ frame, index, oops }: { frame?: Frame; index: number; oops?: Oops }) {
  if (oops) return <div className={`cx-note k-oops wrong ${oops.away ? 'away' : ''}`} role="alert"><span className="cx-kind">{oops.title}</span><div className="cx-note-text"><p title={oops.why}>{oops.why}</p></div>{oops.bolt}</div>
  const kind = frame?.kind ?? 'start'
  const loop = frame?.loop
  return (
    <div className={`cx-note k-${kind}`} aria-live="off">
      <span className="cx-kind" key={kind}>{KIND[kind]}</span>
      <div className="cx-note-text">
        <AnimatePresence initial={false} mode="popLayout">
          <motion.p key={index + (frame?.note ?? '')} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -14 }} title={frame?.note}>
            {frame?.note ?? 'Press Run to watch your code come alive.'}
          </motion.p>
        </AnimatePresence>
      </div>
      {frame?.check && (
        <motion.span key={`c${index}`} className={`cx-check ${frame.check.ok ? 'yes' : 'no'}`} initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>
          <code>{frame.check.text}</code>{formatValue(frame.check.ok)}
        </motion.span>
      )}
      {frame && frame.line > 0 && !frame.check && !loop?.total && <span className="cx-line-badge">Line {frame.line}</span>}
      {!frame?.check && loop && loop.total > 0 && kind !== 'done' && (
        <span className="cx-rounds" title={`Round ${loop.round} of ${loop.total}`}>
          {loop.total <= 10 ? Array.from({ length: loop.total }, (_, i) => <i key={i} className={i < loop.round ? 'on' : ''} />) : <em style={{ '--p': loop.round / loop.total } as React.CSSProperties} />}
          {loop.round}/{loop.total}
        </span>
      )}
    </div>
  )
}

function Stage({ frame, prev, frames, index, ids, before, tree, hasTurtle, images, last, look, roomy, app }: {
  look: Record<string, Look>; roomy: boolean
  frame: Frame; prev?: Frame; frames: Frame[]; index: number; ids: Record<string, number[]>; before: Record<string, number[]>
  tree: TreeNode[]; hasTurtle: boolean; images: string[]; last: boolean; app?: boolean
}) {
  const entries = Object.entries(frame.vars)
  const hot = frame.changed ?? []
  const lists = entries.filter((e): e is [string, Value[]] => Array.isArray(e[1]))
  const dicts = entries.filter(([, v]) => isDict(v))
  const plan = useMemo(() => planOf(frames), [frames])
  // Objects drawn as a picture of nodes and arrows do not also need a list of their fields.
  const inHeap = (v: Value) => isDict(v) && v.id !== undefined && !!plan && !!frame.heap?.[v.id]
  const art = entries.filter((e): e is [string, string] => typeof e[1] === 'string' && e[1].includes('\n') && trimArt(e[1]).length > 1)
  const tables = entries.filter(([, v]) => isObj(v) && v.table)
  const plain = entries.filter(([n, v]) => !Array.isArray(v) && !isDict(v) && !art.some(([a]) => a === n) && !(isObj(v) && v.table))
  const shape = (n: string) => look[n]?.shape ?? 'chips'
  const graphs = dicts.filter(([n]) => shape(n) === 'graph')
  const cell = (rows: string[], cols: string[], v: Value[]): [number, number] | null => {
    const [r, c] = [rows, cols].map((names) => names.map((n) => frame.vars[n]).find((x) => typeof x === 'number') as number | undefined)
    return r !== undefined && c !== undefined && Array.isArray(v[r]) && c < (v[r] as Value[]).length ? [r, c] : null
  }
  // A small program with a choice in it also shows which way the choice went.
  const forks = useMemo(() => roomy && Object.keys(look).length === 0 && frames.some((f) => f.check), [roomy, look, frames])
  const asked = forks ? frames.slice(0, index + 1).reverse().find((f) => f.check) : undefined

  // Whole numbers named like positions (i, j, mid…) point at list cells.
  const names = plain.filter(([n, v]) => Number.isInteger(v) && typeof v === 'number' && INDEX_NAMES.has(n)).map(([n]) => n)
  const flat = lists.filter(([n]) => ['bars', 'chips', 'lights'].includes(shape(n)))
  const pointersFor = (name: string, v: Value[]): Pointer[] => {
    if (v.length < 2) return []
    const touched = new Set(frame.accesses.map((a) => a.name))
    if (flat.length > 1 && touched.size > 0 && !touched.has(name)) return []
    // "for n in numbers": n rides along under the item it stands for.
    const l = frame.loop
    const ride = l?.over === name && l.item && !last && frame.vars[l.item] !== undefined && formatValue(frame.vars[l.item]) === formatValue(v[l.round - 1] ?? null) ? [{ name: l.item, index: l.round - 1, color: 1, item: true }] : []
    return [...ride, ...names.filter((n) => n !== l?.item || !ride.length).map((n) => ({ n, color: names.indexOf(n) })).map(({ n, color }) => ({ name: n, index: frame.vars[n] as number, color })).filter((p) => p.index >= 0 && p.index < v.length)]
  }
  const color = (n: string) => (names.includes(n) && flat.length ? names.indexOf(n) : null)
  const grids = lists.filter(([n, v]) => shape(n) === 'grid' && v.length > 0)
  const showTree = isTree(tree) && !plan && !Object.values(look).some((l) => l.shape === 'graph' || l.shape === 'pegs')
  // Bars need room: with a tree, a map, a grid or several lists they become plain numbers.
  const tight = showTree || graphs.length > 0 || grids.length > 0 || Object.values(look).filter((l) => l.shape === 'bars').length > 2 || Object.values(look).some((l) => l.shape === 'shelves')
  const nothing = entries.length === 0 && !forks && !hasTurtle && !showTree && images.length === 0

  const drawn = images.length > 0 ? [] : lists.filter(([n]) => shape(n) !== 'grid').map(([name, v]) => {
        const p = { name, ids: ids[name] ?? [], before: before[name], check: frame.check, finale: last, accesses: frame.accesses, pointers: pointersFor(name, v), hot: hot.includes(name) }
        if (shape(name) === 'shelves') return <Shelves key={name} name={name} rows={v} hot={p.hot} />
        return shape(name) === 'bars' && !tight ? <Bars key={name} look={look[name]} values={v as number[]} {...p} /> : <Chips key={name} values={v} lights={shape(name) === 'lights'} {...p} />
      })
  // Beside a window only the plain values are shown, so the window has the room.
  if (app) return plain.length > 0 ? <Vars items={plain.slice(0, 6)} before={prev?.vars ?? {}} decimals={frame.decimals} round={frame.loop} step={index} hot={hot} pointerColor={color} /> : <></>
  const curve = frame.curve ?? (last && images.length === 0 ? [...frames].reverse().find((f) => f.curve)?.curve : undefined)
  if (curve) return <Learning curve={curve} />
  if (nothing) {
    if (frame.output.length > 0) return <>{!!frame.stack?.length && <Calls stack={frame.stack} />}<Spotlight frames={frames} index={index} /></>
    if (frame.stack?.length) return <Calls stack={frame.stack} />
    return <div className="cx-nothing"><Boxes /><span>{frame.kind === 'done' ? 'This program only prints, see Output' : 'Press play. The animation runs here.'}</span></div>
  }
  return (
    <>
      {images.length > 0 && (
        <div className="cx-charts">
          {images.map((img, i) => (
            <figure key={i} className={last ? 'ready' : ''} style={{ '--done': index / Math.max(1, frames.length - 1) } as React.CSSProperties}>
              <figcaption>{last ? 'Chart' : ''}</figcaption>
              <div><img src={`data:image/png;base64,${img}`} alt={`Chart ${i + 1} made by the program`} /></div><i />
            </figure>
          ))}
        </div>
      )}
      {!showTree && !graphs.length && !!frame.stack?.length && <Calls stack={frame.stack} />}
      {plan && frame.heap && <Linked heap={frame.heap} plan={plan} vars={frame.vars} hot={hot} />}
      {images.length === 0 && tables.map(([name, v]) => isObj(v) && <DataTable key={name} name={name} value={v} hot={hot.includes(name)} />)}
      {hasTurtle && <TurtleView frames={frames} index={index} />}
      {showTree && <Tree nodes={tree} index={index} active={frame.nodeId ?? -1} />}
      {graphs.map(([name, v]) => {
        const end = [...frames].reverse().find((f) => f.vars[name] !== undefined && isDict(f.vars[name]))!.vars[name]
        return isDict(v) && isDict(end) && <Links key={name} name={name} dict={v} last={end} vars={frame.vars} step={index} />
      })}
      {dicts.map(([name, v]) => shape(name) === 'pegs' && isDict(v) && <Pegs key={name} name={name} dict={v} />)}
      {images.length === 0 && grids.length > 0 && <div className="cx-grids">{grids.map(([name, v]) => <Grid key={name} name={name} rows={v as Value[][]} before={prev && name in prev.vars && Array.isArray(prev.vars[name]) ? prev.vars[name] as Value[][] : undefined} hot={hot.includes(name)} spot={cell(['r', 'row', 'i', 'y'], ['c', 'col', 'j', 'x'], v)} />)}</div>}
      {art.slice(0, 2).map(([name, v]) => <Art key={name} name={name} rows={trimArt(v).slice(0, 60)} hot={hot.includes(name)} />)}
      {forks && <Fork check={asked?.check} step={asked ? frames.indexOf(asked) : -1} />}
      {tight && drawn.length > 0 ? <div className="cx-lists">{drawn}</div> : drawn}

      {images.length === 0 && dicts.some(([n, v]) => shape(n) === 'dict' && !inHeap(v)) && <div className="cx-dicts">{dicts.map(([name, v]) => shape(name) === 'dict' && isDict(v) && !inHeap(v) && <Dict key={name} name={name} dict={v} hot={hot.includes(name)} />)}</div>}
      {(images.length === 0 || !last) && plain.length > 0 && <Vars items={plain.slice(0, 12)} before={prev?.vars ?? {}} decimals={frame.decimals} round={frame.loop} step={index} hot={hot} pointerColor={color} />}
    </>
  )
}

// Worth drawing only when calls happen inside other calls.
const isTree = (tree: TreeNode[]) => tree.length > 2 && tree.some((n) => n.depth > 0)

function Calls({ stack }: { stack: string[] }) {
  const near = stack.slice(-5)
  return <div className="cx-stack">{near.map((s, i) => <motion.span key={`${stack.length - near.length + i}${s}`} className={i === near.length - 1 ? 'now' : ''} initial={{ opacity: 0, y: -26, scale: 0.7 }} animate={{ opacity: 1, y: 0, scale: 1 }}>{s}()</motion.span>)}</div>
}

function Boxes() {
  return (
    <svg width="96" height="60" viewBox="0 0 96 60" fill="none" aria-hidden="true">
      <rect x="3" y="20" width="26" height="26" rx="8" stroke="#38BDF8" strokeWidth="2.5" strokeDasharray="5 5" />
      <rect x="35" y="10" width="26" height="36" rx="8" stroke="#8B72FF" strokeWidth="2.5" strokeDasharray="5 5" />
      <rect x="67" y="26" width="26" height="20" rx="8" stroke="#FF6AC6" strokeWidth="2.5" strokeDasharray="5 5" />
    </svg>
  )
}

// The printed lines. The box grows with them and the picture above gives way, so nothing scrolls.
function Output({ lines, all, fresh, room, width, plain, images, onAnswer }: { lines: string[]; all: string[]; fresh: boolean; room: number; width: number; plain?: boolean; images: string[]; onAnswer?: (text: string) => void }) {
  const body = useRef<HTMLDivElement>(null)
  const from = Math.max(0, lines.length - 300)
  const now = lines.slice(from)
  const space = plain ? room - 30 : Math.max(56, room - 176)
  // Sized once for everything the program will print, so letters keep their size while it plays.
  const fit = useMemo(() => fitOutput(all.slice(-300).map(bare), width, space, plain ? 10 : 12), [all, width, space, plain])
  const rows = rowsOf(now.map(bare), width, fit.line, fit.cols)
  const height = plain ? undefined : Math.min(space, Math.max(56, Math.min(rows, Math.floor(space / fit.line)) * fit.line)) + (onAnswer ? 44 : 0) + 26
  useEffect(() => { if (!fit.fits) body.current?.scrollTo({ top: body.current.scrollHeight, behavior: 'smooth' }) }, [lines.length, fit.fits])
  return (
    <div className={`cx-out ${plain ? 'plain' : ''}`} style={{ height }}>
      <div className="cx-out-line"><span>Output</span></div>
      <div className={`cx-out-body ${fit.fits ? '' : 'long'}`} ref={body} tabIndex={fit.fits ? undefined : 0} role="log" aria-label="Program output" style={{ fontSize: fit.line * 0.607, lineHeight: `${fit.line}px`, columnCount: fit.cols > 1 ? fit.cols : undefined }}>
        {lines.length === 0 ? !images.length && <span className="dim"><b /><em>{plain ? 'This program prints nothing' : 'Nothing yet'}</em></span> : now.map((l, i) => <div key={from + i} className={fresh && from + i === lines.length - 1 ? 'new' : ''}><em>&gt;</em><span style={{ '--n': Math.max(1, l.length) } as React.CSSProperties}><Ink line={l || ' '} /></span></div>)}
        {onAnswer && <Answer key={all.length} onSend={onAnswer} />}
      </div>
      {plain && images.length > 0 && <div className="cx-out-pics">{images.map((x, i) => <img key={i} src={`data:image/png;base64,${x}`} alt={`Chart ${i + 1} made by the program`} />)}</div>}
    </div>
  )
}

const Icon = ({ d }: { d: string }) => <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d={d} /></svg>

function PlayerBar({ playback: p, total }: { playback: Playback; total: number }) {
  const last = Math.max(total - 1, 0)
  const off = total < 2
  return (
    <div className="cx-player" style={{ '--p': last ? p.index / last : 0 } as React.CSSProperties}>
      <div className="cx-scrub">
        <i /><b />
        <input type="range" min={0} max={last} value={p.index} disabled={off} onChange={(e) => p.seek(Number(e.target.value))} aria-label="Steps" />
      </div>
      <div className="cx-controls">
        <button className={`cx-play ${p.playing ? 'live' : ''}`} onClick={p.toggle} disabled={off} aria-label={p.playing ? 'Pause' : 'Play'} title={p.playing ? 'Pause (Space)' : 'Play (Space)'}>
          <Icon d={p.playing ? 'M6 4h4v16H6zM14 4h4v16h-4z' : 'M7 4l14 8-14 8z'} />
        </button>
        <button className="cx-ctl" onClick={() => p.seek(0)} disabled={off || p.index === 0} aria-label="Restart" title="Back to the start"><Icon d="M12 5v14L3 12zM21 5v14l-9-7z" /></button>
        <button className="cx-ctl" onClick={() => p.step(-1)} disabled={off || p.index === 0} aria-label="Step back" title="Step back (left arrow)"><Icon d="M18 5v14L8 12zM5 5h2v14H5z" /></button>
        <button className="cx-ctl" onClick={() => p.step(1)} disabled={off || p.index >= last} aria-label="Step forward" title="Step forward (right arrow)"><Icon d="M6 5v14l10-7zM17 5h2v14h-2z" /></button>
        <span className="cx-count">{total ? p.index : 0}<i>/{last}</i></span>
        <button className={`cx-voice ${p.voice ? 'on' : ''}`} aria-pressed={p.voice} onClick={() => p.setVoice(!p.voice)} aria-label="Read each step out loud" title={p.voice && p.speed > 1 ? 'The voice speaks at 1× and slower' : 'Teacher voice'}>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M11 5L6 9H2v6h4l5 4z" />{p.voice ? <path d="M15.5 8.5a5 5 0 010 7M18.5 5.5a9 9 0 010 13" /> : <path d="M22 9l-6 6M16 9l6 6" />}</svg>
          <span>Voice</span>
        </button>
        <div className="cx-speeds" role="group" aria-label="Speed">
          {[0.5, 1, 2, 4].map((s) => <button key={s} className={p.speed === s ? 'on' : ''} aria-pressed={p.speed === s} onClick={() => p.setSpeed(s)}>{s}×</button>)}
        </div>
      </div>
    </div>
  )
}

// While playing, a new value flies from its line of code to its box.
function useFlyingValues(root: React.RefObject<HTMLDivElement>, frame: Frame | undefined, index: number, playing: boolean, move: number) {
  const was = useRef(index)
  useEffect(() => {
    const forward = index === was.current + 1
    was.current = index
    if (!playing || !forward || !frame || move < 0.2 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const studio = root.current?.closest('.cx-studio')
    const from = studio?.querySelector('.cx-now')?.getBoundingClientRect()
    if (!root.current || !from || from.width === 0) return
    const printed = frame.kind === 'print'
    const name = printed ? null : frame.changed?.[0]
    const target = printed ? root.current.querySelector('.cx-out-body') : name ? root.current.querySelector(`[data-var="${CSS.escape(name)}"]`) : null
    const to = target?.getBoundingClientRect()
    if (!to) return
    const value = name ? frame.vars[name] : bare(frame.output[frame.output.length - 1] ?? '').trim()
    if (value === undefined || value === '' || Array.isArray(value) || isDict(value) || isObj(value) || (typeof value === 'string' && value.includes('\n'))) return
    const chip = document.createElement('div')
    chip.className = 'cx-fly'
    chip.textContent = shown(value, 16)
    document.body.appendChild(chip)
    const x0 = from.left + Math.min(from.width * 0.45, 200), y0 = from.top
    const x1 = to.left + Math.min(to.width / 2, 60), y1 = to.top + Math.min(to.height / 2, 30)
    const anim = chip.animate([
      { transform: `translate(${x0}px, ${y0}px) scale(.6)`, opacity: 0 },
      { transform: `translate(${x0 + (x1 - x0) * 0.15}px, ${y0 - 14}px) scale(1.05)`, opacity: 1, offset: 0.25 },
      { transform: `translate(${x1}px, ${y1}px) scale(.8)`, opacity: 0.9, offset: 0.9 },
      { transform: `translate(${x1}px, ${y1}px) scale(.5)`, opacity: 0 },
    ], { duration: move * 1100, easing: 'cubic-bezier(.45,.05,.3,1)' })
    anim.onfinish = () => chip.remove()
    return () => { anim.cancel(); chip.remove() }
  }, [index]) // eslint-disable-line react-hooks/exhaustive-deps
}
