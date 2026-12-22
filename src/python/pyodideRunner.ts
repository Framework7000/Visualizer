// Runs real Python in the browser using Pyodide (CPython compiled to
// WebAssembly), AND traces it line-by-line so the UI can replay execution as
// an animated visualisation (highlighting the running line, showing variables
// as boxes, and lists as animated bars) — not just print text.
//
// Note: Pyodide downloads its runtime from a CDN the first time it is used, so
// this mode needs an internet connection and does NOT work inside a sandboxed
// preview that blocks outside requests. Failures are reported clearly.

import { Frame, TreeNode } from '../lang/types'
import { buildFrames, RawTrace } from './buildFrames'

export interface PyRunResult {
  frames: Frame[] // step-by-step trace, for the animated visualiser
  tree: TreeNode[] // recursion tree (calls made over the run)
  output: string // full console output
  images: string[] // base64-encoded PNGs from matplotlib figures
  error: string | null
  errorLine: number | null
  truncated: boolean // true if the trace hit the step cap
}

// Pyodide is exposed on the global scope by its loader script.
type Pyodide = {
  runPythonAsync: (code: string) => Promise<unknown>
  loadPackagesFromImports: (code: string) => Promise<unknown>
  setStdout: (opts: { batched: (s: string) => void }) => void
  setStderr: (opts: { batched: (s: string) => void }) => void
  globals: { set: (name: string, value: unknown) => void }
}

const PYODIDE_VERSION = 'v0.26.2'
const PYODIDE_BASE = `https://cdn.jsdelivr.net/pyodide/${PYODIDE_VERSION}/full/`

const FRIENDLY_LOAD_ERROR =
  "Couldn't load the full Python engine. It needs an internet connection the first time. " +
  'Check your connection and press Run again.'

let pyodidePromise: Promise<Pyodide> | null = null

function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[data-pyodide]`)
    if (existing) {
      resolve()
      return
    }
    const script = document.createElement('script')
    script.src = src
    script.dataset.pyodide = 'true'
    script.onload = () => resolve()
    script.onerror = () => {
      script.remove() // so the next try can start fresh
      reject(new Error(FRIENDLY_LOAD_ERROR))
    }
    document.head.appendChild(script)
  })
}

// Loads (and caches) the Pyodide runtime. Safe to call repeatedly.
export function getPyodide(onStatus?: (msg: string) => void): Promise<Pyodide> {
  if (!pyodidePromise) {
    pyodidePromise = (async () => {
      onStatus?.('Downloading Python… (first time only)')
      const g = globalThis as unknown as {
        loadPyodide?: (opts: { indexURL: string }) => Promise<Pyodide>
      }
      if (!g.loadPyodide) {
        await loadScript(PYODIDE_BASE + 'pyodide.js')
      }
      if (!g.loadPyodide) throw new Error(FRIENDLY_LOAD_ERROR)
      onStatus?.('Starting Python…')
      return g.loadPyodide({ indexURL: PYODIDE_BASE })
    })().catch((e) => {
      pyodidePromise = null // allow a later retry
      throw e
    })
  }
  return pyodidePromise
}

// Python-side setup: a quiet matplotlib backend, input() and turtle support for
// the browser, and a tracer that records what every line of the learner's code did.
const PY_SETUP = String.raw`
import os, sys, io, json, math, types, time, contextlib, traceback, builtins
os.environ.setdefault('MPLBACKEND', 'AGG')
import warnings
warnings.filterwarnings('ignore')

_GN_FILE = '<your_code>'

class _GNStop(BaseException):
    pass

# ---- input() and sleep() that work in a browser ----
def _gn_input(prompt=''):
    from js import prompt as _ask
    answer = _ask(str(prompt) or 'Type your answer:')
    answer = '' if answer is None else str(answer)
    print(str(prompt) + answer)
    return answer
time.sleep = lambda *_: None

# ---- A small turtle module (the real one needs a desktop window) ----
class _GNDraw:
    lines, fills, state = [], [], None
    @classmethod
    def reset(cls):
        cls.lines, cls.fills, cls.state = [], [], None

def _gn_color(c):
    if len(c) == 1:
        c = c[0]
    if isinstance(c, str):
        return c
    top = 1.0 if all(x <= 1 for x in c) else 255
    return 'rgb(%d,%d,%d)' % tuple(int(255 * x / top) for x in c[:3])

