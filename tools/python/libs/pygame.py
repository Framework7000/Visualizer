# needs: pygame_keys
"""pygame for CodeNext: the same commands, drawn in the page."""
import math as _m
import random as _random
import sys as _sys
import types as _types
from gn_engine import Ui, Now, Stop, gn_sleep
from pygame_keys import NAMES as _NAMES

ver = version = '2.6.0'
error = type('error', (RuntimeError,), {})
QUIT, KEYDOWN, KEYUP, MOUSEMOTION, MOUSEBUTTONDOWN, MOUSEBUTTONUP, MOUSEWHEEL, ACTIVEEVENT, VIDEORESIZE, USEREVENT, NOEVENT, TEXTINPUT, FINGERDOWN, FINGERUP, FINGERMOTION = 256, 768, 769, 1024, 1025, 1026, 1027, 32768, 32769, 32866, 0, 771, 1792, 1793, 1794
NUMEVENTS = 65535
FULLSCREEN, RESIZABLE, NOFRAME, DOUBLEBUF, HWSURFACE, SCALED, SRCALPHA, OPENGL, SHOWN, HIDDEN = -2147483648, 16, 32, 1073741824, 1, 512, 65536, 2, 64, 128
BLEND_ADD = BLEND_RGB_ADD = 1
BLEND_MULT = BLEND_RGB_MULT = BLEND_RGBA_MULT = 3
K = {}
for _name, _code in _NAMES.values():
    globals()['K_' + _name] = _code
K_RCTRL, K_RSHIFT, K_RALT, K_KP_ENTER, K_KP0 = 1073742052, 1073742053, 1073742054, 1073741912, 1073741922
KMOD_SHIFT, KMOD_CTRL, KMOD_ALT, KMOD_NONE = 3, 192, 768, 0
THECOLORS = {'black': (0, 0, 0), 'white': (255, 255, 255), 'red': (255, 0, 0), 'green': (0, 255, 0), 'blue': (0, 0, 255), 'yellow': (255, 255, 0), 'orange': (255, 165, 0), 'purple': (160, 32, 240), 'pink': (255, 192, 203), 'cyan': (0, 255, 255), 'magenta': (255, 0, 255), 'gray': (190, 190, 190), 'grey': (190, 190, 190), 'brown': (165, 42, 42), 'skyblue': (135, 206, 235), 'lightblue': (173, 216, 230), 'darkgreen': (0, 100, 0), 'navy': (0, 0, 128), 'gold': (255, 215, 0), 'lime': (0, 255, 0), 'darkred': (139, 0, 0), 'darkblue': (0, 0, 139), 'lightgreen': (144, 238, 144), 'violet': (238, 130, 238), 'turquoise': (64, 224, 208), 'tomato': (255, 99, 71), 'coral': (255, 127, 80), 'salmon': (250, 128, 114), 'beige': (245, 245, 220), 'maroon': (176, 48, 96), 'silver': (192, 192, 192), 'darkgray': (169, 169, 169), 'lightgray': (211, 211, 211), 'crimson': (220, 20, 60), 'indigo': (75, 0, 130), 'khaki': (240, 230, 140), 'dodgerblue': (30, 144, 255), 'forestgreen': (34, 139, 34), 'hotpink': (255, 105, 180), 'aquamarine': (127, 255, 212)}


class _G:
    screen, title, flips, keys, mouse, buttons, queue, timers, cleared, said, wait = None, 'pygame window', 0, set(), (0, 0), [0, 0, 0], [], {}, 0, set(), 0
    live = getattr(Now, 'live', False)
    born = __import__('time').perf_counter()


def _c(c):
    """Any color -> what the page understands."""
    if isinstance(c, str):
        if c.startswith('#'):
            return c
        s = c.lower().replace(' ', '')
        while s and s not in THECOLORS and s[-1].isdigit():
            s = s[:-1]
        if s not in THECOLORS:
            raise ValueError('invalid color name')
        c = THECOLORS[s]
    elif isinstance(c, int):
        c = ((c >> 16) & 255, (c >> 8) & 255, c & 255)
    c = list(c)
    if len(c) not in (3, 4) or any(not 0 <= v <= 255 for v in c):
        raise ValueError('invalid color argument')
    return 'rgb(%d %d %d)' % tuple(c[:3]) if len(c) == 3 or c[3] == 255 else 'rgb(%d %d %d / %.2f)' % (c[0], c[1], c[2], c[3] / 255)


class Color:
    def __init__(self, r, g=None, b=None, a=255):
        if g is None:
            s = _c(r)
            if s.startswith('#'):
                self.r, self.g, self.b, self.a = int(s[1:3], 16), int(s[3:5], 16), int(s[5:7], 16), 255
            else:
                v = [float(x) for x in s[4:-1].replace('/', ' ').split()]
                self.r, self.g, self.b, self.a = int(v[0]), int(v[1]), int(v[2]), int(v[3] * 255) if len(v) > 3 else 255
        else:
            self.r, self.g, self.b, self.a = r, g, b, a

    def __iter__(self):
        return iter((self.r, self.g, self.b, self.a))

    def __len__(self):
        return 4

    def __getitem__(self, i):
        return (self.r, self.g, self.b, self.a)[i]

    def __eq__(self, o):
        return tuple(self)[:len(tuple(o))] == tuple(o)

    def lerp(self, o, t):
        return Color(*[int(a + (b - a) * t) for a, b in zip(self, o if isinstance(o, Color) else Color(o))])

    def __repr__(self):
        return '(%d, %d, %d, %d)' % tuple(self)

    @property
    def hsva(self):
        import colorsys
        h, s, v = colorsys.rgb_to_hsv(self.r / 255, self.g / 255, self.b / 255)
        return h * 360, s * 100, v * 100, self.a / 2.55

    @hsva.setter
    def hsva(self, x):
        import colorsys
        self.r, self.g, self.b = (int(v * 255) for v in colorsys.hsv_to_rgb(x[0] / 360, x[1] / 100, x[2] / 100))


