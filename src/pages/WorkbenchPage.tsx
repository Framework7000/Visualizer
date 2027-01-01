// The Workbench: build whole projects. Websites show live next to their code;
// Python and Java projects run for real.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Divider from '../components/Divider'
import Icon, { IconName } from '../components/icons'
import Picker, { Choice } from '../components/Picker'
import { DropAnywhere } from '../components/Side'
import { useAuth } from '../lib/auth'
import { download } from '../lib/drive'
import { plain as inWords } from '../lib/plain'
import { addMinutes } from '../lib/progress'
import { zip } from '../lib/zip'
import AppWindow from '../viz/AppWindow'
import type { Playback } from '../viz/usePlayback'
import VizPanel from '../viz/VizPanel'
import Pad, { Mark, PadHandle } from '../workbench/Pad'
import { allProjects, asUrl, blank, bytesOf, changed, Doc, dropProject, isStarter, isText, keepProject, Kind, MAIN, Project, starter, starters } from '../workbench/projects'
import Preview from '../workbench/Preview'
import { unclosed } from '../workbench/say'
import { joined, useProgram } from '../workbench/useProgram'

const KINDS: Choice[] = [
  { id: 'web', title: 'Website', sub: 'HTML, CSS and JavaScript', icon: 'web', color: '#8B5CF6' },
  { id: 'python', title: 'Python', sub: 'Programs, windows and games', icon: 'learn', color: '#0EA5E9' },
  { id: 'java', title: 'Java', sub: 'For high school', icon: 'cup', color: '#F97316' },
]
type Chip = [label: string, code: string, color: string]
const CHIPS: Record<string, Chip[]> = {
  html: [
    ['heading', '<h2>My heading</h2>', 'c1'], ['text', '<p>Some words.</p>', 'c1'], ['button', '<button id="go">Go</button>', 'c5'], ['link', '<a href="https://example.com">A link</a>', 'c3'], ['picture', '<img src="picture.png" alt="A picture" width="200">', 'c4'],
    ['list', '<ul>\n  <li>One</li>\n  <li>Two</li>\n</ul>', 'c2'], ['input', '<input id="name" placeholder="Your name">', 'c5'], ['box', '<div class="box">\n  Inside the box\n</div>', 'c6'], ['table', '<table>\n  <tr><th>Name</th><th>Points</th></tr>\n  <tr><td>Ana</td><td>12</td></tr>\n</table>', 'c2'],
  ],
  css: [
    ['color', 'h1 {\n  color: #8b5cf6;\n}', 'c5'], ['background', 'body {\n  background: #fff3d6;\n}', 'c4'], ['size', 'h1 {\n  font-size: 48px;\n}', 'c1'], ['center', 'body {\n  text-align: center;\n}', 'c3'], ['round box', '.box {\n  padding: 20px;\n  border-radius: 16px;\n  background: #e7f5ff;\n}', 'c6'],
    ['side by side', '.row {\n  display: flex;\n  gap: 16px;\n}', 'c3'], ['hover', 'button:hover {\n  transform: scale(1.08);\n}', 'c2'], ['animation', '@keyframes jump {\n  50% { transform: translateY(-20px); }\n}\n\nh1 {\n  animation: jump 1s infinite;\n}', 'c4'],
  ],
  js: [
    ['show', 'console.log("Hello");', 'c1'], ['variable', 'let score = 0;', 'c2'], ['click', 'document.getElementById("go").onclick = () => {\n  console.log("Clicked");\n};', 'c5'], ['change words', 'document.querySelector("h1").textContent = "New words";', 'c5'],
    ['if / else', 'if (score > 5) {\n  console.log("Big");\n} else {\n  console.log("Small");\n}', 'c4'], ['repeat', 'for (let i = 1; i <= 5; i++) {\n  console.log(i);\n}', 'c3'], ['function', 'function greet(name) {\n  return "Hi " + name;\n}', 'c6'], ['timer', 'setInterval(() => {\n  console.log("tick");\n}, 1000);', 'c3'], ['random', 'const dice = Math.floor(Math.random() * 6) + 1;', 'c2'],
  ],
  py: [['print', 'print("Hello")', 'c1'], ['ask', 'name = input("Your name: ")', 'c1'], ['variable', 'score = 10', 'c2'], ['list', 'nums = [5, 2, 8]', 'c2'], ['repeat', 'for i in range(5):\n    print(i)', 'c3'], ['if / else', 'if score > 5:\n    print("Big")\nelse:\n    print("Small")', 'c4'], ['function', 'def greet(name):\n    return "Hi " + name', 'c5'], ['class', 'class Pet:\n    def __init__(self, name):\n        self.name = name', 'c6']],
  java: [['print', 'System.out.println("Hello");', 'c1'], ['int', 'int score = 10;', 'c2'], ['String', 'String word = "Texas";', 'c2'], ['array', 'int[] nums = {5, 2, 8};', 'c2'], ['for', 'for (int i = 0; i < 5; i++) {\n    System.out.println(i);\n}', 'c3'], ['if / else', 'if (score > 5) {\n    System.out.println("Big");\n} else {\n    System.out.println("Small");\n}', 'c4']],
}
const ext = (n: string) => n.split('.').pop()!.toLowerCase()
const TINT: Record<string, string> = { html: '#F97352', css: '#38A9F8', js: '#F5B301', py: '#3E9BE0', java: '#F97316', json: '#F5A524', csv: '#22C58B' }
const KEY = 'gradenext:bench'
const last = (): { kind: Kind; open: Partial<Record<Kind, string>>; live: boolean } => { try { return { kind: 'web', open: {}, live: true, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') } } catch { return { kind: 'web', open: {}, live: true } } }
const still: Omit<Playback, 'index'> = { playing: false, speed: 1, voice: false, stepMs: 850, seek: () => {}, step: () => {}, toggle: () => {}, play: () => {}, reset: () => {}, setSpeed: () => {}, setVoice: () => {} }

export default function WorkbenchPage() {
  const [start] = useState(last)
  const [mine, setMine] = useState<Project[] | null>(null)
  const [project, setProject] = useState<Project>(() => starter(start.open[start.kind] && isStarter(start.open[start.kind]!) ? start.open[start.kind]! : starters(start.kind)[0].id))
  const [file, setFile] = useState(MAIN[start.kind])
  const [page, setPage] = useState('index.html')
  const [live, setLive] = useState(start.live)
  const [turn, setTurn] = useState(0)
  const [pick, setPick] = useState(false)
  const [marks, setMarks] = useState<Mark[]>([])
  const [pane, setPane] = useState<'code' | 'watch'>('code')
  const [toast, setToast] = useState<{ text: string; undo?: () => void } | null>(null)
  const [naming, setNaming] = useState<{ what: 'new' | 'project' | 'file' | 'newfile'; text: string } | null>(null)
  const [menu, setMenu] = useState<'' | 'add' | 'file'>('')
  const pad = useRef<PadHandle>(null), up = useRef<HTMLInputElement>(null)
  const { kind, files } = project
  const { allowed, may } = useAuth()
  const program = useProgram(kind, files, project.id)
  const say = useCallback((text: string, undo?: () => void) => setToast({ text, undo }), [])
  useEffect(() => { if (!toast) return; const t = window.setTimeout(() => setToast(null), toast.undo ? 6000 : 2400); return () => window.clearTimeout(t) }, [toast])

  // ---- Projects ----
  const show = useCallback((p: Project) => {
    setProject(p)
    setFile(p.files.find((f) => f.name === MAIN[p.kind])?.name ?? p.files[0].name)
    setPage(p.files.find((f) => f.name.endsWith('.html'))?.name ?? 'index.html')
    setMarks([])
    setPick(false)
    setMenu('')
  }, [])
  useEffect(() => { void allProjects().then((list) => { setMine(list); const was = list.find((p) => p.id === start.open[start.kind]) ?? list.find((p) => p.id === 'older' && start.kind === 'web' && !start.open.web); if (was) show(was) }) }, [show, start])
  const openIds = useRef(start.open)
  useEffect(() => { openIds.current = { ...openIds.current, [kind]: project.id }; try { localStorage.setItem(KEY, JSON.stringify({ kind, open: openIds.current, live })) } catch { /* private mode */ } }, [kind, project.id, live])
  const find = (id: string) => mine?.find((p) => p.id === id) ?? starter(id)
  // Every change is kept by itself.
  const touched = useRef(false)
  const change = useCallback((next: (p: Project) => Project) => { touched.current = true; setProject((p) => ({ ...next(p), at: Date.now() })) }, [])
  useEffect(() => {
    if (!touched.current) return
    const save = () => {
      touched.current = false
      setMine((m) => [project, ...(m ?? []).filter((p) => p.id !== project.id)])
      void keepProject(project)
    }
    const t = window.setTimeout(save, 350)
    return () => { window.clearTimeout(t); if (touched.current) void keepProject(project) }
  }, [project])
  const edit = useCallback((name: string, text: string) => change((p) => ({ ...p, files: p.files.map((f) => (f.name === name ? { ...f, text } : f)) })), [change])

  const own = (mine ?? []).filter((p) => p.kind === kind && !isStarter(p.id))
  const choices: Choice[] = [
    ...own.map((p) => ({ id: p.id, title: p.name, sub: 'My project', color: '#10B981', icon: 'pen' as IconName })),
    ...starters(kind),
  ]
  const goKind = (k: Kind) => { if (k !== kind) { const id = openIds.current[k]; show(id && (isStarter(id) || mine?.some((p) => p.id === id)) ? find(id) : starter(starters(k)[0].id)) } }
  const removeProject = () => {
    const gone = project
    setMine((m) => (m ?? []).filter((p) => p.id !== gone.id))
    void dropProject(gone.id)
    show(starter(starters(kind)[0].id))
    say(`${gone.name} is deleted`, () => { setMine((m) => [gone, ...(m ?? [])]); void keepProject(gone); show(gone) })
  }

  // ---- Files ----
  const now = files.find((f) => f.name === file) ?? files[0]
  const add = useCallback(async (list: { name: string; data: Blob }[]) => {
    const fresh: Doc[] = await Promise.all(list.filter((f) => f.data.size < 2e7).map(async (f) => (isText(f.name) ? { name: f.name.split('/').pop()!, text: await f.data.text() } : { name: f.name.split('/').pop()!, url: await asUrl(f.data) })))
    if (!fresh.length) { say('That file is too big. Up to 20 MB.'); return }
    change((p) => ({ ...p, files: [...p.files.filter((f) => !fresh.some((x) => x.name === f.name)), ...fresh] }))
    setFile(fresh[0].name)
    say(fresh.length === 1 ? `${fresh[0].name} is ready` : `${fresh.length} files are ready`)
  }, [change, say])
  const removeFile = (d: Doc) => {
    const was = files
    change((p) => ({ ...p, files: p.files.filter((f) => f !== d) }))
    if (file === d.name) setFile(MAIN[kind])
    if (page === d.name) setPage('index.html')
    say(`${d.name} is deleted`, () => { change((p) => ({ ...p, files: was })); setFile(d.name) })
  }
  const named = (e: React.FormEvent) => {
    e.preventDefault()
    const n = naming!, text = n.text.trim()
    if (!text) return
    if (n.what === 'new') { const p = blank(kind, text); setMine((m) => [p, ...(m ?? [])]); void keepProject(p); show(p) }
    else if (n.what === 'project') change((p) => ({ ...p, name: text }))
    else {
      const other = { web: 'html', python: 'py', java: 'java' }[kind], name = text.replace(/[\\/:*?"<>|]/g, '').replace(/^\.+/, '') + (/\.\w+$/.test(text) ? '' : `.${other}`)
      if (files.some((f) => f.name === name && f !== (n.what === 'file' ? now : null))) { say('There is already a file with this name'); return }
      if (n.what === 'file') {
        change((p) => ({ ...p, files: p.files.map((f) => (f === now ? { ...f, name } : f)) }))
        if (page === now.name) setPage(name)
      } else {
        const stem = name.replace(/\.\w+$/, ''), text0 = ext(name) === 'html' ? blank('web', stem).files[0].text!.replace('\n\n  <script src="script.js"></script>', '') : ext(name) === 'java' ? `public class ${stem} {\n\n}\n` : ''
        change((p) => ({ ...p, files: [...p.files, { name, text: text0 }] }))
        if (ext(name) === 'html') setPage(name)
      }
      setFile(name)
    }
    setNaming(null)
  }
  const openFile = (name: string) => { setFile(name); setMenu(''); if (name.endsWith('.html')) setPage(name) }
  const goTo = useCallback((name: string, line: number) => { setPane('code'); setFile(name); window.setTimeout(() => pad.current?.goTo(line), 40) }, [])

  useEffect(() => { document.querySelector('.bx-tabs [aria-selected=true]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }) }, [now.name])

  // ---- Running, tidying, downloading ----
  const { start: go } = program
  const run = useCallback(() => {
    if (!allowed()) return
    addMinutes(0.1)
    setPane('watch')
    if (kind === 'web') setTurn((t) => t + 1)
    else go()
  }, [allowed, kind, go])
  const tidy = useCallback(async () => {
    const list = files.filter((f) => f.text !== undefined && /^(html|css|js|json)$/.test(ext(f.name)))
    try {
      const [{ format }, ...plugins] = await Promise.all([import('prettier/standalone'), import('prettier/plugins/html'), import('prettier/plugins/postcss'), import('prettier/plugins/babel'), import('prettier/plugins/estree')])
      const done = new Map<string, string>()
      for (const f of list) if (f.text!.trim()) {
        const neat = await format(f.text!, { filepath: f.name, plugins: plugins as never, printWidth: 100, htmlWhitespaceSensitivity: 'ignore' })
        done.set(f.name, ext(f.name) === 'html' ? neat.replace(/^<!doctype/, '<!DOCTYPE').replace(/(<(?:meta|link|img|input|br|hr|source)\b[^>]*?) \/>/g, '$1>') : neat)
      }
      change((p) => ({ ...p, files: p.files.map((f) => (done.has(f.name) && done.get(f.name) !== f.text ? { ...f, text: done.get(f.name) } : f)) }))
      say('All tidy')
    } catch (e) {
      const at = (e as { loc?: { start?: { line: number } } }).loc?.start?.line
      say(at ? `Fix line ${at} first` : 'Fix the mistake first')
    }
  }, [files, change, say])
  const save = () => {
    const name = project.name.replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'project'
    if (files.length === 1) download(files[0].name, new Blob([bytesOf(files[0]) as BlobPart]))
    else download(`${name}.zip`, new Blob([zip(files.map((f) => [`${name}/${f.name}`, bytesOf(f)])) as BlobPart], { type: 'application/zip' }))
  }
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); say('Saved') } }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [say])
  useEffect(() => { if (!menu) return; const off = (e: PointerEvent) => { if (!(e.target as HTMLElement).closest('.bx-tabs')) setMenu('') }; window.addEventListener('pointerdown', off); return () => window.removeEventListener('pointerdown', off) }, [menu])

  // ---- What is wrong ----
  const open = useMemo(() => (kind === 'web' ? files.filter((f) => f.name.endsWith('.html')).flatMap(unclosed) : []), [kind, files])
  const { ran } = program
  const from = ran?.errorAt ? { file: ran.errorAt[0], line: ran.errorAt[1] } : ran?.errorLine ? joined(kind, files).file(ran.errorLine) : null
  const fault = ran?.error ? { ...(from ?? { file: '', line: 0 }), why: inWords(ran.error, files.find((f) => f.name === from?.file)?.text?.split('\n')[(from?.line ?? 1) - 1] ?? '') } : null
  const seen = useMemo<Mark[]>(() => (kind === 'web' ? [...marks, ...open] : fault?.line ? [{ file: fault.file, line: fault.line, text: 'This line is wrong' }] : []), [kind, marks, open, fault?.file, fault?.line]) // eslint-disable-line react-hooks/exhaustive-deps
  const bad = (name: string) => seen.some((m) => m.file === name && !m.soft)
  const chips = CHIPS[ext(now.name)] ?? []
  const site = useMemo(() => (may ? files : isStarter(project.id) ? starter(project.id).files : []), [may, files, project.id]) // without a course only the ready-made page shows
  const end = ran?.frames[ran.frames.length - 1], look = program.now?.ui ?? end?.ui

  return (
    <div className="cx-studio bx">
      <div className="cx-tools">
        <Picker label="Kind" value={kind} now={KINDS.find((k) => k.id === kind)!} choices={KINDS} onPick={(k) => goKind(k as Kind)} />
        <Picker wide label="Project" value={project.id} now={{ ...(choices.find((c) => c.id === project.id) ?? { id: project.id, color: '#10B981', icon: 'pen' as IconName }), title: project.name }} choices={choices} onPick={(id) => show(find(id))} />
        {!isStarter(project.id) && <div className="bx-own"><button onClick={() => setNaming({ what: 'project', text: project.name })} aria-label="Rename project" title="Rename project"><Icon name="pen" size={17} /></button><button onClick={removeProject} aria-label="Delete project" title="Delete project"><Icon name="bin" size={17} /></button></div>}
        <div className="cx-tools-right">
          <button className="cx-text-btn" onClick={() => setNaming({ what: 'new', text: '' })}><Icon name="plus" size={15} />New</button>
          {kind === 'web' && <button className="cx-text-btn" onClick={() => void tidy()} title="Make the code neat (Shift Alt F)"><Icon name="neat" size={17} />Tidy</button>}
          <button className="cx-text-btn" onClick={save}><Icon name="save" size={17} />Download</button>
        </div>
        <div className="cx-seg cx-pane-switch" role="group" aria-label="View">
          <button className={pane === 'code' ? 'on' : ''} onClick={() => setPane('code')}>Code</button>
          <button className={pane === 'watch' ? 'on' : ''} onClick={() => setPane('watch')}>{kind === 'web' ? 'Page' : 'Output'}</button>
        </div>
      </div>
      <div className="cx-window cx-room">
        <div className={`cx-body show-${pane}`}>
          <section className="cx-left">
            <div className="bx-tabs">
              <div role="tablist" aria-label="Files">
                {files.map((f) => <button key={f.name} role="tab" aria-selected={f === now} className={`${f === now ? 'on' : ''} ${bad(f.name) ? 'bad' : ''}`} style={{ '--t': TINT[ext(f.name)] ?? '#A78BFA' } as React.CSSProperties} onClick={() => openFile(f.name)} onDoubleClick={() => f.name !== MAIN[kind] && setNaming({ what: 'file', text: f.name })}><i />{f.name}</button>)}
              </div>
              {now.name !== MAIN[kind] && <button className="icon" aria-label={`More for ${now.name}`} title="Rename or delete" aria-expanded={menu === 'file'} onClick={() => setMenu(menu === 'file' ? '' : 'file')}><svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="4.500" cy="12" r="2.500" /><circle cx="12" cy="12" r="2.500" /><circle cx="19.500" cy="12" r="2.500" /></svg></button>}
              <button className="icon" aria-label="Add a file" title="Add a file" aria-expanded={menu === 'add'} onClick={() => setMenu(menu === 'add' ? '' : 'add')}><Icon name="plus" size={16} /></button>
              {menu && <div className="bx-pop" role="menu">{menu === 'add' ? <>
                <button role="menuitem" onClick={() => { setMenu(''); setNaming({ what: 'newfile', text: '' }) }}><Icon name="page" size={18} />New file</button>
                <button role="menuitem" onClick={() => { setMenu(''); up.current?.click() }}><Icon name="up" size={18} />Upload</button>
              </> : <>
                <button role="menuitem" onClick={() => { setMenu(''); setNaming({ what: 'file', text: now.name }) }}><Icon name="pen" size={18} />Rename</button>
                <button role="menuitem" onClick={() => { setMenu(''); download(now.name, new Blob([bytesOf(now) as BlobPart])) }}><Icon name="save" size={18} />Download</button>
                <button role="menuitem" className="bad" onClick={() => { setMenu(''); removeFile(now) }}><Icon name="bin" size={18} />Delete</button>
              </>}</div>}
              <input ref={up} type="file" multiple hidden onChange={(e) => { const l = [...(e.target.files ?? [])]; e.target.value = ''; if (l.length) void add(l.map((f) => ({ name: f.name, data: f }))) }} />
            </div>
            <div className="bx-code">
              {now.url ? <div className="bx-media">{/^data:image/.test(now.url) ? <img src={now.url} alt={now.name} /> : /^data:audio/.test(now.url) ? <audio controls src={now.url} /> : /^data:video/.test(now.url) ? <video controls src={now.url} /> : <Icon name="page" size={64} />}<b>{now.name}</b>{kind === 'web' && <button className="cx-text-btn" onClick={() => { setFile('index.html'); window.setTimeout(() => pad.current?.insert(/^data:audio/.test(now.url!) ? `<audio controls src="${now.name}"></audio>` : `<img src="${now.name}" alt="" width="200">`), 60) }}><Icon name="code" size={17} />Put it on the page</button>}</div> : null}
              <div hidden={!!now.url}><Pad ref={pad} project={project.id} docs={files} file={now.url ? files.find((f) => f.text !== undefined)!.name : now.name} marks={seen} onChange={edit} onRun={run} onFormat={() => { if (kind === 'web') void tidy() }} /></div>
            </div>
            {fault && <div className="cx-error" role="alert"><p><b>{fault.line ? `Line ${fault.line} is wrong` : 'Something is wrong'}{fault.file && files.length > 1 ? ` in ${fault.file}` : ''}</b><span>{fault.why}</span></p>{fault.line > 0 && <button className="cx-text-btn" onClick={() => goTo(fault.file, fault.line)}>Show it</button>}</div>}
            {chips.length > 0 && <div className="cx-blocks" role="group" aria-label="Click to add code">{chips.map(([label, text, c]) => <button key={label} className={c} title={text} onClick={() => pad.current?.insert(text)}>{label}</button>)}</div>}
            <div className="cx-actions">
              <button className="cx-run" onClick={run} disabled={!!program.busy}><svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 4l15 8-15 8z" /></svg>{program.busy ? 'Working…' : 'Run'}</button>
              {program.busy && <button className="cx-run ghost" onClick={program.stop}>Stop</button>}
              {kind === 'web' && <button className={`cx-run ghost ${live ? 'on' : ''}`} aria-pressed={live} onClick={() => setLive(!live)} title="The page changes while you type"><Icon name="bolt" size={18} />Live</button>}
              {kind === 'web' && <button className={`cx-run ghost ${pick ? 'on' : ''}`} aria-pressed={pick} onClick={() => { setPick(!pick); if (!pick) { setPane('watch'); say('Click something on the page to find its code') } }}><Icon name="hand" size={18} />Find</button>}
              {changed(project) && <button className="cx-text-btn" onClick={() => { const was = project; void dropProject(was.id); setMine((m) => (m ?? []).filter((p) => p.id !== was.id)); show(starter(was.id)); say('Back to the start', () => { setMine((m) => [was, ...(m ?? [])]); void keepProject(was); show(was) }) }}>Reset</button>}
            </div>
          </section>
          <Divider />
          <section className="cx-right">
            {kind === 'web' ? <Preview key={project.id} project={project.id} docs={site} page={page} live={live} turn={turn} pick={pick} onPage={setPage} onMarks={setMarks} onLine={goTo} onPicked={(line) => { setPick(false); goTo(page, line) }} />
              : look && !program.busy ? <div className="bx-app"><AppWindow look={look} send={program.press} playing={!!program.now} onPlay={program.play} onStop={program.stop} />{(program.now?.output || end?.output.length) ? <pre>{program.now?.output ?? end?.output.join('\n')}</pre> : null}</div>
              : <VizPanel plain java={kind === 'java'} frames={ran?.frames ?? []} tree={ran?.tree ?? []} images={ran?.images ?? []} playback={{ ...still, index: Math.max(0, (ran?.frames.length ?? 1) - 1) }} busy={program.busy} onAnswer={program.answer} empty={<b className="cx-press">Press <em>Run</em></b>} />}
          </section>
        </div>
      </div>
      <DropAnywhere say={say} onDone={() => {}} take={(l) => void add(l)} />
      {naming && (
        <div className="cx-find-back" onClick={() => setNaming(null)}>
          <form className="cx-find cx-name" role="dialog" aria-label="Name" onSubmit={named} onClick={(e) => e.stopPropagation()}>
            <input autoFocus value={naming.text} aria-label="Name" placeholder={naming.what === 'new' ? `Name your ${kind === 'web' ? 'website' : 'project'}` : naming.what === 'newfile' ? { web: 'about.html, more.css, game.js', python: 'helper.py, data.csv', java: 'Dog.java' }[kind] : 'New name'} onFocus={(e) => e.target.select()} onChange={(e) => setNaming({ ...naming, text: e.target.value })} onKeyDown={(e) => e.key === 'Escape' && setNaming(null)} />
            <div><button type="button" className="cx-text-btn" onClick={() => setNaming(null)}>Cancel</button><button className="cx-run">{naming.what.startsWith('new') ? 'Create' : 'Save'}</button></div>
          </form>
        </div>
      )}
      {toast && <div className="cx-toast" role="status">{toast.text}{toast.undo && <button onClick={() => { toast.undo!(); setToast(null) }}>Undo</button>}</div>}
    </div>
  )
}
