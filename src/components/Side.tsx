// The slim bar beside the code: the learner's files, the variables, the parts of
// the program, and find.
import { useEffect, useMemo, useRef, useState } from 'react'
import Icon, { IconName } from './icons'
import { bringFiles, copyText, download, driveNow, dropFile, dropped, kindOf, loadDrive, Made, programIn, readCode, sizeOf, useDrive } from '../lib/drive'
import { Frame } from '../lang/types'
import { shown } from '../viz/pieces'

export type Tab = 'files' | 'values' | 'parts'
const TABS: [Tab, string, IconName][] = [['files', 'Files', 'files'], ['values', 'Variables', 'braces'], ['parts', 'Contents', 'list']]
const KEY = 'gradenext:side'
export const lastTab = (): Tab | null => { try { return window.innerWidth > 940 ? localStorage.getItem(KEY) as Tab | null || null : null } catch { return null } }

interface Props {
  tab: Tab | null
  onTab: (t: Tab | null) => void
  code: string
  java: boolean
  frame?: Frame
  onUse: (snippet: string) => void
  onOpen: (code: string, name: string) => void
  onLine: (n: number) => void
  onFind: () => void
  say: (text: string) => void
  note: string // what was just said, shown in place of the heading
}

export default function Side({ tab, onTab, onFind, ...p }: Props) {
  useEffect(loadDrive, [])
  const pick = (t: Tab) => { const next = tab === t ? null : t; onTab(next); try { localStorage.setItem(KEY, next ?? '') } catch { /* private mode */ } }
  return (
    <aside className={`cx-side ${tab ? 'open' : ''}`} aria-label="Files and variables">
      <nav className="cx-rail">
        {TABS.map(([id, name, icon]) => <button key={id} className={tab === id ? 'on' : ''} aria-pressed={tab === id} aria-label={name} title={name} onClick={() => pick(id)}><Icon name={icon} size={21} /><span>{name}</span></button>)}
        <button aria-label="Find in the code" title="Find in the code" onClick={onFind}><Icon name="find" size={21} /><span>Find</span></button>
        <button className="cx-side-x" aria-label="Close" onClick={() => onTab(null)}><Icon name="close" size={18} /></button>
      </nav>
      {tab && <div className="cx-side-in" key={tab}>{tab === 'files' ? <Files {...p} /> : tab === 'values' ? <Values frame={p.frame} /> : <Parts code={p.code} java={p.java} onLine={p.onLine} />}</div>}
    </aside>
  )
}

function Files({ code, java, onUse, onOpen, say, note }: Omit<Props, 'tab' | 'onTab' | 'onFind'>) {
  const { files, made } = useDrive()
  const input = useRef<HTMLInputElement>(null)
  const [now, setNow] = useState<string | null>(null)
  const add = (list: FileList | null) => { if (list?.length) told(bringFiles([...list].map((f) => ({ name: f.webkitRelativePath || f.name, data: f }))), say) }
  const path = async (name: string) => say(await copyText(`/content/${name}`) ? 'Path copied' : 'Copying was blocked by the browser')
  const blob = async (name: string): Promise<Blob | null> => {
    const own = driveNow().files.find((f) => f.name === name)
    if (own) return own.data
    const { takeFile } = await import('../python/pyodideRunner')
    return takeFile(name).catch(() => null)
  }
  const load = async (name: string) => { const b = await blob(name); if (b) download(name, b); else say('Run the program again first') }
  const save = async (name: string) => { const b = await blob(name); if (b) { bringFiles([{ name, data: b }]); say('Kept in your files') } else say('Run the program again first') }
  const program = async (name: string) => { const b = await blob(name); if (b) try { onOpen(programIn(name, await b.text()), name.split('/').pop()!.replace(/\.\w+$/, '')) } catch { say('This notebook could not be read') } }
  const row = (f: Made, own: boolean) => {
    const on = now === f.name, runs = /\.(py|ipynb|java)$/.test(f.name)
    return (
      <li key={f.name} className={on ? 'on' : ''}>
        <button className="cx-file-row" aria-expanded={on} draggable onDragStart={(e) => { e.dataTransfer.setData('text/plain', JSON.stringify(f.name)); e.dataTransfer.effectAllowed = 'copy' }} onClick={() => setNow(on ? null : f.name)} title={f.name}>
          <i className={kindOf(f.name)}><Icon name={kindOf(f.name) === 'picture' ? 'picture' : kindOf(f.name) === 'table' ? 'table' : 'page'} size={18} /></i><b>{f.name}</b><small>{sizeOf(f.size)}</small>
        </button>
        {on && <div className="cx-file-more">
          <Peek name={f.name} get={() => blob(f.name)} />
          <div className="cx-file-do">
            <button onClick={() => void path(f.name)}><Icon name="copy" size={17} />Path</button>
            {!own ? <button onClick={() => void save(f.name)}><Icon name="files" size={17} />Keep</button> : runs ? <button onClick={() => void program(f.name)}><Icon name="code" size={17} />Open</button> : !java && <button onClick={() => onUse(readCode(f.name, code))}><Icon name="code" size={17} />Use</button>}
            <button onClick={() => void load(f.name)}><Icon name="save" size={17} />Save</button>
            {own && <button className="bad" onClick={() => { dropFile(f.name); setNow(null) }}><Icon name="bin" size={17} />Delete</button>}
          </div>
        </div>}
      </li>
    )
  }
  return (
    <>
      <header><h3 className={note ? 'said' : ''} role="status" key={note}>{note || 'Files'}</h3><button className="cx-up" onClick={() => input.current?.click()}><Icon name="up" size={17} />Upload</button></header>
      <input ref={input} type="file" multiple hidden onChange={(e) => { add(e.target.files); e.target.value = '' }} />
      {files.length + made.length === 0 && <button className="cx-files-none" onClick={() => input.current?.click()}><Icon name="files" size={46} /><b>Drop any file here</b></button>}
      {files.length > 0 && <ul>{files.map((f) => row({ name: f.name, size: f.data.size }, true))}</ul>}
      {made.length > 0 && <><h4>Made by your program</h4><ul>{made.map((f) => row(f, false))}</ul></>}
    </>
  )
}