class Rect:
    _f = int

    def __init__(self, *a):
        if len(a) == 1:
            a = a[0]
            a = getattr(a, 'rect', a)
        if isinstance(a, Rect):
            a = (a.x, a.y, a.w, a.h)
        if len(a) == 2:
            a = (*a[0], *a[1])
        self.x, self.y, self.w, self.h = (self._f(v) for v in a)

    def __setattr__(self, k, v):
        f = self._f
        if k in ('x', 'y', 'w', 'h'):
            object.__setattr__(self, k, f(v))
        elif k in _SPOTS:
            fx, fy = _SPOTS[k]
            a, b = v
            object.__setattr__(self, 'x', f(a - self.w * fx))
            object.__setattr__(self, 'y', f(b - self.h * fy))
        elif k in ('left', 'centerx', 'right'):
            object.__setattr__(self, 'x', f(v - self.w * {'left': 0, 'centerx': 0.5, 'right': 1}[k]))
        elif k in ('top', 'centery', 'bottom'):
            object.__setattr__(self, 'y', f(v - self.h * {'top': 0, 'centery': 0.5, 'bottom': 1}[k]))
        elif k == 'size':
            object.__setattr__(self, 'w', f(v[0]))
            object.__setattr__(self, 'h', f(v[1]))
        elif k in ('width', 'height'):
            object.__setattr__(self, k[0], f(v))
        else:
            raise AttributeError(k)

    def __getattr__(self, k):
        f = self._f
        if k in _SPOTS:
            return (f(self.x + self.w * _SPOTS[k][0]), f(self.y + self.h * _SPOTS[k][1]))
        if k in ('left', 'centerx', 'right'):
            return f(self.x + self.w * {'left': 0, 'centerx': 0.5, 'right': 1}[k])
        if k in ('top', 'centery', 'bottom'):
            return f(self.y + self.h * {'top': 0, 'centery': 0.5, 'bottom': 1}[k])
        if k == 'size':
            return (self.w, self.h)
        if k in ('width', 'height'):
            return getattr(self, k[0])
        raise AttributeError("'Rect' object has no attribute '%s'" % k)

    def __iter__(self):
        return iter((self.x, self.y, self.w, self.h))

    def __getitem__(self, i):
        return (self.x, self.y, self.w, self.h)[i]

    def __len__(self):
        return 4

    def __eq__(self, o):
        return tuple(self) == tuple(o)

    def __bool__(self):
        return self.w != 0 and self.h != 0

    def __repr__(self):
        return '<rect(%s, %s, %s, %s)>' % tuple(self)

    def copy(self):
        return type(self)(*self)

    def move(self, *d):
        d = d[0] if len(d) == 1 else d
        return type(self)(self.x + d[0], self.y + d[1], self.w, self.h)

    def move_ip(self, *d):
        d = d[0] if len(d) == 1 else d
        self.x += d[0]
        self.y += d[1]

    def inflate(self, *d):
        d = d[0] if len(d) == 1 else d
        return type(self)(self.x - d[0] / 2, self.y - d[1] / 2, self.w + d[0], self.h + d[1])

    def inflate_ip(self, *d):
        self.x, self.y, self.w, self.h = self.inflate(*d)

    def update(self, *a):
        self.x, self.y, self.w, self.h = type(self)(*a)

    def colliderect(self, *o):
        o = Rect(*o) if not (len(o) == 1 and isinstance(o[0], Rect)) else o[0]
        return self.x < o.x + o.w and o.x < self.x + self.w and self.y < o.y + o.h and o.y < self.y + self.h

    def collidepoint(self, *p):
        p = p[0] if len(p) == 1 else p
        return self.x <= p[0] < self.x + self.w and self.y <= p[1] < self.y + self.h

    def collidelist(self, rs):
        return next((i for i, r in enumerate(rs) if self.colliderect(r)), -1)

    def collidelistall(self, rs):
        return [i for i, r in enumerate(rs) if self.colliderect(r)]

    def collidedict(self, d, values=0):
        return next(((k, v) for k, v in d.items() if self.colliderect(v if values else k)), None)

    def contains(self, o):
        o = Rect(o)
        return self.x <= o.x and self.y <= o.y and self.right >= o.right and self.bottom >= o.bottom

    def clamp(self, o):
        r = self.copy()
        r.clamp_ip(o)
        return r

    def clamp_ip(self, o):
        o = Rect(o)
        self.x = o.centerx - self.w / 2 if self.w > o.w else max(o.x, min(self.x, o.right - self.w))
        self.y = o.centery - self.h / 2 if self.h > o.h else max(o.y, min(self.y, o.bottom - self.h))

    def union(self, o):
        o = Rect(o)
        x, y = min(self.x, o.x), min(self.y, o.y)
        return type(self)(x, y, max(self.right, o.right) - x, max(self.bottom, o.bottom) - y)

    def clip(self, o):
        o = Rect(o)
        x, y = max(self.x, o.x), max(self.y, o.y)
        return type(self)(x, y, max(0, min(self.right, o.right) - x), max(0, min(self.bottom, o.bottom) - y))


