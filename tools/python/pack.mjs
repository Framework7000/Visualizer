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
const seen = createHash('sha1').update(fs.readFileSync(import.meta.filename))
for (const d of ['tools/python/libs', 'tools/python/names.json']) if (fs.existsSync(path.join(ROOT, d))) for (const f of fs.statSync(path.join(ROOT, d)).isDirectory() ? fs.readdirSync(path.join(ROOT, d), { recursive: true }).sort() : ['']) { const p = path.join(ROOT, d, String(f)); if (fs.statSync(p).isFile() && !/pycache/.test(p)) seen.update(fs.readFileSync(p)) }
const mark = seen.digest('hex')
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
// Machine code of one package travels together, in parts of at most 30 MB.
const PART = 30e6
function pack(name, files, { skip, keep, together } = {}) {
  const text = {}, bin = [], raw = []
  for (const [file, data] of files) {
    if (skip?.test(file)) continue
    if (SKIP.test(file) && !/dist-info/.test(file) && !keep?.test(file)) continue
    if (/\.so(\.\d+)*$/.test(file)) raw.push([file, data])
    else if (file.endsWith('.ttf')) {
      if (!FONT.test(file) && !keep?.test(file)) continue
      const as = `${name}/${path.basename(file)}`
      fs.mkdirSync(path.join(OUT, name), { recursive: true })
      fs.writeFileSync(path.join(OUT, as), data)
      bin.push([file, as])
    } else {
      const s = data.toString('utf8')
      if (Buffer.from(s, 'utf8').equals(data)) { if (!/\.(png|ico|npy|pkl|bin|dat|zip|xls|parquet)$/.test(file)) text[file] = s }
      else if (keep?.test(file)) text[file] = { b64: data.toString('base64') }
    }
  }
  if (raw.length) { // [file, [[part, from, size], ...]]
    const all = Buffer.concat(raw.map(([, d]) => d)), parts = Math.ceil(all.length / PART)
    for (let i = 0; i < parts; i++) fs.writeFileSync(path.join(OUT, `${name}${i || ''}.wasm`), all.subarray(i * PART, (i + 1) * PART))
    let at = 0
    for (const [file, d] of raw) {
      const where = []
      for (let p = at; p < at + d.length;) { const i = Math.floor(p / PART), end = Math.min(at + d.length, (i + 1) * PART); where.push([`${name}${i || ''}.wasm`, p - i * PART, end - p]); p = end }
      bin.push([file, where]); at += d.length
    }
  }
  if (together) together[name] = { text, bin }
  else fs.writeFileSync(path.join(OUT, `${name}.json`), JSON.stringify({ text, bin }))
  return Object.keys(text).length + bin.length
}

