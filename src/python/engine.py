# Runs a learner's program in real Python and writes down what every line did.
# The page turns these notes into the animation (see buildFrames.ts).
import os, sys, io, ast, re, json, math, types, time, random, contextlib, traceback, builtins, shutil
os.environ.setdefault('MPLBACKEND', 'AGG')
import warnings

FILE = '<your_code>'
INNER = 1000000  # added to the line number of "if x: this part", so it can be told apart


class Stop(BaseException):
    """The program was still going after a long time."""


class Ask(BaseException):
    """The program needs an answer from the learner."""


ALMOST_ALL = (Exception, SystemExit, KeyboardInterrupt, GeneratorExit)


class Now:
    """Everything about the program that is running."""
    answers = []
    asked = None
    slept = 0.0
    started = 0.0
    full = False
    hear = None  # the page listens while a long program prints
    heard = 0.0
    epoch = None  # how a library tells about its training
    whole = []  # names holding a decimal like 87.0


class Paper(io.StringIO):
    """What the program prints. The newest line is also told to the page, so waiting is not silent."""
    def write(self, text):
        if Now.hear is not None and _real['monotonic']() - Now.heard > 0.12 and text.strip():
            Now.heard = _real['monotonic']()
            with contextlib.suppress(Exception):
                Now.hear(text.strip().split('\n')[-1][:70])
        return super().write(text)


# ---- input() ----------------------------------------------------------------
def gn_input(prompt=''):
    prompt = str(prompt)
    if Now.asked is not None or not Now.answers:
        Now.asked = prompt
        sys.stdout.write(prompt)
        raise Ask()
    answer = Now.answers.pop(0)
    sys.stdout.write(prompt + answer + '\n')
    return answer


class Keyboard(io.TextIOBase):
    def readable(self):
        return True

    def readline(self, *_):
        return gn_input() + '\n'

    def read(self, *_):
        return self.readline()

    def __iter__(self):
        while True:
            line = self.readline()
            if line == '\n':
                return
            yield line


# ---- A clock that never makes anybody wait ----------------------------------
_real = {n: getattr(time, n) for n in ('time', 'perf_counter', 'monotonic', 'time_ns')}


def gn_sleep(seconds=0):
    Now.slept += max(0, float(seconds))
    if Now.full and _real['monotonic']() - Now.started > 3:
        raise Stop()


time.sleep = gn_sleep
time.time = lambda: _real['time']() + Now.slept
time.perf_counter = lambda: _real['perf_counter']() + Now.slept
time.monotonic = lambda: _real['monotonic']() + Now.slept
time.time_ns = lambda: _real['time_ns']() + int(Now.slept * 1e9)


# ---- The same luck every time a program starts again after an answer --------
class Luck:
    dice = random.Random(1)


def gn_urandom(n):
    return Luck.dice.randbytes(n)


os.urandom = gn_urandom
random._urandom = gn_urandom


# ---- Threads and helpers that need more than one worker -----------------------
def words_here():
    """The word lists come with the site, so there is nothing to download."""
    with contextlib.suppress(Exception):
        import nltk

        def download(what='all', *a, quiet=False, **k):
            if not quiet:
                print('[nltk_data] %s is ready' % what)
            return True
        nltk.download = download


def one_learner():
    """gensim teaches with helpers in the background; here it reads everything itself."""
    with contextlib.suppress(Exception):
        from gensim.models.word2vec import Word2Vec

        def epoch(self, data, cur_epoch=0, total_examples=None, total_words=None, *a, **k):
            import numpy as np
            rate = self.alpha - (self.alpha - self.min_alpha) * cur_epoch / max(1, self.epochs)
            V, O, know, seen = self.wv.vectors, self.syn1neg if getattr(self, 'syn1neg', None) is not None else np.zeros_like(self.wv.vectors), self.wv.key_to_index, 0
            dice = np.random.RandomState(self.seed + cur_epoch)
            soft = lambda x: 1 / (1 + np.exp(-np.clip(x, -12, 12)))
            for row in data:
                ids = [know[w] for w in row if w in know]
                seen += len(ids)
                for i, c in enumerate(ids):
                    near = [ids[j] for j in range(max(0, i - self.window), min(len(ids), i + self.window + 1)) if j != i]
                    for o in near:
                        picks = np.concatenate([[o], dice.randint(0, len(V), 5)])
                        want = (picks == o).astype(np.float32)
                        err = (want - soft(O[picks] @ V[c])) * rate
                        move = err @ O[picks]
                        np.add.at(O, picks, np.outer(err, V[c]))
                        V[c] += move
            return seen, seen, 1
        Word2Vec._train_epoch = epoch


def one_worker(full=True):
    import threading

    def start(self):
        self._started.set()
        try:
            self.run()
        finally:
            self._gn_done = True
            with contextlib.suppress(Exception):
                self._is_stopped = True

    threading.Thread.start = start
    threading.Thread.join = lambda self, timeout=None: None
    threading.Thread.is_alive = lambda self: False
    threading.Thread._delete = lambda self: None

    class Timer(threading.Thread):
        def __init__(self, interval, function, args=None, kwargs=None):
            super().__init__()
            self.interval, self.function, self.args, self.kwargs = interval, function, args or [], kwargs or {}

        def run(self):
            gn_sleep(self.interval)
            if not getattr(self, 'cancelled', False):
                self.function(*self.args, **self.kwargs)

        def cancel(self):
            self.cancelled = True

    threading.Timer = Timer

    if not full:
        return
    import concurrent.futures as cf

    class Pool(cf.Executor):
        def __init__(self, *a, **k):
            pass

        def submit(self, fn, /, *a, **k):
            f = cf.Future()
            try:
                f.set_result(fn(*a, **k))
            except Exception as e:
                f.set_exception(e)
            return f

        def map(self, fn, *its, timeout=None, chunksize=1):
            return iter([fn(*x) for x in zip(*its)])

    import concurrent.futures.thread as cft
    cft.ThreadPoolExecutor = Pool
    cf.__dict__['ThreadPoolExecutor'] = cf.__dict__['ProcessPoolExecutor'] = Pool

    import multiprocessing as mp  # the real one, with workers that take turns

    class Process(threading.Thread):
        exitcode = 0
        pid = 1

    class MPool:
        def __init__(self, *a, **k):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *a):
            return None

        def map(self, fn, it, *a):
            return [fn(x) for x in it]

        imap = imap_unordered = map

        def starmap(self, fn, it, *a):
            return [fn(*x) for x in it]

        def apply(self, fn, args=(), kwds={}):
            return fn(*args, **kwds)

        def close(self):
            pass

        join = terminate = close

    import queue
    mp.Process, mp.Pool, mp.Queue, mp.Lock = Process, MPool, queue.Queue, threading.Lock
    mp.cpu_count = lambda: 4
    mp.current_process = threading.current_thread
    mp.freeze_support = lambda: None
    mp.set_start_method = lambda *a, **k: None


def own_loop():
    """asyncio with a clock that jumps ahead, so nothing really waits."""
    import asyncio
    from asyncio import base_events, events

    class Selector:
        def __init__(self, loop):
            self.loop = loop

        def select(self, timeout=None):
            if timeout:
                self.loop.now += timeout
                gn_sleep(timeout)
            elif timeout is None:
                raise RuntimeError('This program waits for something that never happens.')
            return []

        def close(self):
            pass

    class Loop(base_events.BaseEventLoop):
        def __init__(self):
            super().__init__()
            self.now = 0.0
            self._selector = Selector(self)

        def time(self):
            return self.now

        def _process_events(self, _):
            pass

        def _write_to_self(self):
            pass

        def run_in_executor(self, executor, func, *args):
            f = self.create_future()
            try:
                f.set_result(func(*args))
            except Exception as e:
                f.set_exception(e)
            return f

    class Policy(events.BaseDefaultEventLoopPolicy):
        _loop_factory = Loop

    return Policy()