_SPOTS = {'topleft': (0, 0), 'midtop': (0.5, 0), 'topright': (1, 0), 'midleft': (0, 0.5), 'center': (0.5, 0.5), 'midright': (1, 0.5), 'bottomleft': (0, 1), 'midbottom': (0.5, 1), 'bottomright': (1, 1)}


class FRect(Rect):
    _f = float


class Surface:
    _gn_hide = True

    def __init__(self, size=(0, 0), flags=0, depth=0, *a):
        self.w, self.h = int(size[0]), int(size[1])
        self.ops, self.alpha, self.look, self.solid = [], 255, None, None if flags & SRCALPHA else 'rgb(0 0 0)'
        self.key, self.dots = None, {}

    def _op(self, *o):
        self.ops.append(o)
        if self is _G.screen and len(self.ops) > 4000:
            del self.ops[1:400]
        Ui.dirty = self is not _G.screen or Ui.dirty

    def fill(self, color, rect=None, special_flags=0):
        c = _c(color)
        if rect is None:
            if '/' in c and self.ops and self is _G.screen:
                self._op('rect', c, 0, 0, self.w, self.h, 0, 0)
            else:
                self.ops, self.solid, self.dots = [], None if '/' in c and '0.00' in c else c, {}
            return Rect(0, 0, self.w, self.h)
        r = Rect(rect)
        self._op('rect', c, r.x, r.y, r.w, r.h, 0, 0)
        return r

    def _ink(self):
        return ['in', self.w, self.h, self.solid if self.solid != self.key else None, self.ops[:] if self.key is None else [o for o in self.ops if o[1] != self.key], self.alpha / 255, self.look]

    def blit(self, src, dest=(0, 0), area=None, special_flags=0):
        x, y = (dest.x, dest.y) if isinstance(dest, Rect) else (dest[0], dest[1])
        x, y = float(x), float(y)
        part = None if area is None else list(Rect(area))
        self._op('put', round(x, 2), round(y, 2), src._ink(), part)
        return Rect(x, y, src.w if part is None else part[2], src.h if part is None else part[3])

    def blits(self, seq, doreturn=1):
        return [self.blit(*s) for s in seq]

    fblits = blits

    def get_width(self):
        return self.w

    def get_height(self):
        return self.h

    def get_size(self):
        return (self.w, self.h)

    size = property(get_size)
    width, height = property(get_width), property(get_height)

    def get_rect(self, **k):
        r = Rect(0, 0, self.w, self.h)
        for a, b in k.items():
            setattr(r, a, b)
        return r

    def get_frect(self, **k):
        r = FRect(0, 0, self.w, self.h)
        for a, b in k.items():
            setattr(r, a, b)
        return r

    get_bounding_rect = get_rect

    def convert(self, *a):
        return self

    convert_alpha = convert

    def copy(self):
        s = Surface((self.w, self.h))
        s.ops, s.alpha, s.look, s.solid, s.key, s.dots = self.ops[:], self.alpha, self.look, self.solid, self.key, dict(self.dots)
        return s

    def subsurface(self, *a):
        r = Rect(*a)
        s = Surface(r.size, SRCALPHA)
        s._op('put', -r.x, -r.y, self._ink(), None)
        return s

    def set_alpha(self, a, *f):
        self.alpha = 255 if a is None else max(0, min(255, int(a)))

    def get_alpha(self):
        return self.alpha

    def set_colorkey(self, c, *f):
        self.key = None if c is None else _c(c)

    def set_at(self, p, c):
        self.dots[int(p[0]), int(p[1])] = Color(*c) if not isinstance(c, (str, Color)) else Color(c) if isinstance(c, str) else c
        self._op('rect', _c(c), int(p[0]), int(p[1]), 1, 1, 0, 0)

    def get_at(self, p):
        p = (int(p[0]), int(p[1]))
        if p in self.dots:
            return self.dots[p]
        for o in reversed(self.ops):
            if o[0] == 'rect' and o[2] <= p[0] < o[2] + o[4] and o[3] <= p[1] < o[3] + o[5]:
                return Color(_hex(o[1]))
            if o[0] == 'circle' and _m.hypot(p[0] - o[2], p[1] - o[3]) <= o[4]:
                return Color(_hex(o[1]))
        return Color(_hex(self.solid or 'rgb(0 0 0)'))

    def set_clip(self, *a):
        pass

    lock = unlock = set_clip

    def get_clip(self):
        return self.get_rect()

    def get_flags(self):
        return 0

    def get_bitsize(self):
        return 32

    def scroll(self, dx=0, dy=0):
        s = self.copy()
        self.ops = []
        self.blit(s, (dx, dy))

    def __enter__(self):
        return self

    def __repr__(self):
        return '<Surface(%dx%dx32)>' % (self.w, self.h)


def _hex(c):
    if c.startswith('#'):
        return c
    v = c[4:-1].replace('/', ' ').split()
    return '#%02x%02x%02x' % tuple(int(float(x)) for x in v[:3])


def _mod(name):
    m = _types.ModuleType('pygame.' + name)
    _sys.modules['pygame.' + name] = m
    globals()[name] = m
    return m


# ---- the window ----
display = _mod('display')