// ---- The engine ----
const lock = JSON.parse(await get(`${CDN}pyodide-lock.json`))
for (const f of ['pyodide.js', 'pyodide.asm.js', 'pyodide.asm.wasm']) fs.writeFileSync(path.join(OUT, f), String(f).endsWith('.js') ? String(await get(CDN + f)).replace(/\n\/\/# sourceMappingURL.*\s*$/, '\n') : await get(CDN + f))
pack('stdlib', unzip(await get(`${CDN}python_stdlib.zip`)))

// ---- Packages that come with the site ----
const HERE = ['numpy', 'matplotlib', 'pandas', 'pillow', 'kiwisolver', 'cycler', 'packaging', 'pyparsing', 'python-dateutil', 'pytz', 'six', 'sqlite3', 'sympy', 'mpmath', 'networkx', 'tqdm', 'termcolor', 'pydecimal', 'typing-extensions', 'decorator',
  // science and machine learning
  'openblas', 'scipy', 'joblib', 'threadpoolctl', 'scikit-learn', 'patsy', 'statsmodels', 'xgboost', 'lightgbm', 'autograd', 'future',
  'scikit-image', 'imageio', 'lazy-loader', 'pywavelets', 'opencv-python',
  // words
  'regex', 'click', 'gensim', 'smart-open', 'wrapt', 'wordcloud', 'beautifulsoup4', 'soupsieve', 'lxml', 'html5lib', 'webencodings',
  // everyday tools
  'pydantic', 'pydantic-core', 'annotated-types', 'jinja2', 'markupsafe', 'pyyaml', 'rich', 'pygments', 'sqlalchemy', 'attrs', 'more-itertools', 'toolz', 'cloudpickle', 'sortedcontainers', 'simplejson', 'texttable', 'peewee', 'uncertainties', 'pluggy', 'iniconfig', 'bitarray', 'msgpack', 'tblib', 'idna', 'certifi', 'urllib3', 'charset-normalizer', 'ssl', 'lzma', 'hashlib', 'openssl']
const packages = {}
for (const [k, p] of Object.entries(lock.packages)) {
  if (/-tests?\d?$|-test-|^test$/.test(k)) continue
  packages[k] = { ...p, file_name: CDN + p.file_name, unvendored_tests: false }
}
// Only needed for making PDF files or for drawing straight on a web page.
packages.matplotlib.depends = packages.matplotlib.depends.filter((d) => !['fonttools', 'matplotlib-pyodide'].includes(d))
if (packages.networkx) packages.networkx.depends = packages.networkx.depends.filter((d) => ['decorator'].includes(d))
const KEEP = { 'scikit-learn': /\.(css|js|html|rst)$|(digits|diabetes_data_raw|diabetes_target).*\.gz$/, 'scikit-image': /\.pyi$/, wordcloud: /\.ttf$|stopwords/, 'lazy-loader': /\.pyi$/, bokeh: /\.(json|html)$/, pygments: /x^/ }
const LEAN = { 'opencv-python': /haarcascade_(?!frontalface_default|eye\.|smile)|\.so\.\d/, scipy: /\/(tests|doc|_examples)\/|datasets\/.*(bz2|dat)$/, 'scikit-image': /\/data\/(?!__init__|_)/, sympy: /\/(benchmarks|tests)\// }
for (const k of HERE) {
  const p = packages[k]
  if (!p) { console.log('not in this release:', k); continue }
  const n = pack(k, unzip(await get(p.file_name, p.sha256)), { skip: LEAN[k], keep: KEEP[k] })
  packages[k] = { ...p, file_name: `gn-pack/${k}/${p.file_name.split('/').pop()}` }
  console.log(k, p.version, n, 'files')
}
// Favourites written in plain Python, from PyPI: [name, what you import, what it needs, a fixed version].
const PYPI = [['colorama'], ['tabulate'], ['wcwidth'], ['prettytable', , ['wcwidth']], ['seaborn', , ['numpy', 'pandas', 'matplotlib'], '0.13.2'], ['markdown-it-py', ['markdown_it'], ['mdurl'], '3.0.0'], ['mdurl'],
  ['blinker', , , '1.8.2'], ['itsdangerous'], ['werkzeug', , ['markupsafe'], '3.0.3'], ['flask', , ['werkzeug', 'jinja2', 'itsdangerous', 'click', 'blinker'], '3.0.3'],
  ['sniffio'], ['anyio', , ['sniffio', 'idna', 'typing-extensions', 'ssl'], '4.4.0'], ['starlette', , ['anyio'], '0.37.2'], ['fastapi', , ['starlette', 'pydantic', 'typing-extensions'], '0.111.0'],
  ['nltk', , ['regex', 'click', 'joblib', 'tqdm', 'sqlite3'], '3.9.1'], ['textblob', , ['nltk'], '0.18.0'], ['vadersentiment', ['vaderSentiment'], []], ['emoji', , ['typing-extensions']], ['pyfiglet'], ['cowsay'], ['pyjokes'], ['humanize'], ['loguru'], ['simpy'], ['tinydb'], ['faker', , ['python-dateutil', 'typing-extensions'], '26.0.0'], ['inflect', , ['more-itertools', 'typeguard'], '7.3.1'], ['typeguard', , ['typing-extensions'], '4.3.0'], ['pytest', ['pytest', '_pytest'], ['pluggy', 'iniconfig', 'packaging'], '8.2.2']]
const ONLY = { faker: /faker\/providers\/\w+\/(?!en_US|en_GB|en\b|en_IN|en|es|fr_FR|de_DE|hi_IN|la|__init__)[a-z]{2,3}(_[A-Za-z]+)?\// }
for (const [k, imports = [k], depends = [], version] of PYPI) {
  const info = JSON.parse(await (await fetch(`https://pypi.org/pypi/${k}/${version ? version + '/' : ''}json`)).text())
  const w = info.urls.find((u) => u.filename.endsWith('-none-any.whl'))
  if (!w) { console.log('no wheel:', k); continue }
  pack(k, unzip(await get(w.url, w.digests.sha256)), { skip: ONLY[k], keep: /pyfiglet\/fonts-standard|\.(html|css|js)$/.test(k) ? undefined : k === 'flask' || k === 'werkzeug' ? undefined : /vader_lexicon|emoji.*json|\.flf$/ })
  packages[k] = { name: k, version: info.info.version, file_name: `gn-pack/${k}/${w.filename}`, install_dir: 'site', sha256: w.digests.sha256, package_type: 'package', imports, depends, unvendored_tests: false }
  console.log(k, info.info.version)
}
// Many small ones travel together, a few files for all of them: [name, what it needs, version, what you import].
const DATA = ['numpy', 'pandas', 'scipy', 'scikit-learn', 'joblib'], MORE = {
  office: [['et-xmlfile', , , ['et_xmlfile']], ['openpyxl', ['et-xmlfile']], ['python-docx', ['lxml', 'typing-extensions'], , ['docx']], ['pypdf', ['typing-extensions'], '5.1.0'], ['PyPDF2', ['typing-extensions']], ['pypng', , , ['png']], ['qrcode', ['pillow', 'pypng', 'typing-extensions'], '7.4.2'], ['python-barcode', ['pillow'], , ['barcode']], ['reportlab', ['pillow', 'charset-normalizer'], '4.2.5']],
  data: [['imbalanced-learn', [...DATA, 'threadpoolctl'], '0.12.4', ['imblearn']], ['mlxtend', [...DATA, 'matplotlib'], '0.23.1'], ['yellowbrick', [...DATA, 'matplotlib', 'cycler'], '1.5'], ['missingno', ['numpy', 'matplotlib', 'scipy', 'seaborn']], ['squarify', ['matplotlib']], ['pyaml', ['pyyaml'], '24.9.0'], ['scikit-optimize', [...DATA, 'pyaml', 'packaging'], '0.10.2', ['skopt']], ['colorlog', , '6.8.2'], ['mako', ['markupsafe'], '1.3.5'], ['alembic', ['sqlalchemy', 'mako', 'typing-extensions'], '1.13.3'], ['optuna', ['alembic', 'colorlog', 'numpy', 'packaging', 'sqlalchemy', 'tqdm', 'pyyaml'], '3.6.1'], ['hyperopt', ['cloudpickle', 'networkx', 'numpy', 'scipy', 'tqdm', 'six', 'future'], '0.3.0'], ['category-encoders', [...DATA, 'statsmodels', 'patsy'], '2.6.4', ['category_encoders']], ['kneed', ['numpy', 'scipy']], ['emcee', ['numpy'], '3.1.6'], ['einops', , '0.8.0'], ['neat-python', , '0.92', ['neat']]],
  web: [['bottle'], ['flask-cors', ['flask'], '5.0.0', ['flask_cors']], ['flask-sqlalchemy', ['flask', 'sqlalchemy'], '3.1.1', ['flask_sqlalchemy']], ['flask-login', ['flask'], '0.6.3', ['flask_login']], ['wtforms', ['markupsafe'], '3.1.2'], ['flask-wtf', ['flask', 'wtforms', 'itsdangerous'], '1.2.1', ['flask_wtf']], ['shellingham'], ['typer', ['click', 'rich', 'shellingham', 'typing-extensions'], '0.12.5'], ['fire', ['termcolor']], ['markdown', , '3.7'], ['mistune', , '3.0.2'], ['xmltodict', , '0.14.2'], ['jmespath'], ['marshmallow', ['packaging'], '3.22.0'], ['validators'], ['sentinels', , '1.1.1'], ['mongomock', ['sentinels', 'packaging', 'pytz'], '4.3.0'], ['tenacity', , '9.0.0'], ['cachetools', , '5.5.0']],
  tools: [['tzdata'], ['types-python-dateutil', , , []], ['arrow', ['python-dateutil', 'tzdata', 'types-python-dateutil'], '1.3.0'], ['schedule'], ['PyJWT', ['ssl'], '2.9.0', ['jwt']], ['fuzzywuzzy'], ['langdetect', ['six']], ['toml'], ['tomli', , '2.0.2'], ['Unidecode', , , ['unidecode']], ['docopt-ng', , , ['docopt']], ['num2words', ['docopt-ng']], ['pygal', , '3.0.5'], ['chess'], ['textdistance'], ['rake-nltk', ['nltk'], , ['rake_nltk']], ['geographiclib'], ['geopy', ['geographiclib'], '2.4.1'], ['anytree'], ['treelib', ['six']], ['bidict'], ['transitions', ['six']], ['colour'], ['webcolors', , '24.8.0'], ['lark'], ['ply'], ['simpleeval'], ['parse'], ['countryinfo', , '0.1.2'], ['astral', ['tzdata']], ['lorem'], ['orderly-set', , '5.2.2', ['orderly_set']], ['deepdiff', ['orderly-set'], '8.0.1'], ['jsonpickle', , '3.3.0'], ['mido', ['packaging'], '1.3.3'], ['platformdirs', , '4.3.6'], ['appdirs'], ['flexcache', ['typing-extensions'], '0.3'], ['flexparser', ['typing-extensions'], '0.3.1'], ['pint', ['platformdirs', 'appdirs', 'flexcache', 'flexparser', 'typing-extensions'], '0.24.3']],
}
for (const [group, list] of Object.entries(MORE)) {
  const together = {}
  for (const [k, depends = [], version, imports = [k.toLowerCase().replace(/-/g, '_')]] of list) {
    const info = JSON.parse(await (await fetch(`https://pypi.org/pypi/${k}/${version ? version + '/' : ''}json`)).text())
    const w = info.urls?.find((u) => u.filename.endsWith('-none-any.whl'))
    if (!w) { console.log('no wheel:', k, version ?? ''); continue }
    const id = k.toLowerCase()
    pack(id, unzip(await get(w.url, w.digests.sha256)), { together, keep: /docx\/templates|reportlab\/(fonts\/Vera|lib|graphics)|countryinfo\/data|langdetect\/profiles|pint\/.*\.txt|yellowbrick.*\.json|sheets?\/|tzdata\/zoneinfo\/|pygal\/(css|js)|barcode\/fonts/, skip: /tzdata\/zoneinfo\/(right|posix)\/|(^|\/)(tests?|docs?|examples?)\// })
    packages[id] = { name: id, version: info.info.version, file_name: `gn-pack/more-${group}/${id}/${w.filename}`, install_dir: 'site', sha256: w.digests.sha256, package_type: 'package', imports, depends, unvendored_tests: false }
  }
  fs.writeFileSync(path.join(OUT, `more-${group}.json`), JSON.stringify(together))
  console.log('together:', group, Object.keys(together).length, (fs.statSync(path.join(OUT, `more-${group}.json`)).size / 1e6).toFixed(1), 'MB')
}
// Word lists for nltk and the small tables seaborn examples use.
for (const [f, only] of [['corpora/stopwords'], ['tokenizers/punkt_tab', /english|README/], ['taggers/averaged_perceptron_tagger_eng'], ['sentiment/vader_lexicon'], ['corpora/wordnet'], ['corpora/omw-1.4', /citation|README/], ['corpora/names'], ['chunkers/maxent_ne_chunker_tab', /english_ace_multiclass/], ['corpora/words', /en/], ['corpora/movie_reviews', /README|(neg|pos)\/cv0[0-4]/]]) {
  const data = {}
  for (const [n, b] of unzip(await get(`https://raw.githubusercontent.com/nltk/nltk_data/gh-pages/packages/${f}.zip`))) if (!only || only.test(n)) { const s = b.toString('utf8'); data[`nltk_data/${f.split('/')[0]}/${n}`] = Buffer.from(s, 'utf8').equals(b) ? s : { b64: b.toString('base64') } }
  const list = Object.entries(data), many = Math.ceil(list.reduce((n, [, v]) => n + v.length, 0) / 22e6) || 1, each = Math.ceil(list.length / many)
  const sorted = many > 1 ? list.sort((x, y) => y[1].length - x[1].length) : list, bins = Array.from({ length: many }, () => []); sorted.forEach((x, i) => bins[i % many].push(x)); void each
  bins.forEach((b, i) => fs.writeFileSync(path.join(OUT, `nltk-${f.split('/')[1].split('_')[0].replace(/-.*/, '')}${i || ''}.json`), JSON.stringify(Object.fromEntries(b))))
}
const sets = {}
for (const f of ['tips', 'iris', 'penguins', 'titanic', 'flights', 'mpg', 'diamonds']) { const t = String(await get(`https://raw.githubusercontent.com/mwaskom/seaborn-data/master/${f}.csv`)); sets[`seaborn-data/${f}.csv`] = f === 'diamonds' ? t.split('\n').filter((_, i) => i === 0 || i % 27 === 0).join('\n') : t }
fs.writeFileSync(path.join(OUT, 'tables.json'), JSON.stringify(sets))
// Our own libraries: windows, web apps, games and practice versions of what no browser can run.
const own = {}
const walk = (d, at = '') => { for (const e of fs.readdirSync(d, { withFileTypes: true })) if (e.isDirectory()) { if (e.name !== '__pycache__') walk(path.join(d, e.name), at + e.name + '/') } else if (e.name.endsWith('.py')) own[at + e.name] = fs.readFileSync(path.join(d, e.name), 'utf8') }
if (fs.existsSync(path.join(ROOT, 'tools/python/libs'))) walk(path.join(ROOT, 'tools/python/libs'))
fs.writeFileSync(path.join(OUT, 'own.json'), JSON.stringify(own))
if (fs.existsSync(path.join(ROOT, 'tools/python/names.json'))) fs.copyFileSync(path.join(ROOT, 'tools/python/names.json'), path.join(OUT, 'names.json'))
fs.writeFileSync(path.join(OUT, 'lock.json'), JSON.stringify({ info: lock.info, packages }))
// Everything big travels squeezed, as {"gzip": base64}, and is opened by the page itself, so no server setting is needed.
let before = 0, after = 0
for (const f of fs.readdirSync(OUT)) if (/\.(json|wasm)$/.test(f) && !/^(lock|names)\.json$|^pyodide/.test(f)) {
  const raw = fs.readFileSync(path.join(OUT, f)), small = JSON.stringify({ gzip: zlib.gzipSync(raw, { level: 9 }).toString('base64') })
  fs.rmSync(path.join(OUT, f)); fs.writeFileSync(path.join(OUT, f.endsWith('.json') ? f : `${f}.json`), small); before += raw.length; after += small.length
}
console.log('squeezed', (before / 1e6).toFixed(0), 'MB to', (after / 1e6).toFixed(0), 'MB')
fs.writeFileSync(STAMP, mark)