class Turtle:
    def __init__(self, *a, **k):
        self._x = self._y = self._a = 0.0
        self._pen, self._hide, self._w = True, False, 3
        self._c = self._f = '#22d3ee'
        self._poly = None
        self._mark()
    def __repr__(self):
        return 'turtle at (%d, %d)' % (self._x, self._y)
    def _mark(self):
        _GNDraw.state = [round(self._x, 2), round(self._y, 2), self._a, self._pen, self._c, self._w, self._hide]
    def goto(self, x, y=None):
        if y is None:
            x, y = x
        if self._pen and len(_GNDraw.lines) < 6000:
            _GNDraw.lines.append([round(self._x, 2), round(self._y, 2), round(x, 2), round(y, 2), self._c, self._w])
        self._x, self._y = x, y
        if self._poly is not None:
            self._poly.append([round(x, 2), round(y, 2)])
        self._mark()
    def forward(self, d):
        r = math.radians(self._a)
        self.goto(self._x + d * math.cos(r), self._y + d * math.sin(r))
    def backward(self, d):
        self.forward(-d)
    def left(self, a):
        self._a += a
        self._mark()
    def right(self, a):
        self.left(-a)
    def setheading(self, a):
        self._a = a
        self._mark()
    def home(self):
        self.goto(0, 0)
        self.setheading(0)
    def setx(self, x):
        self.goto(x, self._y)
    def sety(self, y):
        self.goto(self._x, y)
    def circle(self, radius, extent=360, steps=None):
        n = steps or max(3, int(abs(extent) / 10))
        turn = extent / n * (1 if radius >= 0 else -1)
        step = 2 * abs(radius) * math.sin(math.radians(abs(extent) / n / 2))
        self._a += turn / 2
        for _ in range(n):
            self.forward(step)
            self._a += turn
        self._a -= turn / 2
        self._mark()
    def dot(self, size=8, *color):
        r = (size or 8) / 2
        pts = [[round(self._x + r * math.cos(t * math.pi / 10), 2), round(self._y + r * math.sin(t * math.pi / 10), 2)] for t in range(20)]
        _GNDraw.fills.append({'points': pts, 'color': _gn_color(color) if color else self._c})
        self._mark()
    def penup(self):
        self._pen = False
        self._mark()
    def pendown(self):
        self._pen = True
        self._mark()
    def isdown(self):
        return self._pen
    def pensize(self, w=None):
        if w is None:
            return self._w
        self._w = max(1, min(40, w))
        self._mark()
    def pencolor(self, *c):
        if not c:
            return self._c
        self._c = _gn_color(c)
        self._mark()
    def fillcolor(self, *c):
        if not c:
            return self._f
        self._f = _gn_color(c)
    def color(self, *c):
        if not c:
            return self._c, self._f
        if len(c) == 2:
            self._c, self._f = _gn_color(c[:1]), _gn_color(c[1:])
        else:
            self._c = self._f = _gn_color(c)
        self._mark()
    def begin_fill(self):
        self._poly = [[self._x, self._y]]
    def end_fill(self):
        if self._poly and len(self._poly) > 2:
            _GNDraw.fills.append({'points': self._poly, 'color': self._f})
        self._poly = None
    def hideturtle(self):
        self._hide = True
        self._mark()
    def showturtle(self):
        self._hide = False
        self._mark()
    def clear(self):
        _GNDraw.lines.append(None)
        _GNDraw.fills.append(None)
    def reset(self):
        self.clear()
        self.__init__()
    def position(self):
        return (self._x, self._y)
    def xcor(self):
        return self._x
    def ycor(self):
        return self._y
    def heading(self):
        return self._a % 360
    def distance(self, x, y=None):
        if isinstance(x, Turtle):
            x, y = x._x, x._y
        elif y is None:
            x, y = x
        return math.hypot(x - self._x, y - self._y)
    def towards(self, x, y=None):
        if y is None:
            x, y = x
        return math.degrees(math.atan2(y - self._y, x - self._x)) % 360
    fd, bk, back, lt, rt, seth = forward, backward, backward, left, right, setheading
    pu = up = penup
    pd = down = pendown
    width, ht, st, pos = pensize, hideturtle, showturtle, position
    setpos = setposition = goto
    def __getattr__(self, name):  # speed(), shape(), write() and other window-only commands
        if name.startswith('_'):
            raise AttributeError(name)
        return lambda *a, **k: None