def _look():
    s = _G.screen
    return {'kind': 'game', 'title': _G.title, 'w': s.w, 'h': s.h, 'ops': [['rect', s.solid or 'rgb(0 0 0)', 0, 0, s.w, s.h, 0, 0]] + _G.shown}


def _set_mode(size=(640, 480), flags=0, *a, **k):
    if not size or size == (0, 0):
        size = (640, 480)
    _G.screen, _G.shown = Surface(size), []
    Ui.show(_look, None)
    return _G.screen


def _flip(*a):
    if _G.screen is None:
        raise error('Display mode not set')
    _G.shown = _G.screen.ops[:]
    _G.flips += 1
    Ui.dirty = True
    if not _G.live and _G.flips > 150:
        raise Stop()


display.set_mode, display.flip, display.update = _set_mode, _flip, _flip
display.set_caption = lambda t, *a: (setattr(_G, 'title', str(t)), None)[1]
display.get_caption = lambda: (_G.title, _G.title)
display.get_surface = lambda: _G.screen
display.set_icon = display.init = display.quit = display.toggle_fullscreen = lambda *a: None
display.get_init = lambda: True
display.Info = lambda: _types.SimpleNamespace(current_w=1280, current_h=720)
display.get_window_size = lambda: _G.screen.get_size()
display.get_desktop_sizes = lambda: [(1280, 720)]

# ---- drawing ----
draw = _mod('draw')


def _pts(points):
    return [[round(float(p[0]), 2), round(float(p[1]), 2)] for p in points]


def _d_rect(s, color, rect, width=0, border_radius=-1, **k):
    r = Rect(rect)
    corner = [k.get('border_%s_radius' % c, -1) for c in ('top_left', 'top_right', 'bottom_right', 'bottom_left')]
    s._op('rect', _c(color), r.x, r.y, r.w, r.h, int(width), max(0, border_radius) if max(corner) < 0 else [max(0, border_radius if c < 0 else c) for c in corner])
    return r


def _d_circle(s, color, center, radius, width=0, **k):
    s._op('circle', _c(color), round(float(center[0]), 2), round(float(center[1]), 2), round(float(radius), 2), int(width))
    return Rect(center[0] - radius, center[1] - radius, radius * 2, radius * 2)


def _d_line(s, color, a, b, width=1):
    s._op('path', _c(color), _pts([a, b]), max(1, int(width)), False)
    return Rect(min(a[0], b[0]), min(a[1], b[1]), abs(a[0] - b[0]) + 1, abs(a[1] - b[1]) + 1)


def _d_lines(s, color, closed, points, width=1):
    s._op('path', _c(color), _pts(points), max(1, int(width)), bool(closed))
    return Rect(0, 0, 1, 1)


def _d_poly(s, color, points, width=0):
    s._op('path', _c(color), _pts(points), int(width), True)
    xs, ys = [p[0] for p in points], [p[1] for p in points]
    return Rect(min(xs), min(ys), max(xs) - min(xs), max(ys) - min(ys))


def _d_ellipse(s, color, rect, width=0):
    r = Rect(rect)
    s._op('oval', _c(color), r.x, r.y, r.w, r.h, int(width), 0, 0)
    return r


def _d_arc(s, color, rect, a, b, width=1):
    r = Rect(rect)
    s._op('oval', _c(color), r.x, r.y, r.w, r.h, max(1, int(width)), a, b)
    return r


draw.rect, draw.circle, draw.line, draw.lines, draw.polygon, draw.ellipse, draw.arc = _d_rect, _d_circle, _d_line, _d_lines, _d_poly, _d_ellipse, _d_arc
draw.aaline, draw.aalines, draw.aacircle = (lambda s, c, a, b, *k: _d_line(s, c, a, b)), (lambda s, c, o, p, *k: _d_lines(s, c, o, p)), _d_circle
gfxdraw = _mod('gfxdraw')
gfxdraw.filled_circle = gfxdraw.aacircle = lambda s, x, y, r, c: _d_circle(s, c, (x, y), r)
gfxdraw.circle = lambda s, x, y, r, c: _d_circle(s, c, (x, y), r, 1)
gfxdraw.box = lambda s, r, c: _d_rect(s, c, r)
gfxdraw.pixel = lambda s, x, y, c: s.set_at((x, y), c)
gfxdraw.filled_polygon = gfxdraw.aapolygon = lambda s, p, c: _d_poly(s, c, p)

# ---- words ----
font = _mod('font')


class Font:
    _gn_hide = True

    def __init__(self, name=None, size=20, bold=False, italic=False):
        self.size_, self.bold, self.italic, self.mono, self.underline = int(size), bold, italic, 'cour' in str(name).lower() or 'mono' in str(name).lower() or 'consol' in str(name).lower(), False
        self.k = 1 if name else 0.72

    def size(self, text):
        px = self.size_ * self.k
        narrow = sum(0.3 if c in "iljI.,:;'!|" else 0.34 if c in ' ()[]tfr-' else 0.86 if c in 'mwMW@' else 0.66 if c.isupper() else 0.54 for c in str(text))
        return (int((len(str(text)) * 0.6 if self.mono else narrow * (1.06 if self.bold else 1)) * px) + 1, int(px * 1.28) + 1)

    def render(self, text, antialias=True, color='black', background=None, wraplength=0):
        w, h = self.size(text)
        s = Surface((w, h), SRCALPHA)
        if background is not None:
            s.solid = _c(background)
        s._op('text', _c(color), str(text), 0, h / 2, round(self.size_ * self.k, 1), w, self.bold, self.mono, self.italic)
        return s

    def get_height(self):
        return self.size('X')[1]

    get_linesize = get_ascent = get_height

    def set_bold(self, b):
        self.bold = b

    def set_italic(self, b):
        self.italic = b

    def set_underline(self, b):
        self.underline = b


