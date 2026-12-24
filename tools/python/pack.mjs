// Puts real Python inside the site, so nothing is downloaded from anywhere else.
//   node tools/python/pack.mjs          -> public/py (runs by itself before a build)
// Source: Pyodide (CPython for the web) and its packages from the official release,
// plus a few small pure-Python helpers from PyPI. Archives are unpacked into plain
// files: Python source as .json, machine code as .wasm, fonts as .ttf.
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { createHash } from 'node:crypto'

const V = '0.26.2'
const CDN = `https://cdn.jsdelivr.net/pyodide/v${V}/full/`
const ROOT = path.resolve(import.meta.dirname, '../..')
const OUT = path.join(ROOT, 'public/py')
const CACHE = path.join(ROOT, 'node_modules/.cache/python')
const STAMP = path.join(OUT, 'stamp.txt')
const mark = createHash('sha1').update(fs.readFileSync(import.meta.filename)).digest('hex')
if (fs.existsSync(STAMP) && fs.readFileSync(STAMP, 'utf8') === mark && !process.argv.includes('--force')) process.exit(0)

fs.mkdirSync(CACHE, { recursive: true })
fs.rmSync(OUT, { recursive: true, force: true })
fs.mkdirSync(OUT, { recursive: true })

async function get(url, sha256) {
  const file = path.join(CACHE, url.split('/').pop())
  if (!fs.existsSync(file)) {
    const r = await fetch(url)
    if (!r.ok) throw new Error(`${r.status} ${url}`)
    fs.writeFileSync(file, Buffer.from(await r.arrayBuffer()))
  }
  const data = fs.readFileSync(file)
  if (sha256 && createHash('sha256').update(data).digest('hex') !== sha256) { fs.rmSync(file); throw new Error(`wrong file: ${url}`) }
  return data
}

// A small zip reader: [name, bytes] for every file inside.
function unzip(b) {
  let e = b.length - 22
  while (b.readUInt32LE(e) !== 0x06054b50) e--
  const out = []
  let p = b.readUInt32LE(e + 16)
  for (let i = b.readUInt16LE(e + 10); i > 0; i--) {
    const [how, size, n, x, c, at] = [b.readUInt16LE(p + 10), b.readUInt32LE(p + 20), b.readUInt16LE(p + 28), b.readUInt16LE(p + 30), b.readUInt16LE(p + 32), b.readUInt32LE(p + 42)]
    const name = b.toString('utf8', p + 46, p + 46 + n)
    const from = at + 30 + b.readUInt16LE(at + 26) + b.readUInt16LE(at + 28)
    const raw = b.subarray(from, from + size)
    if (!name.endsWith('/')) out.push([name, how === 8 ? zlib.inflateRawSync(raw) : raw])
    p += 46 + n + x + c
  }
  return out
}

const SKIP = /(^|\/)(tests?|testing\/tests|_pyinstaller|sphinxext|web_backend|include|benchmarks)\/|\.(pyi|h|c|pyx|pxd|f90|afm|pdf|svg|gif|jpg|eps|html|js|css|lua|npz|gz|in|build|cmake|a|exe)$|(^|\/)(conftest\.py|.*\.typed)$/
const FONT = /DejaVuSans(-Bold|-Oblique|-BoldOblique)?\.ttf$|DejaVuSansMono\.ttf$|(DejaVuSansDisplay|cmr10|cmmi10|cmsy10|cmex10|cmtt10|cmb10|cmss10)\.ttf$/
// mode: py = text only
function pack(name, files) {
  const text = {}, bin = []
  for (const [file, data] of files) {
    if (SKIP.test(file) && !/dist-info/.test(file)) continue
    if (file.endsWith('.so')) {
      const as = `${name}/${path.basename(file).split('.')[0].replace(/^_+/, '')}-${bin.length}.wasm`
      fs.mkdirSync(path.join(OUT, name), { recursive: true })
      fs.writeFileSync(path.join(OUT, as), data)
      bin.push([file, as])
    } else if (file.endsWith('.ttf')) {
      if (!FONT.test(file)) continue
      const as = `${name}/${path.basename(file)}`
      fs.mkdirSync(path.join(OUT, name), { recursive: true })
      fs.writeFileSync(path.join(OUT, as), data)
      bin.push([file, as])
    } else if (!/\.(png|ico|npy|pkl|bin|dat|zip|xls|parquet)$/.test(file)) {
      const s = data.toString('utf8')
      if (Buffer.from(s, 'utf8').equals(data)) text[file] = s
    }
  }
  fs.writeFileSync(path.join(OUT, `${name}.json`), JSON.stringify({ text, bin }))
  return Object.keys(text).length + bin.length
}

// ---- The engine ----
const lock = JSON.parse(await get(`${CDN}pyodide-lock.json`))
for (const f of ['pyodide.js', 'pyodide.asm.js', 'pyodide.asm.wasm']) fs.writeFileSync(path.join(OUT, f), String(f).endsWith('.js') ? String(await get(CDN + f)).replace(/\n\/\/# sourceMappingURL.*\s*$/, '\n') : await get(CDN + f))
pack('stdlib', unzip(await get(`${CDN}python_stdlib.zip`)))

// ---- Packages that come with the site ----
const HERE = ['numpy', 'matplotlib', 'pandas', 'pillow', 'kiwisolver', 'cycler', 'packaging', 'pyparsing', 'python-dateutil', 'pytz', 'six', 'sqlite3', 'sympy', 'mpmath', 'networkx', 'tqdm', 'termcolor', 'pydecimal', 'typing-extensions']
const packages = {}
for (const [k, p] of Object.entries(lock.packages)) {
  if (/-tests?\d?$|-test-|^test$/.test(k)) continue
  packages[k] = { ...p, file_name: CDN + p.file_name, unvendored_tests: false }
}
// Only needed for making PDF files or for drawing straight on a web page.
packages.matplotlib.depends = packages.matplotlib.depends.filter((d) => !['fonttools', 'matplotlib-pyodide'].includes(d))
if (packages.networkx) packages.networkx.depends = packages.networkx.depends.filter((d) => ['decorator'].includes(d))
for (const k of HERE) {
  const p = packages[k]
  if (!p) { console.log('not in this release:', k); continue }
  const n = pack(k, unzip(await get(p.file_name, p.sha256)))
  packages[k] = { ...p, file_name: `gn-pack/${k}/${p.file_name.split('/').pop()}` }
  console.log(k, p.version, n, 'files')
}
// Small helpers people like to use, from PyPI.
for (const [k, imports, depends] of [['colorama', ['colorama'], []], ['tabulate', ['tabulate'], []], ['wcwidth', ['wcwidth'], []], ['prettytable', ['prettytable'], ['wcwidth']]]) {
  const info = JSON.parse(await (await fetch(`https://pypi.org/pypi/${k}/json`)).text())
  const w = info.urls.find((u) => u.filename.endsWith('-none-any.whl'))
  pack(k, unzip(await get(w.url, w.digests.sha256)))
  packages[k] = { name: k, version: info.info.version, file_name: `gn-pack/${k}/${w.filename}`, install_dir: 'site', sha256: w.digests.sha256, package_type: 'package', imports, depends, unvendored_tests: false }
  console.log(k, info.info.version)
}
fs.writeFileSync(path.join(OUT, 'lock.json'), JSON.stringify({ info: lock.info, packages }))
fs.writeFileSync(STAMP, mark)
