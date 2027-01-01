// Puts the files of a website together into one page for the preview, and keeps
// track of which line came from which file, so a mistake can be shown in place.
import { parser } from '@lezer/javascript'
import { Doc } from './projects'

export interface Built { html: string; where: (line: number) => { file: string; line: number } | null }

const local = (u: string) => !/^([a-z]+:|\/\/|#|data:)/i.test(u)
const clean = (u: string) => decodeURIComponent(u.replace(/^\.?\//, '').split(/[?#]/)[0])
const attr = (tag: string, name: string) => new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(tag)?.slice(1).find((x) => x !== undefined)

// A loop that never ends would freeze everything, so every loop checks the clock.
export function guarded(js: string): string {
  const cuts: [number, string][] = []
  parser.parse(js).iterate({ enter: (n) => {
    if (!/^(For|While|Do)Statement$/.test(n.name)) return
    let body = n.node.lastChild
    if (n.name === 'DoStatement') body = n.node.getChild('Block') ?? n.node.childAfter(n.from + 2)
    if (!body || body.type.isError) return
    if (body.name === 'Block') cuts.push([body.from + 1, '__loop();'])
    else if (/Statement|Declaration/.test(body.name)) cuts.push([body.from, '{__loop();'], [body.to, '}'])
  } })
  let out = js
  for (const [at, text] of cuts.sort((a, b) => b[0] - a[0])) out = out.slice(0, at) + text + out.slice(at)
  return out
}

const withFiles = (css: string, files: Map<string, Doc>) => css.replace(/url\(\s*(["']?)([^"')]+)\1\s*\)/g, (all, _q, u: string) => { const f = local(u) && files.get(clean(u)); return f ? `url("${f.url ?? `data:image/svg+xml,${encodeURIComponent(f.text ?? '')}`}")` : all })
export const styleFor = (d: Doc, all: Doc[]) => withFiles(d.text ?? '', new Map(all.map((f) => [f.name, f])))

export function build(all: Doc[], page: string, id: string, store: Record<string, string>, pick: boolean): Built {
  const files = new Map(all.map((f) => [f.name, f]))
  const main = files.get(page) ?? all.find((f) => f.name.endsWith('.html'))
  const html = main?.text ?? '', name = main?.name ?? page
  const rows: { file: string; line: number }[] = [{ file: name, line: 1 }]
  let out = ''
  const add = (text: string, file: string, from: number, strong = false) => {
    if (strong) rows[rows.length - 1] = { file, line: from }
    for (let i = text.indexOf('\n'), n = from; i >= 0; i = text.indexOf('\n', i + 1)) rows.push({ file, line: ++n })
    out += text
  }
  const line = (at: number) => { let n = 1; for (let i = html.indexOf('\n'); i >= 0 && i < at; i = html.indexOf('\n', i + 1)) n++; return n }
  const shim = `<script>${runtime(id, all, store, pick)}</script>`
  const sheet = (d: Doc) => `<style data-file="${d.name}">${withFiles(d.text ?? '', files).replace(/<\/style/gi, '<\\/style')}</style>`
  const safe = (js: string) => guarded(js).replace(/<\/script/gi, '<\\/script')
  const linked = (x: string) => all.some((d) => d.name.endsWith('.html') && new RegExp(`(?:href|src)\\s*=\\s*["']?(?:\\./)?${x.replace(/[.]/g, '\\.')}`).test(d.text ?? ''))
  const loose = (...names: string[]) => names.map((n) => files.get(n)).filter((d): d is Doc => !!d?.text?.trim() && !linked(d.name))
  let shimmed = false
  const start = () => { if (!shimmed) { shimmed = true; out += shim; for (const d of loose('style.css', 'styles.css')) out += sheet(d).replace(/\n/g, ' ') } }

  const bits = /<!--[\s\S]*?(?:-->|$)|<!doctype[^>]*>|<script\b[^>]*>([\s\S]*?)(?:<\/script\s*>|$)|<style\b[^>]*>[\s\S]*?(?:<\/style\s*>|$)|<[a-z][^\s/>]*(?:"[^"]*"|'[^']*'|[^"'>])*>|<\/[a-z][^>]*>/gi
  let at = 0
  for (const m of html.matchAll(bits)) {
    const tag = m[0], n = line(m.index)
    add(html.slice(at, m.index), name, line(at))
    at = m.index + tag.length
    if (/^<!/.test(tag)) { add(tag, name, n); continue }
    if (!/^<html\b/i.test(tag) && !/^<head\b/i.test(tag)) start()
    if (/^<script/i.test(tag)) {
      const open = tag.slice(0, tag.indexOf('>') + 1), src = attr(open, 'src'), code = /^<script\b[^>]*\b(type\s*=\s*["']?(?!module|text\/javascript)[^"'\s>]+)/i.test(open)
      const f = src && local(src) ? files.get(clean(src)) : null
      if (f) {
        add(open.replace(/\s*\b(src|defer|async)\b(\s*=\s*("[^"]*"|'[^']*'|[^\s>]+))?/gi, ''), name, n)
        add(safe(f.text ?? ''), f.name, 1, true)
        add('</script>', name, n)
        rows[rows.length - 1].file = f.name
      } else if (src) add(tag, name, n)
      else { add(open, name, n); add(code ? m[1] : safe(m[1]), name, n); add('</script>', name, line(at)) }
      continue
    }
    if (/^<style/i.test(tag)) { add(withFiles(tag, files), name, n); continue }
    if (/^<link\b/i.test(tag) && /stylesheet/i.test(attr(tag, 'rel') ?? '')) {
      const f = files.get(clean(attr(tag, 'href') ?? ''))
      if (f) { add(sheet(f), f.name, 1); rows[rows.length - 1] = { file: name, line: n }; continue }
    }
    if (/^<\/body/i.test(tag)) for (const d of loose('script.js')) { add('<script>', name, n); add(safe(d.text!), d.name, 1, true); add('</script>', d.name, d.text!.split('\n').length) }
    let t = tag.replace(/\b(src|poster|href)\s*=\s*(["']?)([^"'\s>]+)\2/gi, (whole, k: string, _q, u: string) => { const f = local(u) && !/^<a\b/i.test(tag) ? files.get(clean(u)) : null; return f ? `${k}="${f.url ?? `data:image/svg+xml,${encodeURIComponent(f.text ?? '')}`}"` : whole })
    if (pick && !/^<\/|^<(html|head|meta|title|link|base)\b/i.test(t)) t = t.replace(/^<([a-z][^\s/>]*)/i, `<$1 data-at="${n}"`)
    add(t, name, n)
  }
  add(html.slice(at), name, line(at))
  if (!shimmed) out = shim + out
  if (!/<\/body/i.test(html)) for (const d of loose('script.js')) { add('<script>', name, line(at)); add(safe(d.text!), d.name, 1, true); add('</script>', d.name, 1) }
  return { html: out, where: (l) => rows[l - 1] ?? null }
}

// Runs inside the preview, before everything else. It must stay on one line.
function runtime(id: string, all: Doc[], store: Record<string, string>, pick: boolean): string {
  const files = Object.fromEntries(all.filter((f) => f.url || /\.(json|txt|csv|svg|md|xml)$/i.test(f.name)).map((f) => [f.name, f.url ?? { text: f.text ?? '' }]))
  const pages = all.filter((f) => f.name.endsWith('.html')).map((f) => f.name)
  const json = (x: unknown) => JSON.stringify(x).replace(/</g, '\\u003c').replace(/\u2028|\u2029/g, '')
  return `(${inside.toString()})(${json(id)},${json(files)},${json(pages)},${json(store)},${pick})`.replace(/\n\s*/g, ' ')
}

/* eslint-disable */
// Written in plain old style on purpose: it is turned into text and placed in the page. No line comments inside!
function inside(id: string, files: Record<string, string | { text: string }>, pages: string[], store: Record<string, string>, pick: boolean) {
  const w = window as any, say = (m: object) => w.parent.postMessage({ ...m, bench: id }, '*');
  const clean = (u: string) => decodeURIComponent(String(u).replace(/^\.?\//, '').split(/[?#]/)[0]);
  const show = (v: any, deep: number): string => {
    if (typeof v === 'string') return deep ? JSON.stringify(v) : v;
    if (v === null || typeof v !== 'object') return typeof v === 'function' ? 'function ' + (v.name || '') + '()' : String(v);
    if (v instanceof Error) return v.name + ': ' + v.message;
    if (v instanceof Element) return '<' + v.tagName.toLowerCase() + (v.id ? ' id="' + v.id + '"' : '') + '>';
    if (v instanceof Event) return v.type + ' event';
    if (deep > 2) return Array.isArray(v) ? '[...]' : '{...}';
    if (Array.isArray(v) || v instanceof NodeList || v instanceof HTMLCollection) return '[' + Array.from(v as any[]).slice(0, 60).map((x) => show(x, deep + 1)).join(', ') + ((v as any).length > 60 ? ', ...' : '') + ']';
    if (v instanceof Map) return 'Map {' + Array.from(v).slice(0, 40).map((x) => show(x[0], 1) + ': ' + show(x[1], deep + 1)).join(', ') + '}';
    if (v instanceof Set) return 'Set {' + Array.from(v).slice(0, 40).map((x) => show(x, deep + 1)).join(', ') + '}';
    if (v instanceof Date) return v.toString();
    return '{' + Object.keys(v).slice(0, 40).map((k) => k + ': ' + show(v[k], deep + 1)).join(', ') + '}';
  };
  let sent = 0;
  const log = (how: string, text: string, line?: number) => { if (sent++ < 400) say({ k: 'log', how, text: text.slice(0, 4000), line }); };
  setInterval(() => { sent = 0; }, 1000);
  for (const k of ['log', 'info', 'debug', 'table', 'dir', 'warn', 'error']) { const was = w.console[k]; w.console[k] = (...a: any[]) => { was.apply(w.console, a); log(k === 'warn' || k === 'error' ? k : 'log', a.map((x) => show(x, 0)).join(' ')); }; }
  w.console.clear = () => say({ k: 'clear' });
  w.addEventListener('error', (e: any) => { if (e.target && e.target !== w && e.target.tagName) log('error', (e.target.getAttribute('src') || e.target.getAttribute('href') || 'A file').slice(0, 120) + ' did not load'); else log('error', String(e.message).replace(/^Uncaught /, ''), (e.error && e.error.row) || e.lineno); }, true);
  w.addEventListener('unhandledrejection', (e: any) => log('error', show(e.reason, 0)));
  let begun = 0, turns = 0;
  w.__loop = () => { if (++turns % 1000) return; const now = performance.now(); if (!begun) { begun = now; setTimeout(() => { begun = 0; }, 0); } else if (now - begun > 2000) { begun = 0; const e: any = new Error('This loop never ends'); e.row = Number((String(e.stack).match(/:(\d+):\d+\)?\s*$/gm) || [])[1]?.split(':')[1]) || 0; throw e; } };
  const keep: Record<string, string> = store;
  const box: any = { getItem: (k: string) => (k in keep ? keep[k] : null), setItem: (k: string, v: any) => { keep[k] = String(v); say({ k: 'store', store: keep }); }, removeItem: (k: string) => { delete keep[k]; say({ k: 'store', store: keep }); }, clear: () => { for (const k in keep) delete keep[k]; say({ k: 'store', store: keep }); }, key: (i: number) => Object.keys(keep)[i] ?? null, get length() { return Object.keys(keep).length; } };
  const store2 = new Proxy(box, { get: (t, k) => (k in t ? t[k] : keep[k as string]), set: (_t, k, v) => { box.setItem(k, v); return true; } });
  for (const k of ['localStorage', 'sessionStorage']) try { Object.defineProperty(w, k, { value: store2, configurable: true }); } catch (e) { void e; }
  const real = w.fetch;
  w.fetch = (u: any, o: any) => { const f = typeof u === 'string' ? files[clean(u)] : undefined; if (f === undefined) return real(u, o); return typeof f === 'string' ? real(f) : Promise.resolve(new Response(f.text, { status: 200 })); };
  for (const T of [w.HTMLImageElement, w.HTMLMediaElement]) { const d = Object.getOwnPropertyDescriptor(T.prototype, 'src')!; Object.defineProperty(T.prototype, 'src', { ...d, set(v) { const f = files[clean(v)]; d.set!.call(this, typeof f === 'string' ? f : f ? 'data:image/svg+xml,' + encodeURIComponent(f.text) : v); } }); }
  const Sound = w.Audio; w.Audio = function (u?: string) { const a = new Sound(); if (u) a.src = u; return a; };
  const quick = (f: any, back: any, words: string) => (...a: any[]) => { const t = performance.now(), r = f.apply(w, a); if (performance.now() - t < 4) { log('log', String(a[0] ?? '')); if (words) log('warn', words); return back; } return r; };
  w.alert = quick(w.alert, undefined, ''); w.confirm = quick(w.confirm, true, ''); w.prompt = quick(w.prompt, null, 'prompt() cannot open in this preview. Use an input box on the page.');
  document.addEventListener('click', (e: any) => {
    if (pick) { e.preventDefault(); e.stopImmediatePropagation(); const el = e.target.closest('[data-at]'); if (el) say({ k: 'picked', line: Number(el.getAttribute('data-at')) }); return; }
    const a = e.target.closest && e.target.closest('a[href]'); if (!a || e.defaultPrevented) return;
    const to = a.getAttribute('href'); if (/^(javascript|mailto|tel):/i.test(to)) return;
    e.preventDefault();
    if (to[0] === '#') { const spot = to.length > 1 ? document.getElementById(to.slice(1)) : document.body; if (spot) spot.scrollIntoView({ behavior: 'smooth' }); } else if (pages.includes(clean(to))) say({ k: 'go', page: clean(to) }); else if (/^(https?:)?\/\//i.test(to)) w.open(to, '_blank', 'noopener'); else log('error', 'There is no page called ' + to);
  }, pick);
  w.addEventListener('submit', (e: any) => { if (!e.defaultPrevented) { e.preventDefault(); log('log', 'The form was sent: ' + show(Object.fromEntries(new FormData(e.target) as any), 0)); } });
  w.addEventListener('message', (e: any) => { const m = e.data; if (!m || m.bench !== id || !m.css) return; for (const s of Array.from(document.querySelectorAll('style[data-file]')) as any[]) if (s.dataset.file === m.css) s.textContent = m.text; });
  if (pick) { let last: any = null; const mark = (e: any) => { const el = e.target.closest('[data-at]'); if (last) last.style.outline = ''; last = el; if (el) { el.style.outline = '3px solid #8B5CF6'; el.style.outlineOffset = '-2px'; } }; document.addEventListener('pointerover', mark, true); document.addEventListener('pointerdown', (e) => e.stopImmediatePropagation(), true); }
  w.addEventListener('load', () => say({ k: 'ready', title: document.title }));
}