font.Font, font.SysFont = Font, lambda name=None, size=20, bold=False, italic=False: Font(name or 'arial', size, bold, italic)
font.init = font.quit = lambda: None
font.get_init = lambda: True
font.get_default_font = lambda: 'freesansbold.ttf'
font.get_fonts = lambda: ['arial', 'courier', 'georgia', 'verdana', 'comicsansms', 'timesnewroman']
font.match_font = lambda *a, **k: 'arial'
freetype = _mod('freetype')
freetype.init = lambda: None
freetype.SysFont = font.SysFont

# ---- pictures ----
image = _mod('image')
_PAINT = ['#8B72FF', '#38BDF8', '#FF6AC6', '#FBBF24', '#34D399', '#FB923C']


def _load(f, name=''):
    f = getattr(f, 'name', f)
    try:
        from PIL import Image
        im = Image.open(f)
        import base64
        import io
        b = io.BytesIO()
        im.convert('RGBA').save(b, format='PNG')
        s = Surface(im.size, SRCALPHA)
        s._op('png', base64.b64encode(b.getvalue()).decode(), 0, 0, im.size[0], im.size[1])
        return s
    except Exception:
        pass
    word = str(f).replace('\\', '/').split('/')[-1]
    if word not in _G.said:
        _G.said.add(word)
        print('(%s is not here, so a simple picture stands in for it)' % word)
    low = word.lower()
    w, h = ((_G.screen.w, _G.screen.h) if _G.screen and ('back' in low or low.startswith('bg')) else (64, 64))
    s = Surface((w, h), SRCALPHA)
    c = _PAINT[sum(map(ord, word)) % 6]
    if w > 64:
        s.solid = '#1d2b53'
        for i in range(40):
            s._op('circle', '#ffffff', (i * 97) % w, (i * 61) % h, 1 + i % 2, 0)
    else:
        s._op('rect', c, 2, 2, 60, 60, 0, 14)
        s._op('circle', '#ffffff', 22, 26, 8, 0)
        s._op('circle', '#ffffff', 42, 26, 8, 0)
        s._op('circle', '#1E1338', 24, 27, 4, 0)
        s._op('circle', '#1E1338', 44, 27, 4, 0)
    return s


image.load = image.load_extended = _load
image.save = lambda *a: None
image.tostring = image.tobytes = lambda s, *a: b''
image.get_extended = lambda: True

transform = _mod('transform')


def _changed(s, w, h, look=None):
    n = Surface((max(0, int(w)), max(0, int(h))), SRCALPHA)
    n.ops, n.alpha = [('put', 0, 0, s._ink()[:5] + [1, look], None)], s.alpha
    return n


def _scale(s, size, *a):
    return _changed(s, size[0], size[1], ['size', size[0] / max(1, s.w), size[1] / max(1, s.h)])


def _rotate(s, angle):
    a = _m.radians(angle)
    w, h = abs(s.w * _m.cos(a)) + abs(s.h * _m.sin(a)), abs(s.w * _m.sin(a)) + abs(s.h * _m.cos(a))
    return _changed(s, round(w), round(h), ['turn', -angle, w / 2, h / 2, 1])


transform.scale = transform.smoothscale = _scale
transform.scale_by = transform.smoothscale_by = lambda s, k, *a: _scale(s, (s.w * (k if not isinstance(k, (tuple, list)) else k[0]), s.h * (k if not isinstance(k, (tuple, list)) else k[1])))
transform.scale2x = lambda s, *a: _scale(s, (s.w * 2, s.h * 2))
transform.rotate = _rotate
transform.rotozoom = lambda s, angle, k: _rotate(_scale(s, (s.w * k, s.h * k)), angle)
transform.flip = lambda s, x, y: _changed(s, s.w, s.h, ['size', -1 if x else 1, -1 if y else 1])
transform.average_color = lambda *a: (120, 120, 120)
transform.grayscale = lambda s: s

# ---- what the player does ----
event, key, mouse, joystick = _mod('event'), _mod('key'), _mod('mouse'), _mod('joystick')


class Event:
    def __init__(self, type, d=None, **k):
        self.type = type
        self.dict = {**(d or {}), **k}
        self.__dict__.update(self.dict)

    def __repr__(self):
        return '<Event(%s-%s %s)>' % (self.type, event.event_name(self.type), self.dict)


def _due():
    now = time.get_ticks()
    for t, (every, at, e, left) in list(_G.timers.items()):
        if now >= at:
            _G.queue.append(e if isinstance(e, Event) else Event(e))
            if left == 1:
                del _G.timers[t]
            else:
                _G.timers[t] = (every, now + every, e, left - 1)


def _get(types=None, *a, **k):
    _due()
    got, _G.queue = _G.queue, []
    if types is not None:
        types = types if isinstance(types, (list, tuple)) else [types]
        _G.queue = [e for e in got if e.type not in types]
        got = [e for e in got if e.type in types]
    return got


def _wait_event(*a):
    got = _get()
    if got:
        _G.queue = got[1:]
        return got[0]
    gn_sleep(0.05)
    if not _G.live:
        _G.flips += 1
        if _G.flips > 150:
            raise Stop()
    return Event(NOEVENT)