# ---- A turtle that draws on the page (the real one needs a desktop window) ----
class Draw:
    lines, fills, words, state, paper = [], [], [], None, None
    size = (400, 400)
    timers = []

    @classmethod
    def reset(cls):
        cls.lines, cls.fills, cls.words, cls.state, cls.paper, cls.timers = [], [], [], None, None, []


def color_of(c):
    if len(c) == 1:
        c = c[0]
    if isinstance(c, str) or c is None:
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
        Draw.state = [round(self._x, 2), round(self._y, 2), self._a, self._pen, self._c, self._w, self._hide]

    def goto(self, x, y=None):
        if y is None:
            x, y = x
        if self._pen and len(Draw.lines) < 6000:
            Draw.lines.append([round(self._x, 2), round(self._y, 2), round(x, 2), round(y, 2), self._c, self._w])
        self._x, self._y = x, y
        if self._poly is not None:
            self._poly.append([round(x, 2), round(y, 2)])
        self._mark()

    def teleport(self, x=None, y=None, fill_gap=False):
        self._x, self._y = self._x if x is None else x, self._y if y is None else y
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

    def dot(self, size=None, *color):
        r = (size or max(self._w + 4, self._w * 2)) / 2
        pts = [[round(self._x + r * math.cos(t * math.pi / 10), 2), round(self._y + r * math.sin(t * math.pi / 10), 2)] for t in range(20)]
        Draw.fills.append({'points': pts, 'color': color_of(color) if color else self._c})
        self._mark()

    def stamp(self):
        a = math.radians(self._a)
        pts = [[round(self._x + r * math.cos(a + t), 2), round(self._y + r * math.sin(a + t), 2)] for r, t in ((10, 0), (8, 2.5), (8, -2.5))]
        Draw.fills.append({'points': pts, 'color': self._f})
        self._mark()
        return len(Draw.fills)

    def write(self, arg='', move=False, align='left', font=('Arial', 8, 'normal')):
        size = next((f for f in font if isinstance(f, (int, float))), 8) if isinstance(font, (tuple, list)) else 8
        Draw.words.append([round(self._x, 2), round(self._y, 2), str(arg)[:200], self._c, size, align])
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
        self._c = color_of(c)
        self._mark()

    def fillcolor(self, *c):
        if not c:
            return self._f
        self._f = color_of(c)

    def color(self, *c):
        if not c:
            return self._c, self._f
        if len(c) == 2:
            self._c, self._f = color_of(c[:1]), color_of(c[1:])
        else:
            self._c = self._f = color_of(c)
        self._mark()

    def begin_fill(self):
        self._poly = [[self._x, self._y]]

    def end_fill(self):
        if self._poly and len(self._poly) > 2:
            Draw.fills.append({'points': self._poly, 'color': self._f})
        self._poly = None
        self._mark()

    def filling(self):
        return self._poly is not None

    def hideturtle(self):
        self._hide = True
        self._mark()

    def showturtle(self):
        self._hide = False
        self._mark()

    def isvisible(self):
        return not self._hide

    def clear(self):
        Draw.lines.append(None)
        Draw.fills.append(None)
        Draw.words.append(None)
        self._mark()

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
        if isinstance(x, Turtle):
            x, y = x._x, x._y
        elif y is None:
            x, y = x
        return math.degrees(math.atan2(y - self._y, x - self._x)) % 360

    def clone(self):
        t = Turtle()
        t.__dict__.update(self.__dict__)
        return t

    def getscreen(self):
        return Screen()

    fd, bk, back, lt, rt, seth = forward, backward, backward, left, right, setheading
    pu = up = penup
    pd = down = pendown
    width, ht, st, pos = pensize, hideturtle, showturtle, position
    setpos = setposition = goto

    def __getattr__(self, name):  # speed(), shape() and other window-only commands
        if name.startswith('_'):
            raise AttributeError(name)
        return lambda *a, **k: None


class Screen:
    def bgcolor(self, *c):
        if not c:
            return Draw.paper or 'white'
        Draw.paper = color_of(c)
        if Draw.state is None:
            Draw.state = [0, 0, 0, True, '#22d3ee', 3, True]

    def textinput(self, title='', prompt=''):
        return gn_input(str(prompt or title) + ' ')

    def numinput(self, title='', prompt='', default=None, minval=None, maxval=None):
        try:
            return float(gn_input(str(prompt or title) + ' '))
        except ValueError:
            return default

    def ontimer(self, fun, t=0):
        Draw.timers.append((t, fun))

    def mainloop(self, *a):
        for _ in range(400):
            if not Draw.timers or Now.full:
                break
            t, fun = Draw.timers.pop(0)
            gn_sleep(t / 1000)
            fun()

    done = exitonclick = mainloop

    def window_width(self):
        return Draw.size[0]

    def window_height(self):
        return Draw.size[1]

    def setup(self, width=400, height=400, *a, **k):
        Draw.size = (width if width > 1 else 400, height if height > 1 else 400)

    def screensize(self, *a, **k):
        return Draw.size

    def turtles(self):
        return []

    def __getattr__(self, name):
        if name.startswith('_'):
            raise AttributeError(name)
        return lambda *a, **k: None


class TurtleModule(types.ModuleType):
    def __getattr__(self, name):
        if name.startswith('__'):
            raise AttributeError(name)
        if name in ('Screen', 'getscreen', '_Screen', 'TurtleScreen'):
            return Screen
        if name in ('Turtle', 'RawTurtle', 'Pen', 'RawPen'):
            return Turtle
        if name == 'Vec2D':
            return lambda x, y: (x, y)
        if name in ('Terminator', 'TurtleGraphicsError'):
            return Exception
        if hasattr(Screen, name):
            return getattr(Screen(), name)
        if self.__dict__.get('_one') is None:
            self.__dict__['_one'] = Turtle()
        return getattr(self.__dict__['_one'], name)


turtle_module = TurtleModule('turtle')
turtle_module.__dict__['_one'] = None
turtle_module.__dict__['__all__'] = [n for n in dir(Turtle) if not n.startswith('_')] + [n for n in dir(Screen) if not n.startswith('_') and not hasattr(Turtle, n)] + [
    'Turtle', 'Screen', 'speed', 'shape', 'shapesize', 'tracer', 'update', 'title', 'colormode', 'delay', 'listen', 'onkey', 'onkeypress', 'onclick', 'onscreenclick', 'bye', 'register_shape', 'addshape', 'undo']
sys.modules['turtle'] = turtle_module


# ---- Windows, web pages and games ------------------------------------------------
os.environ.update(SEABORN_DATA='/home/pyodide/seaborn-data', NLTK_DATA='/home/pyodide/nltk_data', MPLBACKEND='agg', OPENBLAS_NUM_THREADS='1')


class Ui:
    """What a tkinter window, a Streamlit page or a game shows right now. Our own
    libraries (tools/python/libs) set draw, and hear clicks through on."""
    draw = None    # gives the picture as plain data
    on = None      # called with what the person did
    again = False  # Streamlit: run the whole program again after a click
    fresh = None   # Streamlit: an empty page before that
    dirty = True
    all, last, at = [], None, -1

    @classmethod
    def reset(cls):
        cls.draw = cls.on = cls.last = None
        cls.again, cls.dirty, cls.all, cls.at = False, True, [], -1
        for name in ('gn_ai', 'torchvision'):  # says again what is only practice
            m = sys.modules.get(name)
            if m is not None:
                m._told.clear()
        for name in ('tkinter', 'streamlit', 'pygame', 'gradio', 'customtkinter', 'pgzrun'):  # a new window for every run
            for m in [m for m in sys.modules if m == name or m.startswith(name + '.')]:
                del sys.modules[m]

    @classmethod
    def show(cls, draw, on=None, again=False):
        cls.draw, cls.on, cls.again, cls.dirty = draw, on, again, True

    @classmethod
    def save(cls):
        if cls.draw is None:
            return -1
        if cls.dirty:
            cls.dirty = False
            s = json.dumps(cls.draw(), default=str)
            if s != cls.last and len(cls.all) < 700:
                cls.all.append(s)
                cls.last, cls.at = s, len(cls.all) - 1
        return cls.at