// The first lines of a file, or the picture itself.
function Peek({ name, get }: { name: string; get: () => Promise<Blob | null> }) {
  const [see, setSee] = useState<{ text?: string; url?: string }>({})
  useEffect(() => {
    let url = '', on = true
    void get().then(async (b) => {
      if (!b || !on) return
      if (kindOf(name) === 'picture') { url = URL.createObjectURL(name.endsWith('.svg') ? new Blob([b], { type: 'image/svg+xml' }) : b); setSee({ url }); return }
      const t = await b.slice(0, 900).text()
      // eslint-disable-next-line no-control-regex
      if (on && !/[\x00-\x08\uFFFD]/.test(t.slice(0, 800))) setSee({ text: t.split('\n').slice(0, 5).join('\n') })
    })
    return () => { on = false; if (url) URL.revokeObjectURL(url) }
  }, [name]) // eslint-disable-line react-hooks/exhaustive-deps
  return see.url ? <img src={see.url} alt={name} /> : see.text ? <pre>{see.text}</pre> : null
}

function Values({ frame }: { frame?: Frame }) {
  const all = Object.entries(frame?.vars ?? {})
  return <><header><h3>Variables</h3></header>{all.length ? <dl>{all.map(([k, v]) => <div key={k} className={frame?.changed?.includes(k) ? 'new' : ''}><dt>{k}</dt><dd>{shown(v, 80)}</dd></div>)}</dl> : <p className="cx-side-none">Press Run to fill them</p>}</>
}

function Parts({ code, java, onLine }: { code: string; java: boolean; onLine: (n: number) => void }) {
  const list = useMemo(() => code.split('\n').flatMap((l, i) => {
    const m = java ? /^(\s*)(?:public |private |protected |static |final )*(class|interface|[\w<>[\]]+)\s+(\w+)\s*(?:\(.*\)\s*)?\{/.exec(l) : /^(\s*)(?:async )?(def|class)\s+(\w+)/.exec(l)
    if (m && !/^(else|return|new)$/.test(m[2])) return [{ n: i + 1, name: m[3], kind: /class|interface/.test(m[2]) ? 'class' : 'function', deep: m[1].length > 0 }]
    const c = /^(?:#|\/\/)[\s#=*-]*([A-Za-z].{2,60}?)[\s#=*-]*$/.exec(l)
    return c ? [{ n: i + 1, name: c[1], kind: 'note', deep: false }] : []
  }), [code, java])
  return <><header><h3>Contents</h3></header>{list.length ? <ol>{list.map((x) => <li key={x.n}><button className={`${x.kind} ${x.deep ? 'deep' : ''}`} onClick={() => onLine(x.n)}><b>{x.name}</b><small>{x.n}</small></button></li>)}</ol> : <p className="cx-side-none">Functions, classes and # notes show here</p>}</>
}

const told = (r: { added: string[]; big: string[] }, say: (t: string) => void) => say(r.big.length ? `${r.big[0]} is too big. Up to 200 MB.` : r.added.length === 1 ? `${r.added[0]} is ready` : `${r.added.length} files are ready`)

// A file can be dropped anywhere on the page.
export function DropAnywhere({ onDone, say, take }: { onDone: () => void; say: (t: string) => void; take?: (list: { name: string; data: Blob }[]) => void }) {
  const [over, setOver] = useState(false)
  const now = useRef({ onDone, say, take })
  now.current = { onDone, say, take }
  useEffect(() => {
    let off = 0
    const has = (e: DragEvent) => !!e.dataTransfer && [...e.dataTransfer.types].includes('Files')
    const move = (e: DragEvent) => { if (!has(e)) return; e.preventDefault(); e.stopPropagation(); e.dataTransfer!.dropEffect = 'copy'; setOver(true); window.clearTimeout(off); off = window.setTimeout(() => setOver(false), 400) }
    const drop = (e: DragEvent) => {
      if (!has(e)) return
      e.preventDefault()
      e.stopPropagation()
      window.clearTimeout(off)
      setOver(false)
      void dropped(e.dataTransfer!).then((list) => { if (list.length && now.current.take) now.current.take(list); else if (list.length) { told(bringFiles(list), now.current.say); now.current.onDone() } })
    }
    window.addEventListener('dragenter', move, true)
    window.addEventListener('dragover', move, true)
    window.addEventListener('drop', drop, true)
    return () => { window.clearTimeout(off); window.removeEventListener('dragenter', move, true); window.removeEventListener('dragover', move, true); window.removeEventListener('drop', drop, true) }
  }, [])
  return over ? <div className="cx-drop" aria-hidden="true"><Icon name="files" size={92} /><b>Drop it</b></div> : null
}