event.Event = event.EventType = Event
event.get, event.wait, event.poll = _get, _wait_event, lambda: (_get(None) + [Event(NOEVENT)])[0]
event.pump = event.clear = event.set_allowed = event.set_blocked = event.set_grab = lambda *a: None
event.post = lambda e: _G.queue.append(e)
event.peek = lambda *a: bool(_G.queue)
event.custom_type = lambda: (setattr(_G, 'custom', getattr(_G, 'custom', USEREVENT) + 1), _G.custom)[1]
event.event_name = lambda t: {QUIT: 'Quit', KEYDOWN: 'KeyDown', KEYUP: 'KeyUp', MOUSEMOTION: 'MouseMotion', MOUSEBUTTONDOWN: 'MouseButtonDown', MOUSEBUTTONUP: 'MouseButtonUp'}.get(t, 'UserEvent')


class _Pressed:
    _gn_hide = True

    def __init__(self, keys):
        self.keys = frozenset(keys)

    def __getitem__(self, k):
        return k in self.keys

    def __iter__(self):
        return iter([k in self.keys for k in range(512)])


key.get_pressed = lambda: _Pressed(_G.keys)
key.get_mods = lambda: (1 if K_LSHIFT in _G.keys else 0) | (64 if K_LCTRL in _G.keys else 0)  # noqa: F821
key.name = lambda k, *a: next((n.lower() for n, c in _NAMES.values() if c == k), '')
key.key_code = lambda n: next((c for m, c in _NAMES.values() if m.lower() == n.lower()), 0)
key.set_repeat = key.start_text_input = key.stop_text_input = lambda *a: None
key.get_focused = mouse.get_focused = lambda: True
mouse.get_pos = lambda: _G.mouse
mouse.get_pressed = lambda *a: tuple(map(bool, _G.buttons))
mouse.get_rel = lambda: (0, 0)
mouse.set_visible = mouse.set_pos = mouse.set_cursor = lambda *a: None
joystick.init = lambda: None
joystick.get_count = lambda: 0


def _gn_event(p):
    """The page tells what the player did (only while the game is really played)."""
    do, v = p['do'], p.get('value')
    if do in ('key', 'keyup'):
        name, code = _NAMES.get(v, _NAMES.get(str(v).lower(), (v, ord(str(v)[0]))))
        (_G.keys.add if do == 'key' else _G.keys.discard)(code)
        _G.queue.append(Event(KEYDOWN if do == 'key' else KEYUP, key=code, unicode=v if len(v) == 1 else '', mod=0, scancode=0))
        if do == 'key' and len(v) == 1:
            _G.queue.append(Event(TEXTINPUT, text=v))
    elif do in ('click', 'release', 'move'):
        pos = (int(v[0]), int(v[1]))
        rel, _G.mouse = (pos[0] - _G.mouse[0], pos[1] - _G.mouse[1]), pos
        b = int(v[2]) if len(v) > 2 else 1
        if do == 'move':
            _G.queue.append(Event(MOUSEMOTION, pos=pos, rel=rel, buttons=tuple(_G.buttons)))
        else:
            _G.buttons[min(2, b - 1)] = int(do == 'click')
            _G.queue.append(Event(MOUSEBUTTONDOWN if do == 'click' else MOUSEBUTTONUP, pos=pos, button=b))
    elif do == 'close':
        _G.queue.append(Event(QUIT))


# ---- time ----
time = _mod('time')


def _pause(ms):
    gn_sleep(ms / 1000)
    return int(ms)


_born = Now.slept


class Clock:
    _gn_hide = True

    def __init__(self):
        self.last, self.dt = Now.slept, 0

    def tick(self, fps=0):
        import time as t
        if _G.live:
            now = t.perf_counter()
            self.dt = int(min(200, (now - getattr(self, 'was', now - 0.016)) * 1000))
            self.was = now
            _G.wait = 1 / fps if fps else 0
        else:
            self.dt = int(1000 / fps) if fps else 16
            gn_sleep(self.dt / 1000)
        return self.dt

    tick_busy_loop = tick

    def get_time(self):
        return self.dt

    get_rawtime = get_time

    def get_fps(self):
        return 1000 / self.dt if self.dt else 0.0


def _ticks():
    import time as t
    if _G.live:
        return int((t.perf_counter() - _G.born) * 1000)
    return int((Now.slept - _born) * 1000) + 1


time.Clock, time.wait, time.delay, time.get_ticks = Clock, _pause, _pause, _ticks
time.set_timer = lambda e, ms, loops=0: _G.timers.pop(getattr(e, 'type', e), None) if not ms else _G.timers.__setitem__(getattr(e, 'type', e), (ms, _ticks() + ms, e, loops)) and None

# ---- sound: silent here ----
mixer = _mod('mixer')


class Sound:
    _gn_hide = True

    def __init__(self, *a, **k):
        self.v = 1.0

    def play(self, *a, **k):
        return self

    def stop(self, *a):
        pass

    fadeout = pause = unpause = queue = stop

    def set_volume(self, v, *a):
        self.v = v

    def get_volume(self):
        return self.v

    def get_length(self):
        return 1.0

    def get_busy(self):
        return False