class _GNScreen:
    def __getattr__(self, name):
        if name.startswith('_'):
            raise AttributeError(name)
        return lambda *a, **k: None

class _GNTurtleModule(types.ModuleType):
    def __getattr__(self, name):
        if name.startswith('__'):
            raise AttributeError(name)
        if name in ('Screen', 'getscreen'):
            return _GNScreen
        if name in ('Turtle', 'RawTurtle', 'Pen'):
            return Turtle
        if self.__dict__.get('_one') is None:
            self.__dict__['_one'] = Turtle()
        return getattr(self.__dict__['_one'], name)

_gn_turtle = _GNTurtleModule('turtle')
_gn_turtle.__dict__['_one'] = None
_gn_turtle.__dict__['__all__'] = [n for n in dir(Turtle) if not n.startswith('_')] + [
    'Turtle', 'Screen', 'speed', 'shape', 'write', 'bgcolor', 'done', 'mainloop', 'exitonclick', 'tracer', 'update', 'title', 'setup', 'colormode', 'stamp']
sys.modules['turtle'] = _gn_turtle

# ---- Turning values into something the page can draw ----
def _gn_snap(v, depth=0):
    try:
        if v is None or isinstance(v, bool):
            return v
        if isinstance(v, int):
            return v if abs(v) < 2 ** 53 else str(v)
        if isinstance(v, float):
            return v if math.isfinite(v) else str(v)
        if isinstance(v, str):
            return v if len(v) <= 120 else v[:120] + '\u2026'
        if depth > 3:
            return '\u2026'
        if isinstance(v, (list, tuple, set, frozenset)) or type(v).__name__ == 'deque':
            items = list(v)
            if isinstance(v, (set, frozenset)):
                try:
                    items.sort()
                except Exception:
                    pass
            return [_gn_snap(x, depth + 1) for x in items[:60]]
        if isinstance(v, dict):
            return {'__kind__': 'dict', 'entries': [[str(k), _gn_snap(x, depth + 1)] for k, x in list(v.items())[:30]]}
        cls = type(v)
        if cls.__module__ == '__main__' and hasattr(v, '__dict__') and not isinstance(v, Turtle):
            return {'__kind__': 'dict', 'typeName': cls.__name__,
                    'entries': [[str(k), _gn_snap(x, depth + 1)] for k, x in list(vars(v).items())[:20]]}
        return (cls.__name__ + ': ' + repr(v))[:240]
    except Exception:
        return '\u2026'

def _gn_vars(scope, d):
    for k, val in list(scope.items()):
        if k in d or k.startswith('_') or isinstance(val, (type, types.ModuleType, Turtle, _GNScreen)):
            continue
        if callable(val) and type(val).__module__ != '__main__':
            continue
        if len(d) >= 24:
            break
        d[k] = _gn_snap(val)
    return d

def _gn_arg(v):
    s = repr(v)
    return s if len(s) <= 12 else s[:11] + '\u2026'

