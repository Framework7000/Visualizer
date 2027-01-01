# needs: pygame
"""Pygame Zero for CodeNext: draw(), update() and Actor, with simple pictures where a file is missing."""
import inspect
import math
import types
import pygame
from gn_engine import Now


class Images:
    _gn_hide = True

    def __init__(self):
        self.all = {}

    def load(self, n):
        n = str(n)
        if n not in self.all:
            self.all[n] = pygame.image.load(n if '.' in n else n + '.png')
        return self.all[n]

    __getattr__ = lambda self, n: self.load(n) if not n.startswith('_') else (_ for _ in ()).throw(AttributeError(n))


images = Images()
_SPOTS = {'topleft': (0, 0), 'midtop': (.5, 0), 'topright': (1, 0), 'midleft': (0, .5), 'center': (.5, .5), 'midright': (1, .5), 'bottomleft': (0, 1), 'midbottom': (.5, 1), 'bottomright': (1, 1)}


class Actor:
    def __init__(self, image, pos=None, anchor=('center', 'center'), **k):
        self.__dict__.update(angle=0, _image=image, _at=(.5, .5), opacity=1.0)
        self._surf = images.load(image)
        self.__dict__.update(width=self._surf.get_width(), height=self._surf.get_height())
        self.x, self.y = pos or (self.width / 2, self.height / 2)
        for a, b in k.items():
            setattr(self, a, b)

    def __getattr__(self, n):
        d = self.__dict__
        if n in _SPOTS:
            a, b = _SPOTS[n]
            return (d['x'] + (a - .5) * d['width'], d['y'] + (b - .5) * d['height'])
        if n in ('left', 'right', 'top', 'bottom', 'centerx', 'centery', 'pos', 'image'):
            return {'left': d['x'] - d['width'] / 2, 'right': d['x'] + d['width'] / 2, 'top': d['y'] - d['height'] / 2, 'bottom': d['y'] + d['height'] / 2, 'centerx': d['x'], 'centery': d['y'], 'pos': (d['x'], d['y']), 'image': d['_image']}[n]
        raise AttributeError(n)

    def __setattr__(self, n, v):
        d = self.__dict__
        if n in _SPOTS:
            a, b = _SPOTS[n]
            d['x'], d['y'] = v[0] - (a - .5) * d['width'], v[1] - (b - .5) * d['height']
        elif n == 'pos':
            d['x'], d['y'] = v
        elif n in ('left', 'right'):
            d['x'] = v + d['width'] / 2 * (1 if n == 'left' else -1)
        elif n in ('top', 'bottom'):
            d['y'] = v + d['height'] / 2 * (1 if n == 'top' else -1)
        elif n == 'image':
            d['_image'], d['_surf'] = v, images.load(v)
            d['width'], d['height'] = d['_surf'].get_size()
        else:
            d[{'centerx': 'x', 'centery': 'y'}.get(n, n)] = v

    def _rect(self):
        return pygame.Rect(self.left, self.top, self.width, self.height)

    def draw(self):
        s = self._surf
        if self.angle:
            s = pygame.transform.rotate(s, self.angle)
        screen.surface.blit(s, (self.x - s.get_width() / 2, self.y - s.get_height() / 2))

    def colliderect(self, o):
        return self._rect().colliderect(o._rect() if isinstance(o, Actor) else o)

    def collidepoint(self, *p):
        return self._rect().collidepoint(*p)

    def collidelist(self, os):
        return next((i for i, o in enumerate(os) if self.colliderect(o)), -1)

    def _to(self, o):
        x, y = (o.x, o.y) if isinstance(o, Actor) else o
        return x - self.x, y - self.y

    def distance_to(self, *o):
        return math.hypot(*self._to(o[0] if len(o) == 1 else o))

    def angle_to(self, *o):
        x, y = self._to(o[0] if len(o) == 1 else o)
        return math.degrees(math.atan2(-y, x))

    def __repr__(self):
        return '<Actor %r pos=(%g, %g)>' % (self._image, self.x, self.y)


class _Draw:
    def text(self, text, pos=None, fontsize=24, color='white', fontname=None, background=None, shadow=None, angle=0, **k):
        s = pygame.font.Font(None, int(fontsize * 1.05)).render(str(text), True, color or k.get('gcolor') or 'white', background)
        spot = next((n for n in _SPOTS if n in k), None)
        if spot:
            a, b = _SPOTS[spot]
            pos = (k[spot][0] - a * s.get_width(), k[spot][1] - b * s.get_height())
        elif pos is None:
            pos = (k['centerx'] - s.get_width() / 2 if 'centerx' in k else k.get('right', k.get('left', 0)) - (s.get_width() if 'right' in k else 0), k.get('top', k.get('centery', k.get('y', 0))))
        screen.surface.blit(s, pos)

    def textbox(self, text, rect, color='white', **k):
        r = pygame.Rect(rect)
        size = min(r.h, r.w * 1.9 / max(1, len(str(text))))
        self.text(text, center=r.center, fontsize=size, color=color)

    line = lambda self, a, b, color, width=1: pygame.draw.line(screen.surface, color, a, b, width)
    circle = lambda self, pos, r, color, width=1: pygame.draw.circle(screen.surface, color, pos, r, width)
    filled_circle = lambda self, pos, r, color: pygame.draw.circle(screen.surface, color, pos, r)
    rect = lambda self, r, color, width=1: pygame.draw.rect(screen.surface, color, r, width)
    filled_rect = lambda self, r, color: pygame.draw.rect(screen.surface, color, r)
    polygon = lambda self, ps, color: pygame.draw.polygon(screen.surface, color, ps, 1)
    filled_polygon = lambda self, ps, color: pygame.draw.polygon(screen.surface, color, ps)