mixer.Sound, mixer.Channel, mixer.find_channel = Sound, Sound, lambda *a: Sound()
mixer.init = mixer.pre_init = mixer.quit = mixer.stop = mixer.pause = mixer.unpause = mixer.set_num_channels = lambda *a, **k: None
mixer.get_init = lambda: (44100, -16, 2)
mixer.get_busy = lambda: False
mixer.music = _types.SimpleNamespace(load=lambda *a: None, play=lambda *a, **k: None, stop=lambda: None, pause=lambda: None, unpause=lambda: None, set_volume=lambda v: None, get_volume=lambda: 1.0, get_busy=lambda: True, fadeout=lambda *a: None, queue=lambda *a: None, get_pos=lambda: 0, set_endevent=lambda *a: None, rewind=lambda: None)
_sys.modules['pygame.mixer.music'] = mixer.music
sndarray = _mod('sndarray')
sndarray.make_sound = lambda *a: Sound()

# ---- sprites ----
sprite = _mod('sprite')


class Sprite:
    def __init__(self, *groups):
        self._groups = []
        self.add(*groups)

    def add(self, *groups):
        for g in groups:
            for x in g if isinstance(g, (list, tuple)) else [g]:
                x.add(self)

    def remove(self, *groups):
        for g in groups:
            g.remove(self)

    def kill(self):
        for g in list(self._groups):
            g.remove(self)

    def alive(self):
        return bool(self._groups)

    def groups(self):
        return list(self._groups)

    def update(self, *a, **k):
        pass


class Group:
    _gn_hide = True

    def __init__(self, *sprites):
        self._list = []
        self.add(*sprites)

    def add(self, *sprites):
        for s in sprites:
            for x in s if hasattr(s, '__iter__') else [s]:
                if x not in self._list:
                    self._list.append(x)
                    x._groups.append(self)

    def remove(self, *sprites):
        for s in sprites:
            for x in list(s) if hasattr(s, '__iter__') else [s]:
                if x in self._list:
                    self._list.remove(x)
                    x._groups.remove(self)

    def sprites(self):
        return list(self._list)

    def update(self, *a, **k):
        for s in list(self._list):
            s.update(*a, **k)

    def draw(self, surface, *a):
        for s in self._list:
            surface.blit(s.image, s.rect)
        return []

    def empty(self):
        for s in list(self._list):
            self.remove(s)

    def has(self, *s):
        return all(x in self._list for x in s)

    def copy(self):
        return type(self)(*self._list)

    def clear(self, *a):
        pass

    def __iter__(self):
        return iter(list(self._list))

    def __contains__(self, s):
        return s in self._list

    def __len__(self):
        return len(self._list)

    def __bool__(self):
        return bool(self._list)


class GroupSingle(Group):
    def add(self, *s):
        self.empty() if s else None
        super().add(*s)

    @property
    def sprite(self):
        return self._list[0] if self._list else None

    @sprite.setter
    def sprite(self, s):
        self.add(s)


class LayeredUpdates(Group):
    def add(self, *s, layer=None, **k):
        for x in s:
            if layer is not None and not hasattr(x, '__iter__'):
                x._layer = layer
        super().add(*s)
        self._list.sort(key=lambda x: getattr(x, '_layer', 0))


def _round_hit(a, b):
    r = lambda s: getattr(s, 'radius', max(s.rect.w, s.rect.h) / 2)
    return _m.hypot(a.rect.centerx - b.rect.centerx, a.rect.centery - b.rect.centery) <= r(a) + r(b)


def _hits(s, group, kill, test=None):
    test = test or (lambda a, b: a.rect.colliderect(b.rect))
    got = [x for x in group if test(s, x)]
    if kill:
        for x in got:
            x.kill()
    return got


def _group_hits(a, b, ka, kb, test=None):
    out = {s: got for s in list(a) for got in [_hits(s, b, False, test)] if got}
    for s, got in out.items():
        if ka:
            s.kill()
        if kb:
            for x in got:
                x.kill()
    return out


sprite.Sprite, sprite.Group, sprite.GroupSingle, sprite.LayeredUpdates, sprite.RenderPlain, sprite.RenderUpdates, sprite.AbstractGroup, sprite.DirtySprite, sprite.LayeredDirty = Sprite, Group, GroupSingle, LayeredUpdates, Group, Group, Group, Sprite, LayeredUpdates
sprite.spritecollide, sprite.groupcollide = _hits, _group_hits
sprite.spritecollideany = lambda s, g, test=None: next(iter(_hits(s, g, False, test)), None)
sprite.collide_rect = lambda a, b: a.rect.colliderect(b.rect)
sprite.collide_circle = _round_hit
sprite.collide_mask = lambda a, b: (0, 0) if _round_hit(a, b) and a.rect.colliderect(b.rect) else None
sprite.collide_rect_ratio = lambda k: lambda a, b: a.rect.inflate(a.rect.w * (k - 1), a.rect.h * (k - 1)).colliderect(b.rect.inflate(b.rect.w * (k - 1), b.rect.h * (k - 1)))
mask = _mod('mask')


class Mask:
    def __init__(self, size=(0, 0), fill=False):
        self.w, self.h = size

    def overlap(self, o, offset):
        return (0, 0) if Rect(0, 0, self.w, self.h).inflate(-self.w * 0.2, -self.h * 0.2).colliderect(Rect(offset[0], offset[1], o.w, o.h).inflate(-o.w * 0.2, -o.h * 0.2)) else None

    def get_size(self):
        return (self.w, self.h)

    def count(self):
        return self.w * self.h

    def outline(self, *a):
        return [(0, 0), (self.w, 0), (self.w, self.h), (0, self.h)]