class Live:
    """The program that is still waiting for clicks."""
    key, done, g, main, buf, starts, code = None, 0, None, None, None, {}, None


# ---- Turning values into something the page can draw --------------------------
class Heap:
    """Objects made from the learner's own classes, and which ones they point to."""
    now = {}
    all = []
    last = None

    @classmethod
    def save(cls):
        if not any(isinstance(x, dict) and x.get('ref') for o in cls.now.values() for _, x in o['entries']):
            return -1
        s = json.dumps(cls.now)
        if s != cls.last:
            cls.all.append(cls.now)
            cls.last = s
        return len(cls.all) - 1


def mine(v):
    return type(v).__module__ == '__main__' and hasattr(v, '__dict__') and not isinstance(v, (Turtle, type, BaseException))


def thing(v, text=None):
    return {'__kind__': 'obj', 'typeName': type(v).__name__, 'text': (repr(v) if text is None else text)[:600]}


def describe(v):
    """The fields of one of the learner's own objects."""
    slots = [s for c in type(v).__mro__ for s in ([c.__dict__['__slots__']] if isinstance(c.__dict__.get('__slots__'), str) else c.__dict__.get('__slots__', ())) if hasattr(v, s)] if hasattr(type(v), '__slots__') else []
    fields = {**{s: getattr(v, s) for s in slots if s != '__dict__'}, **getattr(v, '__dict__', {})}
    return list(fields.items())[:20]


def snap(v, depth=0):
    try:
        if v is None or isinstance(v, bool):
            return v
        t = type(v)
        if t is int:
            return v if abs(v) < 2 ** 53 else {'__kind__': 'obj', 'typeName': 'int', 'text': str(v)[:600] if abs(v) < 10 ** 4000 else 'a number with thousands of digits'}
        if t is float:
            return v if math.isfinite(v) else thing(v)
        if isinstance(v, str) and t.__module__ != '__main__':
            if '\n' in v and depth == 0:
                return v if len(v) <= 6000 else v[:6000] + '…'
            return str(v) if len(v) <= 160 else v[:160] + '…'
        if depth > 3:
            return '…'
        name = t.__name__
        if isinstance(v, (list, set, frozenset, tuple)) or name == 'deque':
            if isinstance(v, tuple) and hasattr(v, '_fields'):
                return {'__kind__': 'dict', 'typeName': name, 'entries': [[k, snap(x, depth + 1)] for k, x in zip(v._fields, v)]}
            items = list(v)
            if isinstance(v, (set, frozenset)):
                with contextlib.suppress(Exception):
                    items.sort()
            cells = [snap(x, depth + 1) for x in items[:60]]
            return cells if isinstance(v, list) else {'__seq__': 'set' if isinstance(v, (set, frozenset)) else 'tuple' if isinstance(v, tuple) else name, 'v': cells}
        if isinstance(v, dict):
            d = {'__kind__': 'dict', 'entries': [[k if isinstance(k, str) else repr(k), snap(x, depth + 1)] for k, x in list(v.items())[:30]]}
            if name not in ('dict', 'defaultdict', 'OrderedDict'):
                d['typeName'] = name
            return d
        if mine(v):
            if depth > 0 and any(mine(x) for _, x in describe(v)):
                keep(v)
            return {'__kind__': 'dict', 'typeName': name, 'id': id(v), 'entries': [[str(k), snap(x, depth + 1)] for k, x in describe(v)]}
        if hasattr(v, 'dtype') and hasattr(v, 'shape'):
            return numbers(v, name, depth)
        if isinstance(v, (int, float)) and t.__module__ != '__main__':
            return snap(v.item() if hasattr(v, 'item') else float(v) if isinstance(v, float) else int(v))
        return thing(v)
    except Exception:
        return {'__kind__': 'obj', 'typeName': type(v).__name__, 'text': type(v).__name__}


def numbers(v, name, depth):
    if name == 'Series':
        return {'__kind__': 'dict', 'typeName': 'Series', 'entries': [[str(k), snap(plain(x), depth + 1)] for k, x in list(v.items())[:14]]}
    if v.shape == ():
        return snap(v.item())
    if len(v.shape) == 1 and v.shape[0] <= 60:
        return [snap(x) for x in v.tolist()]
    if len(v.shape) == 2 and v.shape[0] <= 24 and v.shape[1] <= 14:
        return [[snap(x) for x in r] for r in v.tolist()]
    return {'__kind__': 'obj', 'typeName': name, 'text': ' × '.join(map(str, v.shape)) + ' ' + str(v.dtype)}


def plain(x):
    return x.item() if hasattr(x, 'item') and getattr(x, 'shape', ()) == () else x if x is None or isinstance(x, (str, int, float, bool)) else str(x)


def table(v):
    rows = v.head(8)
    return {'__kind__': 'obj', 'typeName': 'table', 'text': '%d rows × %d columns' % v.shape,
            'table': {'cols': [str(c) for c in list(v.columns)[:8]], 'rows': [[str(i)] + [cell(x) for x in r] for i, r in zip(rows.index, rows.iloc[:, :8].values.tolist())], 'more': max(0, v.shape[0] - 8)}}


def cell(x):
    return ('%.4g' % x if abs(x) < 1e6 else '%.0f' % x) if isinstance(x, float) else str(x)[:18]


def keep(v):
    """Follow links from object to object: linked lists, trees, graphs, friends."""
    todo = [v]
    while todo and len(Heap.now) < 48:
        o = todo.pop(0)
        if id(o) in Heap.now:
            continue
        row = Heap.now[id(o)] = {'typeName': type(o).__name__, 'entries': []}
        for k, x in describe(o):
            if mine(x):
                row['entries'].append([k, {'ref': id(x), 'typeName': type(x).__name__}])
                todo.append(x)
            elif isinstance(x, (list, tuple)) and x and all(mine(y) for y in x):
                for i, y in enumerate(x[:12]):
                    row['entries'].append(['%s[%d]' % (k, i), {'ref': id(y), 'typeName': type(y).__name__}])
                    todo.append(y)
            else:
                row['entries'].append([k, snap(x, 2)])


HIDE = (type, types.ModuleType, types.FunctionType, types.BuiltinFunctionType, types.MethodType, Turtle, Screen, io.IOBase)


def variables(scope, d):
    for k, v in list(scope.items()):
        if k in d or k.startswith('_') or isinstance(v, HIDE):
            continue
        if callable(v) and not mine(v):
            continue
        t = type(v)
        if getattr(t, '_gn_hide', False) is True:
            continue
        if t.__module__.startswith('typing') or t.__name__ in ('_Feature', '_SpecialForm'):
            continue
        if len(d) >= 24:
            break
        if mine(v):
            keep(v)
            d[k] = {'__kind__': 'dict', 'typeName': t.__name__, 'id': id(v), 'entries': [[str(a), snap(x, 1)] for a, x in describe(v)]}
        elif t.__name__ == 'DataFrame' and hasattr(v, 'iloc'):
            try:
                d[k] = table(v)
            except Exception:
                d[k] = thing(v)
        else:
            d[k] = snap(v)
            if t is float and v == v and abs(v) < 1e15 and v == int(v):
                Now.whole.append(k)
    return d


def arg_text(v):
    s = type(v).__name__ if mine(v) else repr(v)
    return s if len(s) <= 12 else s[:11] + '…'


# ---- Getting pasted code ready -------------------------------------------------
def tidy(src):
    """Copes with code copied from web pages, notebooks and lessons. Keeps every line where it was."""
    src = src.replace('\r\n', '\n').replace('\r', '\n').replace('\ufeff', '')
    if 'pgzrun' in src:  # Pygame Zero keeps its loop hidden; here it stands in the open, so the page gets its turns
        src = re.sub(r'^([ \t]*)pgzrun\.go\(\)', r'\1while pgzrun.turn(globals()): pgzrun.tick()', src, flags=re.M)
    first = compiles(src)
    if first is None:
        return src
    for step in (web, notebook, prompts, tabs, old_print):
        nxt = step(src)
        if nxt != src:
            if compiles(nxt) is None:
                return nxt
            src2 = nxt
            # keep the change only if it moved the mistake further down
            a, b = compiles(src), compiles(src2)
            if (b.lineno or 0) > (a.lineno or 0):
                src = src2
    return src