def _gn_run(_src):
    events, nodes, active = [], [], []
    MAX = 2500
    truncated = [False]
    ticks = [0]
    started = time.monotonic()
    buf = io.StringIO()
    g = {'__name__': '__main__', 'input': _gn_input}
    _GNDraw.reset()
    _gn_turtle.__dict__['_one'] = None

    def names(frame):
        out = []
        while frame is not None:
            if frame.f_code.co_filename == _GN_FILE and not frame.f_code.co_name.startswith('<'):
                out.append(frame.f_code.co_name)
            frame = frame.f_back
        return out[::-1]

    def record(kind, frame, value=None):
        if len(events) >= MAX:
            truncated[0] = True
            return
        d = {} if frame.f_code.co_name == '<module>' else _gn_vars(frame.f_locals, {})
        events.append({
            'k': kind, 'line': frame.f_lineno, 'fid': id(frame), 'vars': _gn_vars(g, d),
            'out': buf.tell(), 'stack': names(frame), 'node': active[-1] if active else -1, 'val': _gn_snap(value),
            'pen': _GNDraw.state and [len(_GNDraw.lines), len(_GNDraw.fills)] + _GNDraw.state,
        })

    def tracer(frame, event, arg):
        code = frame.f_code
        if code.co_filename != _GN_FILE:
            return None
        name = code.co_name
        if name != '<module>' and (name.startswith('<') or not code.co_flags & 1):
            return None  # lambdas, generators and class bodies run as one step
        ticks[0] += 1
        if ticks[0] % 500 == 0 and time.monotonic() - started > 12:
            raise _GNStop()
        if event == 'call' and name != '<module>':
            if len(nodes) < 400:
                args = code.co_varnames[:code.co_argcount]
                label = name + '(' + ', '.join(_gn_arg(frame.f_locals.get(a)) for a in args if a != 'self') + ')'
                nodes.append({'id': len(nodes), 'parent': active[-1] if active else -1, 'label': label,
                              'depth': len(active), 'born': len(events), 'dead': -1})
                active.append(len(nodes) - 1)
            else:
                active.append(-1)
            record('call', frame)
        elif event == 'line':
            record('line', frame)
        elif event == 'return':
            record('return', frame, arg)
            if name != '<module>' and active:
                node = active.pop()
                if node >= 0:
                    nodes[node]['dead'] = len(events)
        return tracer

    error = None
    try:
        code = compile(_src, _GN_FILE, 'exec')
        with contextlib.redirect_stdout(buf):
            sys.settrace(tracer)
            try:
                exec(code, g)
            finally:
                sys.settrace(None)
    except _GNStop:
        error = 'This program never stops. Check that your loop has a way to end.'
    except SystemExit:
        pass
    except BaseException:
        error = traceback.format_exc()

    return json.dumps({'events': events, 'tree': nodes, 'output': buf.getvalue(), 'error': error,
                       'truncated': truncated[0], 'lines': _GNDraw.lines, 'fills': _GNDraw.fills})
`

// After the user's code runs, grab any matplotlib figures as PNG images.
const FIGURE_CAPTURE = `
import base64 as _b64, io as _io, json as _json
_imgs = []
try:
    import matplotlib.pyplot as _plt
    for _n in _plt.get_fignums():
        _fig = _plt.figure(_n)
        _buf2 = _io.BytesIO()
        _fig.savefig(_buf2, format='png', bbox_inches='tight', transparent=True, dpi=130)
        _imgs.append(_b64.b64encode(_buf2.getvalue()).decode())
    _plt.close('all')
except Exception:
    pass
_json.dumps(_imgs)
`

export async function runPython(code: string, onStatus?: (msg: string) => void): Promise<PyRunResult> {
  const empty: PyRunResult = { frames: [], tree: [], output: '', images: [], error: null, errorLine: null, truncated: false }
  try {
    const pyodide = await getPyodide(onStatus)
    if (!ready) {
      onStatus?.('Getting things ready…')
      await pyodide.runPythonAsync(PY_SETUP)
      ready = true
    }
    onStatus?.('Checking which libraries you need…')
    await pyodide.loadPackagesFromImports(code)

    onStatus?.('Recording every step…')
    pyodide.globals.set('_gn_src', code)
    const raw = JSON.parse((await pyodide.runPythonAsync('_gn_run(_gn_src)')) as string) as RawTrace

    let images: string[] = []
    try {
      images = JSON.parse((await pyodide.runPythonAsync(FIGURE_CAPTURE)) as string)
    } catch {
      // no plots, or matplotlib not used
    }
    const { frames, tree } = buildFrames(raw, code)
    return { ...empty, frames, tree, images, output: raw.output, truncated: raw.truncated, ...explain(raw.error) }
  } catch (e) {
    return { ...empty, ...explain(e instanceof Error ? e.message : String(e)) }
  }
}

let ready = false

// Turns a Python traceback into one short message and a line number.
function explain(message: string | null): { error: string | null; errorLine: number | null } {
  if (!message) return { error: null, errorLine: null }
  const lines = [...message.matchAll(/File "<your_code>", line (\d+)/g)]
  if (lines.length === 0) return { error: message, errorLine: null }
  const last = message.trim().split('\n').pop() ?? message
  return { error: last, errorLine: Number(lines[lines.length - 1][1]) }
}