mask.Mask, mask.from_surface = Mask, lambda s, *a: Mask(s.get_size())

# ---- arrows with a length ----
math = _mod('math')


class Vector2:
    def __init__(self, x=0, y=None):
        if y is None:
            x, y = (x, x) if isinstance(x, (int, float)) else tuple(x)
        self.x, self.y = float(x), float(y)

    def __iter__(self):
        return iter((self.x, self.y))

    def __getitem__(self, i):
        return (self.x, self.y)[i]

    def __setitem__(self, i, v):
        setattr(self, 'xy'[i], float(v))

    def __len__(self):
        return 2

    def __add__(self, o):
        return Vector2(self.x + o[0], self.y + o[1])

    __radd__ = __add__

    def __sub__(self, o):
        return Vector2(self.x - o[0], self.y - o[1])

    def __rsub__(self, o):
        return Vector2(o[0] - self.x, o[1] - self.y)

    def __mul__(self, k):
        return Vector2(self.x * k, self.y * k) if isinstance(k, (int, float)) else self.x * k[0] + self.y * k[1]

    __rmul__ = __mul__

    def __truediv__(self, k):
        return Vector2(self.x / k, self.y / k)

    def __floordiv__(self, k):
        return Vector2(self.x // k, self.y // k)

    def __neg__(self):
        return Vector2(-self.x, -self.y)

    def __eq__(self, o):
        return hasattr(o, '__len__') and len(o) == 2 and abs(self.x - o[0]) < 1e-6 and abs(self.y - o[1]) < 1e-6

    def __bool__(self):
        return self.x != 0 or self.y != 0

    def __repr__(self):
        return '<Vector2(%g, %g)>' % (self.x, self.y)

    def length(self):
        return _m.hypot(self.x, self.y)

    magnitude = length

    def length_squared(self):
        return self.x ** 2 + self.y ** 2

    magnitude_squared = length_squared

    def normalize(self):
        n = self.length()
        if not n:
            raise ValueError("Can't normalize Vector of length zero")
        return self / n

    def normalize_ip(self):
        self.x, self.y = self.normalize()

    def scale_to_length(self, n):
        self.x, self.y = self.normalize() * n

    def distance_to(self, o):
        return _m.hypot(self.x - o[0], self.y - o[1])

    def rotate(self, a):
        a = _m.radians(a)
        return Vector2(self.x * _m.cos(a) - self.y * _m.sin(a), self.x * _m.sin(a) + self.y * _m.cos(a))

    def rotate_ip(self, a):
        self.x, self.y = self.rotate(a)

    def angle_to(self, o):
        return _m.degrees(_m.atan2(o[1], o[0]) - _m.atan2(self.y, self.x))

    def as_polar(self):
        return (self.length(), _m.degrees(_m.atan2(self.y, self.x)))

    def from_polar(self, p):
        self.x, self.y = p[0] * _m.cos(_m.radians(p[1])), p[0] * _m.sin(_m.radians(p[1]))

    def dot(self, o):
        return self.x * o[0] + self.y * o[1]

    def cross(self, o):
        return self.x * o[1] - self.y * o[0]

    def lerp(self, o, t):
        return self + (Vector2(o) - self) * t

    def move_towards(self, o, d):
        v = Vector2(o) - self
        n = v.length()
        return Vector2(o) if n <= d or not n else self + v * (d / n)

    def reflect(self, n):
        n = Vector2(n).normalize()
        return self - n * (2 * self.dot(n))

    def copy(self):
        return Vector2(self.x, self.y)

    def update(self, *a):
        self.x, self.y = Vector2(*a)


math.Vector2 = Vector2
Vector3 = math.Vector3 = type('Vector3', (), {'__init__': lambda s, x=0, y=0, z=0: s.__dict__.update(x=x, y=y, z=z)})
math.clamp = lambda v, a, b: max(a, min(b, v))
math.lerp = lambda a, b, t: a + (b - a) * t
surfarray = _mod('surfarray')
surfarray.make_surface = lambda a: _from_array(a)
surfarray.blit_array = lambda s, a: s.blit(_from_array(a), (0, 0))


def _from_array(a):
    import base64
    import io
    from PIL import Image
    b = io.BytesIO()
    Image.fromarray(a.swapaxes(0, 1).astype('uint8')).save(b, format='PNG')
    s = Surface(a.shape[:2], SRCALPHA)
    s._op('png', base64.b64encode(b.getvalue()).decode(), 0, 0, s.w, s.h)
    return s


locals_ = _mod('locals')
for _n, _v in list(globals().items()):
    if _n.startswith('K_') or _n.startswith('KMOD') or _n in ('QUIT', 'KEYDOWN', 'KEYUP', 'MOUSEMOTION', 'MOUSEBUTTONDOWN', 'MOUSEBUTTONUP', 'MOUSEWHEEL', 'USEREVENT', 'FULLSCREEN', 'RESIZABLE', 'SRCALPHA', 'DOUBLEBUF', 'NOFRAME', 'HWSURFACE', 'Rect', 'Color', 'SCALED', 'TEXTINPUT'):
        setattr(locals_, _n, _v)
locals_.__all__ = [n for n in vars(locals_) if not n.startswith('_')]
locals = locals_


def init():
    return (5, 0)


def quit():
    pass


get_init = lambda: True
get_ticks = _ticks
register_quit = lambda f: None
get_sdl_version = lambda: (2, 28, 4)
get_error = lambda: ''