def compiles(src):
    try:
        with warnings.catch_warnings():
            warnings.simplefilter('ignore')
            compile(src, FILE, 'exec')
        return None
    except SyntaxError as e:
        return e
    except Exception as e:
        x = SyntaxError(str(e))
        x.lineno = 1
        return x


def web(s):
    for a, b in (('\u00a0', ' '), ('\u200b', ''), ('\u2003', ' '), ('\u2009', ' '), ('“', '"'), ('”', '"'), ('‘', "'"), ('’', "'"), ('−', '-'), ('–', '-')):
        s = s.replace(a, b)
    return s


def notebook(s):
    return '\n'.join('' if re.match(r'\s*(```|~~~|[!%]\w|pip3? install |python3? -m )', x) else x for x in s.split('\n'))


def prompts(s):
    lines = s.split('\n')
    if not any(x.startswith('>>>') for x in lines):
        return s
    return '\n'.join(x[4:] if x.startswith(('>>> ', '... ')) else '' for x in lines)


def tabs(s):
    lines = [x.expandtabs(4) for x in s.split('\n')]
    pads = [len(x) - len(x.lstrip()) for x in lines if x.strip()]
    if pads and min(pads):
        lines = [x[min(pads):] for x in lines]
    return '\n'.join(lines)


def old_print(s):
    s = re.sub(r'^(\s*(?:.*?:\s+)?)print\s+(?!\(|=)(.+?)(\s*#.*)?$', lambda m: '%sprint(%s)' % (m[1], m[2]) if not m[2].endswith(',') else "%sprint(%s end=' ')" % (m[1], m[2]), s, flags=re.M)
    return s.replace('raw_input(', 'input(').replace('xrange(', 'range(')


def inline(node):
    for x in node.body:
        if x.lineno == node.lineno:
            ast.increment_lineno(x, INNER)


class Ready(ast.NodeTransformer):
    """Small changes before running: "except:" must not catch our own signals."""
    def __init__(self):
        self.start = {}  # line -> first line of the same statement

    def visit_ExceptHandler(self, node):
        self.generic_visit(node)
        if node.type is None or (isinstance(node.type, ast.Name) and node.type.id == 'BaseException'):
            node.type = ast.copy_location(ast.Name('_gn_almost_all', ast.Load()), node.type or node)
        inline(node)
        return node

    def generic_visit(self, node):
        super().generic_visit(node)
        if isinstance(node, ast.stmt):
            body = getattr(node, 'body', None)
            if isinstance(body, list) and body:
                inline(node)
                last = max(node.lineno, body[0].lineno - 1) if body[0].lineno < INNER else node.lineno
            else:
                last = node.end_lineno or node.lineno
            if last < node.lineno + 200 and not isinstance(node, (ast.Try, ast.Match)):
                for n in range(node.lineno, last + 1):
                    self.start.setdefault(n, node.lineno)
        return node


# ---- Words the program uses but never makes ---------------------------------------
def unknown(tree):
    """[(line, name, how)] for names with no value anywhere. how: call, dot or value."""
    made, used, how = set(), [], {}
    more = {id(n.target) for n in ast.walk(tree) if isinstance(n, ast.AugAssign)}  # score -= 1 needs a score first
    for n in ast.walk(tree):
        if isinstance(n, ast.Call) and isinstance(n.func, ast.Name):
            how[id(n.func)] = 'call'
        elif isinstance(n, ast.Attribute) and isinstance(n.value, ast.Name):
            how[id(n.value)] = 'dot'
        if isinstance(n, ast.Name):
            if isinstance(n.ctx, ast.Load) or id(n) in more:
                used.append(n)
            else:
                made.add(n.id)
        elif isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)):
            made.add(n.name)
        elif isinstance(n, ast.arg):
            made.add(n.arg)
        elif isinstance(n, ast.alias):
            if n.name == '*':
                return []  # names can come from anywhere
            made.add((n.asname or n.name).split('.')[0])
        elif isinstance(n, ast.ExceptHandler) and n.name:
            made.add(n.name)
        elif isinstance(n, (ast.Global, ast.Nonlocal)):
            made.update(n.names)
        elif isinstance(n, (ast.MatchAs, ast.MatchStar)) and n.name:
            made.add(n.name)
        elif isinstance(n, ast.MatchMapping) and n.rest:
            made.add(n.rest)
        elif type(n).__name__ in ('TypeVar', 'ParamSpec', 'TypeVarTuple'):
            made.add(n.name)
    known = made | set(dir(builtins)) | {'__name__', '__file__', '__doc__', 'exit', 'quit', 'input', '_gn_almost_all'}
    return [(n.lineno % INNER, n.id, how.get(id(n), 'value')) for n in used if n.id not in known]


DRAWING = set(turtle_module.__dict__['__all__'])


def wrong_lines(src):
    """Every line that cannot work, found without running the program."""
    e = compiles(src)
    if e is not None:
        return [explain(e)]
    out, seen = [], set()
    for line, name, how in sorted(unknown(ast.parse(src))):
        if (how == 'call' and name in DRAWING) or name in seen:
            continue  # one missing name is one mistake, however often it is used
        seen.add(name)
        out.append({'text': "NameError: name '%s' is not defined" % name, 'line': line})
    return out


WINDOWS = {name: why for why, names in {
    'This moves the real mouse and keyboard': 'pyautogui pynput mouse keyboard', 'This drives a browser from outside': 'selenium playwright scrapy', 'This talks to a real board': 'serial RPi gpiozero smbus machine microbit board',
    'This needs a program installed on a computer': 'PyQt5 PyQt6 PySide2 PySide6 kivy wx arcade pyglet ursina OpenGL vpython manim pytesseract django pyspark', 'This needs a microphone or speakers': 'pyaudio sounddevice whisper',
    'This needs a very big model': 'mediapipe ultralytics easyocr paddleocr detectron2 face_recognition dlib stanza flair llama_cpp vllm peft bitsandbytes timm', 'This talks to another computer': 'telegram discord tweepy praw mysql psycopg2 redis paramiko socketio websockets',
}.items() for name in names.split()}
INSTEAD = {'PyQt5': 'tkinter', 'PyQt6': 'tkinter', 'PySide6': 'tkinter', 'PySide2': 'tkinter', 'kivy': 'tkinter', 'wx': 'tkinter', 'arcade': 'pygame', 'pyglet': 'pygame', 'ursina': 'pygame', 'django': 'flask', 'mysql': 'sqlite3', 'psycopg2': 'sqlite3', 'pyspark': 'pandas', 'easyocr': 'cv2', 'flair': 'spacy', 'stanza': 'spacy'}


# ---- Long programs: the first rounds of a loop in full, then bigger and bigger jumps ----
LEARNS = re.compile(r'^\s*(?:import|from)\s+(?:torch|tensorflow|keras|jax|sklearn|xgboost|lightgbm|gensim|transformers|pytorch_lightning|lightning|gymnasium|gym|stable_baselines3|optuna|cv2|scipy)\b', re.M)
WATCH = re.compile(r'loss|err|cost|acc|score|reward|mse|mae', re.I)


def loops_of(tree):
    """{header line: (last line, how many rounds if that can be known)}"""
    out = {}
    for n in ast.walk(tree):
        if isinstance(n, (ast.For, ast.While, ast.AsyncFor)):
            much = None
            if isinstance(n, ast.For):
                it = n.iter
                while isinstance(it, ast.Call) and getattr(it.func, 'id', getattr(it.func, 'attr', '')) in ('tqdm', 'trange', 'enumerate') and it.args and isinstance(it.args[0], ast.Call):
                    it = it.args[0]
                if isinstance(it, ast.Call) and getattr(it.func, 'id', '') in ('range', 'trange') and len(it.args) in (1, 2):
                    much = it.args
            out[n.lineno] = (max(n.end_lineno, n.lineno), much)
    return out