class Screen:
    _gn_hide = True
    draw = _Draw()
    surface = property(lambda s: pygame.display.get_surface())
    width = property(lambda s: s.surface.get_width())
    height = property(lambda s: s.surface.get_height())

    def clear(self):
        self.surface.fill((0, 0, 0))

    def fill(self, color, *a, **k):
        self.surface.fill(color)

    def blit(self, image, pos):
        self.surface.blit(images.load(image) if isinstance(image, str) else image, pos)

    bounds = lambda self: self.surface.get_rect()


screen = Screen()


class _Keys:
    def __getattr__(self, n):
        v = getattr(pygame, 'K_' + n, getattr(pygame, 'K_' + n.lower(), None))
        if v is None:
            raise AttributeError(n)
        return v


class _Keyboard:
    _gn_hide = True

    def __getattr__(self, n):
        return not n.startswith('__') and getattr(keys, n.upper()) in pygame._G.keys

    __getitem__ = lambda self, k: k in pygame._G.keys


class _Clock:
    _gn_hide = True

    def __init__(self):
        self.jobs = []

    def _add(self, f, t, every):
        self.jobs.append([_now() + t, f, every])

    def schedule(self, f, t):
        self._add(f, t, None)

    def schedule_unique(self, f, t):
        self.unschedule(f)
        self._add(f, t, None)

    def schedule_interval(self, f, t):
        self._add(f, t, t)

    def unschedule(self, f):
        self.jobs = [j for j in self.jobs if j[1] != f]

    def go(self):
        for j in list(self.jobs):
            if j[0] <= _now() and j in self.jobs:
                if j[2]:
                    j[0] += j[2]
                else:
                    self.jobs.remove(j)
                j[1]()


_now = lambda: pygame.time.get_ticks() / 1000
_EASE = {'linear': lambda t: t, 'accelerate': lambda t: t * t, 'decelerate': lambda t: 1 - (1 - t) ** 2, 'accel_decel': lambda t: t * t * (3 - 2 * t), 'bounce_end': lambda t: abs(1 - math.cos(t * 4.5 * math.pi) * (1 - t)), 'out_elastic': lambda t: 1 - math.cos(t * 4.5 * math.pi) * 2 ** (-10 * t) if t < 1 else 1}


class animate:
    all = []

    def __init__(self, thing, tween='linear', duration=1, on_finished=None, **to):
        self.a = (thing, _EASE.get(tween, _EASE['linear']), duration, on_finished)
        self.to, self.was, self.t, self.running = to, {k: getattr(thing, k) for k in to}, _now(), True
        animate.all.append(self)

    def go(self):
        thing, ease, long, end = self.a
        t = min(1, (_now() - self.t) / max(long, 0.001))
        mix = lambda a, b: tuple(mix(x, y) for x, y in zip(a, b)) if isinstance(a, (tuple, list)) else a + (b - a) * ease(t)
        for k, v in self.to.items():
            setattr(thing, k, mix(self.was[k], v))
        if t >= 1:
            self.stop()
            if end:
                end()

    def stop(self, complete=False):
        self.running = False
        if self in animate.all:
            animate.all.remove(self)


class _Quiet:
    _gn_hide = True

    def __getattr__(self, n):
        if n.startswith('__'):
            raise AttributeError(n)
        return _Quiet()

    def __call__(self, *a, **k):
        return None


keys, keyboard, clock, sounds, music, tone = _Keys(), _Keyboard(), _Clock(), _Quiet(), _Quiet(), _Quiet()
mouse = types.SimpleNamespace(LEFT=1, MIDDLE=2, RIGHT=3, WHEEL_UP=4, WHEEL_DOWN=5)


def names():
    """What every Pygame Zero program can use without importing it."""
    clock.jobs, animate.all, _state['on'] = [], [], False
    return {k: globals()[k] for k in ('Actor', 'screen', 'keys', 'keyboard', 'clock', 'animate', 'sounds', 'music', 'tone', 'images', 'mouse')} | {'Rect': pygame.Rect, 'ZRect': pygame.FRect, 'exit': quit}


_state = {'on': False, 'was': 0}


def _call(f, **k):
    if f:
        try:
            want = list(inspect.signature(f).parameters)
        except ValueError:
            want = []
        f(*[k.get(w, None) for w in want])


def turn(g):
    if not _state['on']:
        pygame.init()
        pygame.display.set_mode((int(g.get('WIDTH', 800)), int(g.get('HEIGHT', 600))))
        pygame.display.set_caption(g.get('TITLE', 'Pygame Zero Game'))
        _state.update(on=True, was=_now())
    for e in pygame.event.get():
        if e.type == pygame.KEYDOWN:
            _call(g.get('on_key_down'), key=e.key, unicode=e.unicode, mod=0)
        elif e.type == pygame.KEYUP:
            _call(g.get('on_key_up'), key=e.key, mod=0)
        elif e.type == pygame.MOUSEBUTTONDOWN:
            _call(g.get('on_mouse_down'), pos=e.pos, button=e.button)
        elif e.type == pygame.MOUSEBUTTONUP:
            _call(g.get('on_mouse_up'), pos=e.pos, button=e.button)
        elif e.type == pygame.MOUSEMOTION:
            _call(g.get('on_mouse_move'), pos=e.pos, rel=e.rel, buttons=e.buttons)
    clock.go()
    for a in list(animate.all):
        a.go()
    f = g.get('update')
    if f:
        f(1 / 60) if len(inspect.signature(f).parameters) else f()
    if g.get('draw'):
        g['draw']()
    pygame.display.flip()
    return True


_beat = pygame.time.Clock()
tick = lambda: _beat.tick(60)


def go():
    import sys
    while turn(vars(sys.modules['__main__'])):
        tick()