def _count(much, scope):
    def one(a):
        v = a.value if isinstance(a, ast.Constant) else scope.get(a.id) if isinstance(a, ast.Name) else one(a.left) + one(a.right) if isinstance(a, ast.BinOp) and isinstance(a.op, ast.Add) else None
        return v if type(v) is int else None
    try:
        v = [one(a) for a in much]
        return v[0] if len(v) == 1 else v[1] - v[0]
    except Exception:
        return None


ADDS = re.compile(r'running|total|sum|epoch_|history', re.I)


def marks(scope):
    """The numbers worth watching while something learns: the loss, the score."""
    out = {}
    for k in list(scope):
        if WATCH.search(k) and not k.startswith('_') and len(out) < 3:
            v = scope[k]
            try:
                if callable(v) or isinstance(v, (str, list, dict, tuple, bool)) or getattr(v, 'size', 1) != 1 and not callable(getattr(v, 'numel', None)):
                    continue
                v = float(v)
                if v == v and abs(v) < 1e9:
                    out[k] = float('%.5g' % v)
            except Exception:
                pass
    plain = {k: v for k, v in out.items() if not ADDS.search(k)}  # a sum that only grows says little
    return plain or out


def code_in(code):
    """This piece of the program and every piece inside it."""
    yield code
    for c in code.co_consts:
        if isinstance(c, types.CodeType):
            yield from code_in(c)


# ---- Running -----------------------------------------------------------------------
def run(src, answers, seed, limit=9.0, most=2500, presses=()):
    """Runs a program and notes every step. presses: what the person did in its window so far."""
    events, nodes, active = [], [], []
    ticks = [0]
    src = tidy(src)
    key = (src, tuple(answers), seed)
    going = bool(presses) and Live.key == key and Live.done == len(presses) - 1
    buf = Live.buf if going else Paper()
    main = Live.main if going else types.ModuleType('__main__')
    g = main.__dict__
    if not going:
        g.update({'__file__': 'main.py', '__builtins__': builtins, 'input': gn_input, '_gn_almost_all': ALMOST_ALL, 'exit': sys.exit, 'quit': sys.exit})
        Draw.reset()
        Ui.reset()
        if re.search(r'^\s*import pgzrun', src, re.M):
            import pgzrun
            g.update(pgzrun.names())
        turtle_module.__dict__['_one'] = None
        Now.slept = 0.0
        Luck.dice = random.Random(seed)
        random.seed(seed)
        if 'numpy' in sys.modules:
            with contextlib.suppress(Exception):
                sys.modules['numpy'].random.seed(seed % (2 ** 32))
        if 'logging' in sys.modules:
            root = sys.modules['logging'].getLogger()
            root.handlers.clear()
        if 'yellowbrick' in src:
            __import__('logging').getLogger('matplotlib.font_manager').setLevel(50)
            sys.modules.get('matplotlib') and sys.modules['matplotlib'].rcdefaults()
        if re.search(r'matplotlib|seaborn|plotly|bokeh|altair|missingno|squarify|\.plot|\.hist', src):
            with contextlib.suppress(Exception):
                chart_look()
    Live.key = None
    Heap.now, Heap.all, Heap.last = {}, [], None
    Ui.all, Ui.last, Ui.at, Ui.dirty = [], None, -1, True
    Now.answers, Now.asked, Now.full = list(answers), None, False
    Now.started = started = _real['monotonic']()
    clock = _real['monotonic']

    starts, loops = {}, {}
    seen = {}  # frame -> last line noted there

    def names(frame):
        out = []
        while frame is not None:
            c = frame.f_code
            if c.co_filename == FILE and not c.co_name.startswith('<'):
                out.append(c.co_name)
            frame = frame.f_back
        return out[::-1]

    def record(kind, frame, value=None):
        if len(events) >= most:
            Now.full = True
            return
        Heap.now, Now.whole = {}, []
        up = []
        f = frame
        while f is not None and len(up) < 30:
            if f.f_code.co_filename == FILE:
                up.append(f)
            f = f.f_back
        for f in reversed(up):  # objects held by the functions that are still waiting
            for v in list(f.f_locals.values()):
                if mine(v):
                    keep(v)
                elif isinstance(v, (list, tuple)) and v and mine(v[0]):
                    for x in v[:20]:
                        if mine(x):
                            keep(x)
        d = {} if frame.f_code.co_name == '<module>' else variables(frame.f_locals, {})
        d = variables(g, d)
        line = frame.f_lineno or 1
        events.append({
            'k': kind, 'line': line % INNER, 'inner': line >= INNER, 'fid': id(frame), 'vars': d,
            'out': buf.tell(), 'stack': names(frame), 'node': active[-1] if active else -1, 'val': value if kind == 'exc' else snap(value),
            'heap': Heap.save(), 'ui': Ui.save(), 'slept': round(Now.slept, 3), 'whole': Now.whole,
            'pen': Draw.state and [len(Draw.lines), len(Draw.fills)] + Draw.state + [len(Draw.words), Draw.paper],
        })

    def tick():
        ticks[0] += 1
        if ticks[0] & 511 == 0:
            if clock() - started > limit or buf.tell() > 300000:
                raise Stop()

    # Which steps to show. "turns" counts the rounds of every loop that is going on.
    full, rounds = (90, 1) if LEARNS.search(src) else (600, 2)  # longer programs show this many rounds of a loop in full
    cut = [False]  # some steps were left out
    turns, was_at, hidden, said = {}, {}, [], [0, 0]  # hidden: function calls inside rounds that are jumped over

    def weigh(frame, line):
        """(rounds beyond the first, the loop to report, its round) for this line."""
        fid, before = id(frame), was_at.get(id(frame), 0)
        was_at[fid] = line
        mine = turns.get(fid)
        if mine is None:
            mine = turns[fid] = {}
        for h in [h for h in mine if not h <= line <= loops[h][0]]:  # a loop is over; if rounds were jumped over, its last one is shown
            n, shown, past = mine.pop(h)
            n -= before == h
            if n > rounds and n > shown and not shy and sum(t[0] - 1 for t in mine.values()) < rounds:
                jump(frame, h, n, past=past)
        if line in loops:
            if line in mine and line <= before <= loops[line][0]:
                mine[line][0] += 1
            else:
                mine[line] = [1, 0, []]
            if 1 < mine[line][0] <= rounds + 1 and len(mine[line][2]) < rounds:  # the rounds shown in full belong in the curve too
                mine[line][2].append([mine[line][0] - 1, marks({**g, **frame.f_locals})])
        return sum(t[0] - 1 for t in mine.values())

    def jump(frame, header, n, scores=None, total=None, past=()):
        d = {**g, **frame.f_locals}
        if loops.get(header, (0, None))[1] and total is None:
            total = _count(loops[header][1], d)
        record('jump', frame)
        if events and events[-1]['k'] == 'jump':
            events[-1].update(line=header, round=n, total=total, marks=marks(d) if scores is None else scores, past=[p for p in past if p], keep=True)

    def skipped(frame, line):
        """True when this line belongs to a round that is jumped over."""
        if hidden:
            return True
        extra = weigh(frame, line)
        told = buf.tell()
        printed, said[0] = told != said[0], told
        if extra < rounds:
            return False
        if shy:
            return True
        mine = turns[id(frame)]
        if line in mine:
            n, t = mine[line][0] - 1, mine[line]
            if n > rounds and n > t[1] and (n <= 12 or n >= t[1] * 1.22 or printed and said[1] < 60) and all(mine[h][0] == 1 for h in mine if h < line):
                said[1] += printed
                t[1] = n
                jump(frame, line, n, past=t[2])
                t[2] = [0, 0]
        elif printed and said[1] < 60:
            h = next(h for h in mine if mine[h][0] > 1)
            said[1] += 1
            mine[h][1] = mine[h][0]
            jump(frame, h, mine[h][0], past=mine[h][2])
            mine[h][2] = [0, 0]
        return True

    def on_call(frame):
        keep_it = not (Now.full or hidden or shy or any(sum(t[0] - 1 for t in turns.get(id(f), {}).values()) >= rounds for f in callers(frame)))
        if not keep_it and (Now.full or hidden or len(events) >= full):
            cut[0] = True
            hidden.append(id(frame))
            return
        name = frame.f_code.co_name
        if len(nodes) < 400:
            code = frame.f_code
            args = code.co_varnames[:code.co_argcount]
            label = name + '(' + ', '.join(arg_text(frame.f_locals.get(a)) for a in args if a not in ('self', 'cls')) + ')'
            nodes.append({'id': len(nodes), 'parent': active[-1] if active else -1, 'label': label,
                          'depth': len(active), 'born': len(events), 'dead': -1, 'keep': keep_it})
            active.append(len(nodes) - 1)
        else:
            active.append(-1)
        if not keep_it:
            shy.append(id(frame))
        note('call', frame, None, keep_it)

    def callers(frame):
        f = frame.f_back
        while f is not None:
            if f.f_code.co_filename == FILE:
                yield f
            f = f.f_back

    shy = []  # calls that are shown only when the whole program turns out to be short

    def note(kind, frame, value=None, keep_it=True):
        n = len(events)
        record(kind, frame, value)
        if len(events) > n:
            events[-1]['keep'] = keep_it

    def on_line(frame, line):
        tick()
        if Now.full or hidden:
            return
        fid = id(frame)
        was = seen.get(fid)
        seen[fid] = line
        # A statement written over several lines is one step.
        if was is not None and was != line and starts.get(was, was) == starts.get(line, line):
            return
        at = line % INNER
        skip = skipped(frame, starts.get(at, at)) or bool(shy)
        if skip and len(events) >= full:
            cut[0] = True
            return
        note('line', frame, None, not skip)
        if events and events[-1]['fid'] == fid and events[-1]['k'] == 'line' and line < INNER:
            events[-1]['line'] = starts.get(line, line)

    def on_return(frame, value):
        fid = id(frame)
        seen.pop(fid, None)
        if hidden:
            if hidden[-1] == fid:
                hidden.pop()
            return
        if not shy and turns.get(fid):
            weigh(frame, 10 ** 6)
        turns.pop(fid, None)
        was_at.pop(fid, None)
        note('return', frame, value, not shy)
        if shy and shy[-1] == fid:
            shy.pop()
        if frame.f_code.co_name != '<module>' and active:
            node = active.pop()
            if node >= 0:
                nodes[node]['dead'] = len(events)

    def on_raise(frame, e):
        tb = e.__traceback__
        if tb is not None and tb.tb_next is None and not isinstance(e, (Ask, Stop, StopIteration, StopAsyncIteration, GeneratorExit)):
            note('exc', frame, (type(e).__name__ + ': ' + str(e)).strip(': ')[:200], not hidden and not shy)

    # Python tells us only about the program's own lines, so its libraries run at full speed.
    watch, me, E = sys.monitoring, 3, sys.monitoring.events
    here = lambda: sys._getframe(2)
    steps = {}  # code -> {place: line}

    def go_line(code, line):
        (on_line if showing[0] else tick_only)(here(), line)

    def tick_only(frame, line):
        tick()

    def go_jump(code, place, to):  # "while True: pass" stays on one line
        if to <= place:
            where = steps.get(code)
            if where is None:
                where = steps[code] = [(a, b, n) for a, b, n in code.co_lines() if n]
            a = next((n for x, y, n in where if x <= place < y), 0)
            if a == next((n for x, y, n in where if x <= to < y), -1):
                if a % INNER in loops:
                    go_line_at(here(), a)
                else:
                    tick()

    def go_line_at(frame, line):
        (on_line if showing[0] else tick_only)(frame, line)

    def go_start(code, place):
        if showing[0] and code.co_name != '<module>':
            tick()
            on_call(here())

    def go_return(code, place, value):
        if showing[0]:
            on_return(here(), value)

    def go_unwind(code, place, e):
        if showing[0] and code in pieces:
            on_return(here(), None)

    def go_raise(code, place, e):
        if showing[0] and code in pieces:
            on_raise(here(), e)

    showing, pieces = [True], set()

    def listen(code):
        with contextlib.suppress(ValueError):
            watch.use_tool_id(me, 'codenext')
        for ev, f in ((E.LINE, go_line), (E.JUMP, go_jump), (E.PY_START, go_start), (E.PY_RESUME, go_start), (E.PY_RETURN, go_return), (E.PY_YIELD, go_return), (E.PY_UNWIND, go_unwind), (E.RAISE, go_raise)):
            watch.register_callback(me, ev, f)
        for c in code_in(code):
            if c.co_name == '<module>' or not c.co_name.startswith('<') and c.co_flags & 1:
                pieces.add(c)
                watch.set_local_events(me, c, E.LINE | E.JUMP | E.PY_START | E.PY_RESUME | E.PY_RETURN | E.PY_YIELD)
        watch.set_events(me, E.RAISE | E.PY_UNWIND)

    def deaf():
        with contextlib.suppress(ValueError):
            watch.set_events(me, 0)
            for c in pieces:
                watch.set_local_events(me, c, 0)
            watch.free_tool_id(me)

    def epoch(n, total, scores):
        """A library tells how its training is going."""
        f = sys._getframe(1)
        while f is not None and f.f_code.co_filename != FILE:
            f = f.f_back
        if f is not None and showing[0] and not Now.full and not hidden and not shy and (n <= 20 or n == total or n % max(1, total // 30) == 0):
            line = f.f_lineno % INNER
            jump(f, starts.get(line, line), n, {k: float('%.5g' % v) for k, v in scores.items()}, total)
            if events:
                events[-1]['lib'] = True
    Now.epoch = epoch

    error, still, loop, policy = None, False, None, None
    before = {n: sys.modules.get(n) for n in ('__main__',)}
    old = (sys.stdin, sys.argv, os.getcwd(), sys.getrecursionlimit())
    folder = DESK
    if not going:
        desk()
    plain_open = builtins.open
    builtins.open = near(plain_open)
    try:
        if going:
            starts, code, loops = Live.starts, Live.code, Live.loops
        else:
            warnings.simplefilter('ignore')
            tree = ast.parse(src, FILE)
            loops = loops_of(tree)
            words = {name for _, name, how in unknown(tree) if how == 'call' and name in DRAWING}
            if words:  # forward(50) works without an import, and the turtle looks up like in the easy mode
                turtle_module.setheading(90)
                g.update({name: getattr(turtle_module, name) for name in words})
            ready = Ready()
            tree = ast.fix_missing_locations(ready.visit(tree))
            starts = ready.start
            code = compile(tree, FILE, 'exec')
        sys.modules['__main__'] = main
        sys.stdin, sys.argv = Keyboard(), ['main.py']
        os.chdir(folder)
        if 'asyncio' in src:
            import asyncio
            loop, policy = asyncio._get_running_loop(), asyncio.get_event_loop_policy()
            asyncio._set_running_loop(None)
            asyncio.set_event_loop_policy(own_loop())
        if re.search(r'threading|concurrent|multiprocessing|category_encoders', src):
            one_worker()
        elif re.search(r'gensim|sklearn|n_jobs|joblib|lightgbm|flask|fastapi|tqdm', src):
            one_worker(False)
        if re.search('nltk|textblob', src):
            words_here()
        if 'gensim' in src:
            one_learner()
        if re.search(r'\bflask\b', src):
            with contextlib.suppress(Exception):
                import gn_web
                gn_web.flask_ready()
        if 'bottle' in src:
            with contextlib.suppress(Exception):
                import gn_web
                gn_web.bottle_ready()
        if 'getpass' in src:
            import getpass
            getpass.getpass = lambda prompt='Password: ', stream=None: gn_input(prompt)
        os.system = lambda cmd: (sys.stdout.write('\x1b[2J') if re.match(r'\s*(cls|clear)', str(cmd)) else None) and 0
        with contextlib.redirect_stdout(buf), contextlib.redirect_stderr(buf), warnings.catch_warnings():
            warnings.simplefilter('ignore')
            Now.started = started = clock()
            jobs = list(presses[Live.done:] if going else [None, *presses])
            for n, job in enumerate(jobs):
                last = n == len(jobs) - 1
                showing[0] = last
                listen(code)
                try:
                    if job is None or Ui.again:
                        if job is not None:
                            Ui.on(job)
                            for k in [k for k in g if not k.startswith('_') and k not in ('input', 'exit', 'quit')]:
                                del g[k]
                            buf.seek(0)
                            buf.truncate()
                        for _ in range(30):
                            try:
                                exec(code, g)
                                break
                            except SystemExit as e:
                                if type(e).__name__ != '_Again':  # st.rerun() starts the page again
                                    raise
                                Ui.fresh()
                    elif Ui.on:
                        Ui.on(job)
                except SystemExit:
                    if last:
                        raise
                finally:
                    deaf()
    except Stop as e:
        still = True
        if not buf.tell() and not Now.slept and Draw.state is None:
            error = {'text': 'This loop never stops. Check that it has a way to end.', 'line': explain(e)['line']}
    except Ask:
        pass
    except SystemExit as e:
        if isinstance(e.code, str):
            buf.write(e.code + '\n')
    except BaseException as e:
        error = explain(e)
        if isinstance(e, ModuleNotFoundError) and (e.name or '').split('.')[0] in WINDOWS:
            top = e.name.split('.')[0]
            error['text'] = WINDOWS[top] + ', so it cannot run in a web page.' + (' Try %s here.' % INSTEAD[top] if top in INSTEAD else '')
    finally:
        deaf()
        Now.epoch = None
        for n, m in before.items():
            sys.modules[n] = m
        sys.stdin, sys.argv = old[0], old[1]
        os.chdir(old[2])
        builtins.open = plain_open
        sys.setrecursionlimit(old[3])
        if policy is not None:
            asyncio.set_event_loop_policy(policy)
            asyncio._set_running_loop(loop)

    if Now.asked is not None:
        error = None
    if Ui.draw and not error and Now.asked is None:
        Live.key, Live.done, Live.main, Live.buf, Live.starts, Live.code, Live.loops = key, len(presses), main, buf, starts, code, loops
    Ui.dirty = True
    final = Ui.save()
    pictures = figures() if Now.asked is None else []
    jumped = len(events) > full or cut[0]
    if not jumped:  # short enough to show everything
        chosen = [e for e in events if e['k'] != 'jump' or e.get('lib')]
    else:
        chosen = [e for e in events if e['keep']]
    where, n = [], 0
    kept = {id(e) for e in chosen}
    for e in events:
        where.append(n)
        n += id(e) in kept
    where.append(n)
    new = {-1: -1}
    for d in nodes:
        if d.pop('keep') or not jumped:
            new[d['id']] = len(new) - 1
    nodes = [{**d, 'id': new[d['id']], 'parent': new.get(d['parent'], -1), 'born': where[d['born']], 'dead': where[d['dead']] if d['dead'] >= 0 else -1} for d in nodes if d['id'] in new]
    for e in chosen:
        e['node'] = new.get(e['node'], -1)
        e.pop('keep', None)
    events = chosen
    return json.dumps({'events': events, 'tree': nodes, 'output': buf.getvalue(), 'files': made(), 'error': error, 'ask': Now.asked,
                       'truncated': Now.full, 'still': still, 'lines': Draw.lines, 'fills': Draw.fills, 'words': Draw.words,
                       'heaps': Heap.all, 'uis': Ui.all, 'ui': final, 'waits': bool(Ui.on) and not error, 'play': not error and Now.asked is None and ('pygame' in sys.modules and Ui.draw is not None and Ui.on is None or bool(getattr(getattr(sys.modules.get('tkinter'), '_All', None), 'timers', None))), 'images': pictures, 'source': src, 'wrong': wrong_lines(src)})


# ---- Really playing: a game or a window that goes on by itself --------------------
PAUSE = re.compile(r'(display\.(flip|update)|\.tick(_busy_loop)?|time\.(wait|delay|sleep)|^sleep|event\.wait|mainloop)$')


class Waits(ast.NodeTransformer):
    """Lets a program breathe: every command that waits hands the page a turn."""
    def __init__(self, tree):
        self.slow, self.inside = set(), []
        known = {}
        for f in ast.walk(tree):
            if isinstance(f, ast.FunctionDef):
                known.setdefault(f.name, []).append(f)
        while True:
            n = len(self.slow)
            for name, fs in known.items():
                if name not in self.slow and not name.startswith('__') and any(self.waits(c) for f in fs for c in ast.walk(f) if isinstance(c, ast.Call)):
                    self.slow.add(name)
            if len(self.slow) == n:
                break

    def waits(self, c):
        name = ast.unparse(c.func)
        return bool(PAUSE.search(name)) or name.split('.')[-1] in self.slow

    def visit_FunctionDef(self, f):
        slow = f.name in self.slow
        self.inside.append(slow)
        self.generic_visit(f)
        self.inside.pop()
        return ast.copy_location(ast.AsyncFunctionDef(**{k: getattr(f, k, None) for k in f._fields}), f) if slow else f

    def visit_Lambda(self, f):
        return f

    visit_ListComp = visit_GeneratorExp = visit_Lambda

    def visit_Call(self, c):
        self.generic_visit(c)
        if (not self.inside or self.inside[-1]) and self.waits(c):
            own = ast.unparse(c.func).split('.')[-1] in self.slow
            return ast.copy_location(ast.Await(c if own else ast.Call(ast.Name('_gn_beat', ast.Load()), [c, ast.Constant(ast.unparse(c.func).split('.')[-1])], [])), c)
        return c


class Play:
    on = False
    hear = None


async def live(src, answers, seed, send):
    import asyncio
    clock = _real['perf_counter']
    src = tidy(src)
    Live.key = None
    buf, main = io.StringIO(), types.ModuleType('__main__')
    g = main.__dict__
    last, sent, flips = [clock()], [0], [0]

    def show():
        if Ui.draw and Ui.dirty:
            Ui.dirty = False
            send(json.dumps({'ui': Ui.draw()}, default=str))
        if buf.tell() != sent[0]:
            sent[0] = buf.tell()
            send(json.dumps({'output': buf.getvalue()[-4000:]}))

    async def beat(value, kind):
        if not Play.on:
            raise SystemExit
        show()
        if kind == 'mainloop':
            tk = sys.modules.get('tkinter')
            while Play.on and tk and any(w._alive for w in tk._All.windows):
                now = (clock() - start) * 1000
                for t in sorted([t for t in tk._All.timers if t[0] <= now], key=lambda t: t[:2]):
                    if t in tk._All.timers:
                        tk._All.timers.remove(t)
                        t[2](*t[3])
                show()
                await asyncio.sleep(1 / 60)
            return value
        if kind in ('flip', 'update'):
            flips[0] += 1
            if flips[0] < 2:
                return value
        pg = sys.modules.get('pygame')
        want = max(Now.slept - slept[0], getattr(pg._G, 'wait', 0) if pg and kind.startswith('tick') else 0, 1 / 60 if flips[0] > 1 else 0)
        flips[0], slept[0] = 0, Now.slept
        await asyncio.sleep(max(0.001, want - (clock() - last[0])))
        last[0] = clock()
        return value

    Draw.reset()
    Ui.reset()
    random.seed(seed)
    Now.answers, Now.asked, Now.full, Now.slept, Now.live = list(answers), None, False, 0.0, True
    slept = [0.0]
    start = clock()
    if re.search(r'^\s*import pgzrun', src, re.M):
        import pgzrun
        g.update(pgzrun.names())
    g.update({'__file__': 'main.py', '__builtins__': builtins, 'input': gn_input, '_gn_beat': beat, '_gn_almost_all': ALMOST_ALL, 'exit': sys.exit, 'quit': sys.exit})
    Play.on, old, error = True, sys.modules.get('__main__'), None
    try:
        tree = ast.parse(src, FILE)
        code = compile(ast.fix_missing_locations(Waits(tree).visit(tree)), FILE, 'exec', flags=ast.PyCF_ALLOW_TOP_LEVEL_AWAIT)
        sys.modules['__main__'] = main
        with contextlib.redirect_stdout(buf), contextlib.redirect_stderr(buf):
            job = eval(code, g)
            if job is not None:
                await job
    except (SystemExit, Ask):
        pass
    except BaseException as e:
        error = explain(e)
    finally:
        Play.on = Now.live = False
        sys.modules['__main__'] = old
        Ui.dirty = True
        show()
    return json.dumps({'error': error})


def press(p):
    f = getattr(sys.modules.get('pygame'), '_gn_event', None) or Ui.on
    if Play.on and f:
        f(json.loads(p))


# ---- Files: the program lies in /content, with a copy of everything the learner brought ----
DESK, DRIVE = '/content', '/drive'
Given = {}  # name -> (size, time) of those copies


def desk():
    """A tidy folder for the next program."""
    Given.clear()
    os.makedirs(DESK, exist_ok=True)
    for name in os.listdir(DESK):
        path = os.path.join(DESK, name)
        with contextlib.suppress(OSError):
            shutil.rmtree(path) if os.path.isdir(path) and not os.path.islink(path) else os.unlink(path)
    for root, _, names in os.walk(DRIVE):
        for name in names:
            at = os.path.join(root, name)
            rel = os.path.relpath(at, DRIVE)
            to = os.path.join(DESK, rel)
            os.makedirs(os.path.dirname(to), exist_ok=True)
            if os.path.getsize(at) > 3e7:
                os.symlink(at, to)  # a big one is only pointed at
            else:
                shutil.copy2(at, to)
            st = os.stat(to)
            Given[rel] = (st.st_size, st.st_mtime)
    if DESK not in sys.path:
        sys.path.append(DESK)
    for name, m in list(sys.modules.items()):  # the learner's own modules are read again
        if str(getattr(m, '__file__', None) or '').startswith(DESK + '/'):
            del sys.modules[name]
    __import__('importlib').invalidate_caches()


def made():
    """What the program wrote."""
    out = []
    for root, dirs, names in os.walk(DESK):
        dirs[:] = [d for d in dirs if not d.startswith(('.', '__'))]
        for name in names:
            at = os.path.join(root, name)
            rel = os.path.relpath(at, DESK)
            with contextlib.suppress(OSError):
                st = os.stat(at)
                if not name.startswith('.') and Given.get(rel) != (st.st_size, st.st_mtime) and len(out) < 200:
                    out.append({'name': rel, 'size': st.st_size})
    return sorted(out, key=lambda f: f['name'])


def near(plain):
    """open() that also finds C:/Users/me/data.csv when data.csv was brought."""
    def open(file, mode='r', *a, **k):
        if Given and isinstance(file, (str, os.PathLike)) and not set(str(mode)) & set('wax') and not os.path.exists(file):
            name = re.split(r'[\\\\/]', os.fspath(file))[-1]
            hit = next((g for g in Given if g.split('/')[-1] == name), None)
            if name and hit:
                file = os.path.join(DESK, hit)
        return plain(file, mode, *a, **k)
    return open


def warm(src):
    """Opens the libraries a program is going to use."""
    import importlib
    try:
        names = {a.name for n in ast.walk(ast.parse(tidy(src))) if isinstance(n, ast.Import) for a in n.names} | {n.module for n in ast.walk(ast.parse(tidy(src))) if isinstance(n, ast.ImportFrom) and n.module and not n.level}
    except SyntaxError:
        return
    for name in names:
        if name.split('.')[0] in ('torch', 'tensorflow', 'keras', 'sklearn', 'numpy', 'pandas', 'matplotlib', 'scipy', 'torchvision', 'cv2', 'nltk', 'seaborn', 'transformers', 'xgboost', 'lightgbm'):
            with contextlib.suppress(Exception):
                importlib.import_module(name)


def attempt(src):
    """Does this program work? Quick, without the steps. Questions get the answer 5."""
    Live.key = None
    return json.dumps(json.loads(run(src, ['5'] * 40, 1, 1.6, 1))['error'])


def chart_look():
    """Light lines and letters, because the page behind the chart is dark."""
    import matplotlib
    import matplotlib.pyplot as plt
    plt.close('all')
    matplotlib.rcdefaults()
    __import__('logging').getLogger('matplotlib.font_manager').setLevel(50)
    ink, thin = '#EDEBFF', '#6F6A99'
    matplotlib.rcParams.update({
        'figure.facecolor': 'none', 'axes.facecolor': 'none', 'savefig.facecolor': 'auto', 'text.color': ink, 'axes.labelcolor': ink, 'axes.titlecolor': ink,
        'xtick.color': ink, 'ytick.color': ink, 'axes.edgecolor': thin, 'grid.color': '#4A4670', 'legend.facecolor': '#1C1830', 'legend.edgecolor': thin, 'patch.edgecolor': '#12101F',
        'axes.spines.top': False, 'axes.spines.right': False, 'font.size': 12, 'axes.titlesize': 16, 'axes.titleweight': 'bold', 'lines.linewidth': 2.6, 'lines.color': '#38BDF8',
        'axes.prop_cycle': matplotlib.cycler(color=['#38BDF8', '#FF6AC6', '#FBBF24', '#8B72FF', '#34D399', '#FB923C', '#F87171', '#A3E635']), 'boxplot.boxprops.color': ink, 'boxplot.whiskerprops.color': ink, 'boxplot.capprops.color': ink, 'boxplot.flierprops.markeredgecolor': ink})


def explain(e):
    if isinstance(e, SyntaxError) and (e.filename == FILE or e.filename is None):
        out = {'text': '%s: %s' % (type(e).__name__, e.msg), 'line': (e.lineno or 1) % INNER}
        if str(e.filename or '').startswith(DESK + '/'):  # the mistake is in another file of the project
            out['at'] = [e.filename[len(DESK) + 1:], e.lineno or 1]
        return out
    line = None
    for f in traceback.extract_tb(e.__traceback__):
        if f.filename == FILE:
            line = f.lineno % INNER
    text = str(e)
    if isinstance(e, KeyError):
        text = 'there is no %s' % text
    if isinstance(e, RecursionError):
        text = 'a function keeps calling itself and never stops'
    far = [f for f in traceback.extract_tb(e.__traceback__) if f.filename == FILE or f.filename.startswith(DESK + '/')]
    at = {'at': [far[-1].filename[len(DESK) + 1:], far[-1].lineno]} if far and far[-1].filename != FILE else {}
    return {'text': ('%s: %s' % (type(e).__name__, text)).strip(': '), 'line': line, **at}


def figures():
    out = []
    if 'matplotlib.pyplot' not in sys.modules:
        return out
    import base64
    plt = sys.modules['matplotlib.pyplot']
    try:
        for n in plt.get_fignums()[:12]:
            fig = plt.figure(n)
            b = io.BytesIO()
            fig.savefig(b, format='png', bbox_inches='tight', dpi=130)
            out.append(base64.b64encode(b.getvalue()).decode())
        plt.close('all')
    except Exception:
        pass
    return out


def check(src):
    """Is this correct Python? Says nothing about what it does."""
    src = tidy(src)
    wrong = wrong_lines(src)
    return json.dumps(wrong[0] if wrong else None)


def missing(names):
    """Which of these libraries Python cannot find."""
    import importlib.util
    out = []
    for n in names:
        try:
            if importlib.util.find_spec(n) is None:
                out.append(n)
        except Exception:
            out.append(n)
    return json.dumps(out)


def needs(src):
    """Names of the libraries a program asks for."""
    try:
        tree = ast.parse(tidy(src))
    except Exception:
        return json.dumps([])
    names = set()
    for n in ast.walk(tree):
        if isinstance(n, ast.Import):
            names.update(a.name.split('.')[0] for a in n.names)
        elif isinstance(n, ast.ImportFrom) and n.module and not n.level:
            names.add(n.module.split('.')[0])
    return json.dumps(sorted(names - set(sys.stdlib_module_names) - {'turtle', 'gn_engine'} | (names & {'sqlite3', 'tkinter', 'ssl', 'lzma', 'curses'})))
