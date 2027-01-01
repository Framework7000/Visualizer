"""tkinter for CodeNext: the same windows, buttons and drawings, shown beside the code."""
import re
import sys
from gn_engine import Ui, Now, gn_sleep, gn_input

NO = FALSE = OFF = 0
YES = TRUE = ON = 1
N, S, W, E, NW, SW, NE, SE, NS, EW, NSEW, CENTER = 'n', 's', 'w', 'e', 'nw', 'sw', 'ne', 'se', 'ns', 'ew', 'nsew', 'center'
NONE, X, Y, BOTH = 'none', 'x', 'y', 'both'
LEFT, TOP, RIGHT, BOTTOM = 'left', 'top', 'right', 'bottom'
RAISED, SUNKEN, FLAT, RIDGE, GROOVE, SOLID = 'raised', 'sunken', 'flat', 'ridge', 'groove', 'solid'
HORIZONTAL, VERTICAL = 'horizontal', 'vertical'
NUMERIC, CHAR, WORD, BASELINE, INSIDE, OUTSIDE = 'numeric', 'char', 'word', 'baseline', 'inside', 'outside'
SEL, SEL_FIRST, SEL_LAST, END, INSERT, CURRENT, ANCHOR, ALL = 'sel', 'sel.first', 'sel.last', 'end', 'insert', 'current', 'anchor', 'all'
NORMAL, DISABLED, ACTIVE, HIDDEN = 'normal', 'disabled', 'active', 'hidden'
CASCADE, CHECKBUTTON, COMMAND, RADIOBUTTON, SEPARATOR = 'cascade', 'checkbutton', 'command', 'radiobutton', 'separator'
SINGLE, BROWSE, MULTIPLE, EXTENDED = 'single', 'browse', 'multiple', 'extended'
DOTBOX, UNDERLINE, PIESLICE, CHORD, ARC, FIRST, LAST, BUTT, PROJECTING, ROUND, BEVEL, MITER = 'dotbox', 'underline', 'pieslice', 'chord', 'arc', 'first', 'last', 'butt', 'projecting', 'round', 'bevel', 'miter'
MOVETO, SCROLL, UNITS, PAGES = 'moveto', 'scroll', 'units', 'pages'
TkVersion = TclVersion = 8.6
EXCEPTION = 8


class TclError(Exception):
    pass


class _All:
    windows, boxes, count, by, timers, keys, clip = [], [], 0, {}, [], False, ''


def _changed():
    Ui.dirty = True


def _plain(v):
    if isinstance(v, (str, int, float, bool)) or v is None:
        return v
    if isinstance(v, Variable):
        return v.get()
    if isinstance(v, PhotoImage):
        return v._data()
    if isinstance(v, (list, tuple)):
        return [_plain(x) for x in v]
    return str(v)


def _draw():
    tops = [w._tree() for w in _All.windows if w._alive and not w._hidden]
    first = next((w for w in _All.windows if w._alive), None)
    return {'kind': 'tk', 'title': first._title if first else '', 'windows': tops, 'boxes': list(_All.boxes), 'keys': _All.keys}


class Event:
    def __init__(self, **k):
        self.widget, self.x, self.y, self.x_root, self.y_root, self.char, self.keysym, self.keycode, self.num, self.delta, self.state, self.type = None, 0, 0, 0, 0, '', '', 0, 1, 0, 0, ''
        self.width = self.height = 0
        self.__dict__.update(k)

    def __repr__(self):
        return '<%s event %s>' % (self.type or 'some', self.keysym or 'x=%s y=%s' % (self.x, self.y))


_KEYS = {' ': 'space', '.': 'period', ',': 'comma', '-': 'minus', '+': 'plus', '/': 'slash', '*': 'asterisk', '=': 'equal', 'ArrowLeft': 'Left', 'ArrowRight': 'Right', 'ArrowUp': 'Up', 'ArrowDown': 'Down', 'Enter': 'Return', 'Backspace': 'BackSpace', 'Escape': 'Escape', 'Shift': 'Shift_L', 'Control': 'Control_L', 'Alt': 'Alt_L', 'PageUp': 'Prior', 'PageDown': 'Next'}


def _names(seq):
    """<Button-1> -> what we listen for."""
    s = seq.strip('<>')
    if not seq.startswith('<'):
        return ('key', seq if seq != ' ' else 'space')
    parts = [p for p in s.split('-') if p not in ('Any',)]
    last = parts[-1]
    if 'Motion' in parts or s.startswith('B1-Motion'):
        return ('drag', None) if any(p.startswith('B') and p[1:].isdigit() for p in parts) else ('move', None)
    if parts[0] in ('Button', 'ButtonPress') or s.isdigit():
        return ('click', int(last) if last.isdigit() else None)
    if parts[0] == 'Double':
        return ('double', None)
    if parts[0] == 'ButtonRelease':
        return ('release', None)
    if s in ('Enter', 'Leave', 'FocusIn', 'FocusOut', 'Configure', 'Map', 'Destroy', 'MouseWheel'):
        return (s, None)
    if s.startswith('<'):
        return (s.strip('<>'), None)
    if parts[0] in ('Key', 'KeyPress', 'KeyRelease'):
        return ('keyup' if parts[0] == 'KeyRelease' else 'key', last if len(parts) > 1 else None)
    return ('key', s if len(parts) == 1 else '-'.join(parts))


class Variable:
    _count = 0
    _default = ''

    def __init__(self, master=None, value=None, name=None):
        Variable._count += 1
        self._name = name or 'PY_VAR%d' % (Variable._count - 1)
        self._value = self._default if value is None else value
        self._seen = []

    def get(self):
        return self._value

    def set(self, value):
        self._value = value
        _changed()
        for f in list(self._seen):
            f(self._name, '', 'write')

    initialize = set

    def trace_add(self, mode, callback):
        if 'read' not in str(mode):
            self._seen.append(callback)
        return 'trace'

    def trace(self, mode, callback):
        return self.trace_add(mode, callback)

    trace_variable = trace

    def trace_remove(self, *a):
        self._seen.clear()

    def __str__(self):
        return self._name

    def __repr__(self):
        return '%s(%r)' % (type(self).__name__, self.get())


class StringVar(Variable):
    def get(self):
        return str(self._value)


class IntVar(Variable):
    _default = 0

    def get(self):
        try:
            return int(float(self._value))
        except (TypeError, ValueError):
            raise TclError('expected floating-point number but got "%s"' % self._value)


class DoubleVar(Variable):
    _default = 0.0

    def get(self):
        try:
            return float(self._value)
        except (TypeError, ValueError):
            raise TclError('expected floating-point number but got "%s"' % self._value)


class BooleanVar(Variable):
    _default = False

    def get(self):
        return self._value in (True, 1, '1', 'true', 'yes', 'on')


class Misc:
    _gn_hide = True
    _type = 'widget'
    _short = {'bg': 'background', 'fg': 'foreground', 'bd': 'borderwidth', 'vcmd': 'validatecommand'}

    def __init__(self, master=None, cnf=None, **kw):
        _All.count += 1
        self._id, self._kids, self._binds, self._place, self._alive, self._weights = _All.count, [], {}, None, True, {'r': {}, 'c': {}}
        self._opts = {}
        _All.by[self._id] = self
        if master is None and not isinstance(self, Wm):
            master = _default_root()
        self.master = master
        self.tk = self
        self._name = str(kw.pop('name', '')) or '!' + type(self).__name__.lower()
        if master is not None:
            master._kids.append(self)
        self.children = {}
        self.configure({**(cnf or {}), **kw})

    # options
    def _set(self, opts):
        for k, v in opts.items():
            self._opts[self._short.get(k.rstrip('_'), k.rstrip('_'))] = v

    def configure(self, cnf=None, **kw):
        if isinstance(cnf, str):
            return (cnf, cnf, cnf, '', self.cget(cnf))
        opts = {**(cnf or {}), **kw}
        if not opts:
            return {k: (k, k, k, '', v) for k, v in self._opts.items()}
        self._set(opts)
        _changed()

    config = configure

    def cget(self, key):
        return self._opts.get(self._short.get(key, key), '')

    def __getitem__(self, key):
        return self.cget(key)

    def __setitem__(self, key, value):
        self.configure({key: value})

    def keys(self):
        return list(self._opts)

    def __str__(self):
        return ('' if self.master is None or self.master.master is None and isinstance(self.master, Tk) else str(self.master)) + '.' + self._name

    def __repr__(self):
        return '<tkinter.%s object %s>' % (type(self).__name__, self)

    # picture
    def _tree(self):
        o = {k: _plain(v) for k, v in self._opts.items() if not callable(v) and k not in ('command', 'menu')}
        d = {'id': self._id, 'type': self._type, 'opts': o, 'text': self._text(), 'kids': [k._tree() for k in self._kids if k._alive and (k._place or k._type in ('tab', 'pane'))], 'weights': self._weights, 'hears': sorted({_names(s)[0] for s in self._binds})}
        if self._place:
            d['place'] = {k: _plain(v) if not isinstance(v, Misc) else v._id for k, v in self._place.items()}
        return d

    def _text(self):
        v = self._opts.get('textvariable')
        return str(v.get()) if isinstance(v, Variable) else str(self._opts.get('text', ''))

    # geometry
    def winfo_width(self):
        return int(self._opts.get('width') or 200)

    def winfo_height(self):
        return int(self._opts.get('height') or 200)

    winfo_reqwidth, winfo_reqheight = winfo_width, winfo_height

    def winfo_screenwidth(self):
        return 1280

    def winfo_screenheight(self):
        return 720

    def winfo_x(self):
        return 0

    winfo_y = winfo_rootx = winfo_rooty = winfo_pointerx = winfo_pointery = winfo_x

    def winfo_children(self):
        return [k for k in self._kids if k._alive]

    def winfo_exists(self):
        return int(self._alive)

    def winfo_ismapped(self):
        return int(self._place is not None)

    def winfo_toplevel(self):
        w = self
        while not isinstance(w, Wm):
            w = w.master
        return w

    def winfo_class(self):
        return type(self).__name__

    def rowconfigure(self, i, weight=0, **k):
        for j in i if isinstance(i, (list, tuple, range)) else [i]:
            self._weights['r'][str(j)] = weight
        _changed()

    def columnconfigure(self, i, weight=0, **k):
        for j in i if isinstance(i, (list, tuple, range)) else [i]:
            self._weights['c'][str(j)] = weight
        _changed()

    grid_rowconfigure, grid_columnconfigure = rowconfigure, columnconfigure

    def pack_propagate(self, *a):
        pass

    grid_propagate = propagate = pack_propagate

    def grid_size(self):
        g = [k._place for k in self._kids if k._place and k._place['how'] == 'grid']
        return (max([p['column'] + p.get('columnspan', 1) for p in g] or [0]), max([p['row'] + p.get('rowspan', 1) for p in g] or [0]))

    def grid_slaves(self, row=None, column=None):
        return [k for k in self._kids[::-1] if k._place and k._place['how'] == 'grid' and row in (None, k._place['row']) and column in (None, k._place['column'])]

    def pack_slaves(self):
        return [k for k in self._kids if k._place and k._place['how'] == 'pack']

    # events
    def bind(self, seq=None, func=None, add=None):
        if func is None:
            return list(self._binds)
        self._binds[seq] = self._binds.get(seq, []) + [func] if add in ('+', True) else [func]
        if _names(seq)[0] in ('key', 'keyup'):
            _All.keys = True
        _changed()
        return 'bind%d' % id(func)

    def bind_all(self, seq=None, func=None, add=None):
        return self.winfo_toplevel().bind(seq, func, add)

    def unbind(self, seq, funcid=None):
        self._binds.pop(seq, None)

    unbind_all = unbind

    def event_generate(self, seq, **k):
        self._fire(*_names(seq), Event(widget=self, **{a: b for a, b in k.items() if a in ('x', 'y', 'keysym')}))

    def _fire(self, kind, what=None, event=None, up=True):
        event = event or Event(widget=self)
        done, w = False, self
        while w is not None:
            for seq, fs in list(w._binds.items()):
                k, x = _names(seq)
                if k == kind and (x is None or x == what or (kind == 'key' and x in (event.keysym, event.char))):
                    done = True
                    for f in fs:
                        if f(event) == 'break':
                            return True
            w = w.master if up else None
        return done

    def focus_set(self):
        _All.focus = self

    focus = focus_force = focus_set

    def focus_get(self):
        return getattr(_All, 'focus', None)

    def after(self, ms, func=None, *args):
        if func is None:
            gn_sleep(ms / 1000)
            return None
        _All.count += 1
        _All.timers.append([Now.slept * 1000 + float(ms if ms != 'idle' else 0), _All.count, func, args])
        return 'after#%d' % _All.count

    def after_idle(self, func, *args):
        return self.after(0, func, *args)

    def after_cancel(self, name):
        _All.timers = [t for t in _All.timers if 'after#%d' % t[1] != name]

    def update(self):
        _changed()

    update_idletasks = update

    def mainloop(self, n=0):
        _wait(80)

    def quit(self):
        _All.timers.clear()

    def destroy(self):
        for k in list(self._kids):
            k.destroy()
        self._alive = False
        if self.master is not None and self in self.master._kids:
            self.master._kids.remove(self)
        _changed()

    def lift(self, *a):
        pass

    tkraise = lower = grab_set = grab_release = grab_set_global = bell = option_add = lift

    def lift(self, above=None):
        if self.master:
            self.master._kids.remove(self)
            self.master._kids.append(self)
            _changed()

    tkraise = lift

    def wait_window(self, *a):
        pass

    wait_variable = wait_visibility = wait_window

    def register(self, f):
        return f

    def clipboard_clear(self):
        _All.clip = ''

    def clipboard_append(self, s):
        _All.clip += s

    def clipboard_get(self):
        return _All.clip

    def nametowidget(self, name):
        return next((w for w in _All.by.values() if str(w) == str(name)), self)

    def call(self, *a):
        return ''

    eval = call


def _wait(most):
    """Time passes: what was planned with after() happens, as long as something is planned."""
    if getattr(Now, 'live', False):
        return  # the page keeps the time
    for _ in range(most):
        if not _All.timers or Now.full or not any(w._alive for w in _All.windows):
            break
        _All.timers.sort(key=lambda t: (t[0], t[1]))
        at, _, func, args = _All.timers.pop(0)
        gn_sleep(max(0, at / 1000 - Now.slept))
        func(*args)


def mainloop(n=0):
    _wait(80)


def _on(p):
    """Something the person did in the window."""
    do, w, v = p.get('do'), _All.by.get(p.get('id')), p.get('value')
    for k, x in (p.get('fields') or {}).items():  # words typed since the last click
        f = _All.by.get(int(k))
        if f is not None:
            f._typed(x)
    if do == 'box':
        _All.boxes.clear()
        _changed()
    elif do == 'close':
        top = w or next((x for x in _All.windows if x._alive), None)
        if top:
            f = top._proto.get('WM_DELETE_WINDOW')
            f() if f else top.destroy()
    elif do in ('key', 'keyup'):
        sym = _KEYS.get(v, v)
        (w or getattr(_All, 'focus', None) or next(x for x in _All.windows if x._alive))._fire(do, sym, Event(widget=w, keysym=sym, char=v if len(v) == 1 else '\r' if v == 'Enter' else '', keycode=ord(v[0]), type='KeyPress'))
    elif w is not None and w._alive:
        if do == 'use':
            w._used(v)
        elif do in ('click', 'double', 'release', 'drag', 'move'):
            x, y, num = (list(v) + [1])[:3]
            if hasattr(w, '_touch'):
                w._at = (x, y)
            e = Event(widget=w, x=x, y=y, x_root=x, y_root=y, num=num, type='ButtonPress')
            if not (hasattr(w, '_touch') and w._touch(do, num, e)):
                w._fire(do, num, e)
        else:
            w._fire(do, None, Event(widget=w, type=do))
    _wait(40)
    _changed()


def _default_root():
    for w in _All.windows:
        if w._alive and isinstance(w, Tk):
            return w
    return Tk()


class Wm:
    def _start(self):
        self._title, self._hidden, self._proto, self._size = 'tk', False, {}, None
        _All.windows.append(self)
        Ui.show(_draw, _on)

    def title(self, t=None):
        if t is None:
            return self._title
        self._title = str(t)
        _changed()

    def geometry(self, g=None):
        if g is None:
            return '%dx%d+0+0' % tuple(self._size or (200, 200))
        m = re.match(r'(\d+)x(\d+)', str(g))
        if m:
            self._size = [int(m[1]), int(m[2])]
            self._opts.update(width=self._size[0], height=self._size[1])
        _changed()

    def protocol(self, name=None, f=None):
        self._proto[name] = f

    def withdraw(self):
        self._hidden = True
        _changed()

    iconify = withdraw

    def deiconify(self):
        self._hidden = False
        _changed()

    def _nothing(self, *a, **k):
        return ''

    resizable = minsize = maxsize = iconbitmap = iconphoto = attributes = wm_attributes = overrideredirect = state = transient = aspect = focusmodel = positionfrom = sizefrom = tk_setPalette = _nothing
    wm_title, wm_geometry, wm_protocol, wm_resizable, wm_iconbitmap = title, geometry, protocol, _nothing, _nothing

    def _tree(self):
        d = super()._tree()
        d['title'] = self._title
        m = self._opts.get('menu')
        if isinstance(m, Menu):
            d['menu'] = m._tree()
        return d


class Tk(Wm, Misc):
    _type = 'window'

    def __init__(self, *a, **k):
        Misc.__init__(self, None, {}, name='')
        self._start()


class Toplevel(Wm, Misc):
    _type = 'window'

    def __init__(self, master=None, cnf=None, **kw):
        Misc.__init__(self, master or _default_root(), cnf, **kw)
        self._start()
        self._title = self.master.winfo_toplevel()._title
        self.master._kids.remove(self)
        self._parent = self.master

    def destroy(self):
        for k in list(self._kids):
            k.destroy()
        self._alive = False
        _changed()


class _Geometry:
    def _put(self, how, cnf, kw):
        p = {**(cnf or {}), **kw}
        box = p.pop('in_', p.pop('in', None))
        old = self._place if self._place and self._place.get('how') == how else {}
        if box is not None and box is not self.master:
            self.master._kids.remove(self)
            box._kids.append(self)
        elif not old and how == 'pack':  # the order of pack() decides
            self.master._kids.remove(self)
            self.master._kids.append(self)
        self._place = {**old, **p, 'how': how}
        _changed()

    def pack(self, cnf=None, **kw):
        if self.master and any(k._place and k._place['how'] == 'grid' for k in self.master._kids if k is not self):
            raise TclError('cannot use geometry manager pack inside %s which already has slaves managed by grid' % self.master)
        self._put('pack', cnf, kw)

    def grid(self, cnf=None, **kw):
        if self.master and any(k._place and k._place['how'] == 'pack' for k in self.master._kids if k is not self):
            raise TclError('cannot use geometry manager grid inside %s which already has slaves managed by pack' % self.master)
        kw = {**(cnf or {}), **kw}
        old = self._place if self._place and self._place['how'] == 'grid' else {}
        if 'row' not in kw and 'row' not in old:
            kw['row'] = self.master.grid_size()[1]
        if 'column' not in kw and 'column' not in old:
            kw['column'] = 0
        for k in ('row', 'column', 'rowspan', 'columnspan'):
            if k in kw:
                kw[k] = int(kw[k])
        self._put('grid', None, kw)

    def place(self, cnf=None, **kw):
        self._put('place', cnf, kw)

    pack_configure, grid_configure, place_configure = pack, grid, place

    def pack_forget(self):
        self._was, self._place = self._place, None
        _changed()

    grid_forget = place_forget = forget = pack_forget

    def grid_remove(self):
        self._was, self._place = self._place, None
        _changed()

    def _info(self):
        return {k: v for k, v in (self._place or {}).items() if k != 'how'}

    pack_info = grid_info = place_info = info = _info


class Widget(_Geometry, Misc):
    def _used(self, v):
        pass

    def _typed(self, v):
        pass


BaseWidget = Widget


class Frame(Widget):
    _type = 'frame'


class LabelFrame(Frame):
    _type = 'labelframe'


class PanedWindow(Frame):
    _type = 'paned'

    def add(self, child, **k):
        child.pack(side=LEFT if self._opts.get('orient', HORIZONTAL) == HORIZONTAL else TOP, fill=BOTH, expand=True)


class Label(Widget):
    _type = 'label'


class Message(Label):
    pass


class Button(Widget):
    _type = 'button'

    def invoke(self):
        if str(self._opts.get('state', NORMAL)) == DISABLED:
            return ''
        f = self._opts.get('command')
        return f() if callable(f) else ''

    def _used(self, v):
        self._fire('click', 1, Event(widget=self, num=1))
        self.invoke()
        self._fire('release', 1, Event(widget=self, num=1))

    def flash(self):
        pass


class Checkbutton(Button):
    _type = 'check'

    def __init__(self, master=None, cnf=None, **kw):
        self._own = IntVar()
        super().__init__(master, cnf, **kw)

    def _var(self):
        v = self._opts.get('variable')
        return v if isinstance(v, Variable) else self._own

    def _is(self):
        v, on = self._var(), self._opts.get('onvalue', 1)
        return str(v._value) == str(on) or (on == 1 and v._value is True)

    def select(self):
        self._var().set(self._opts.get('onvalue', 1))

    def deselect(self):
        self._var().set(self._opts.get('offvalue', 0))

    def toggle(self):
        self.deselect() if self._is() else self.select()

    def invoke(self):
        self.toggle()
        return Button.invoke(self)

    def _tree(self):
        return {**super()._tree(), 'value': self._is()}


class Radiobutton(Checkbutton):
    _type = 'radio'

    def _is(self):
        return str(self._var()._value) == str(self._opts.get('value', ''))

    def select(self):
        self._var().set(self._opts.get('value', ''))

    def invoke(self):
        self.select()
        return Button.invoke(self)


class _Typing:
    """Words somebody can type."""
    def _v(self):
        v = self._opts.get('textvariable')
        return v if isinstance(v, Variable) else self._own

    def get(self):
        return str(self._v()._value)

    def _index(self, i):
        n = len(self.get())
        return n if i in (END, INSERT) else max(0, min(n, int(i)))

    def insert(self, i, s):
        t, i = self.get(), self._index(i)
        self._v().set(t[:i] + str(s) + t[i:])

    def delete(self, a, b=None):
        t, a = self.get(), self._index(a)
        self._v().set(t[:a] + t[a + 1 if b is None else self._index(b):])

    def _typed(self, v):
        check = self._opts.get('validatecommand')
        if check and self._opts.get('validate') in ('key', 'all'):
            f, args = (check[0], check[1:]) if isinstance(check, (tuple, list)) else (check, ())
            if callable(f) and not f(*[{'%P': v, '%S': v[-1:], '%s': self.get(), '%d': '1'}.get(a, a) for a in args]):
                _changed()
                return
        if str(v) != self.get():
            self._v().set(v)
            self._fire('keyup', None, Event(widget=self, keysym=str(v)[-1:], char=str(v)[-1:]))

    def icursor(self, *a):
        pass

    select_range = selection_range = selection_clear = select_clear = xview = icursor

    def index(self, i):
        return self._index(i)

    def _tree(self):
        return {**super()._tree(), 'value': self.get()}


class Entry(_Typing, Widget):
    _type = 'entry'

    def __init__(self, master=None, cnf=None, **kw):
        self._own = StringVar()
        super().__init__(master, cnf, **kw)


class Spinbox(Entry):
    _type = 'spin'

    def _values(self):
        o = self._opts
        if o.get('values'):
            return [str(x) for x in o['values']]
        a, b, s = float(o.get('from', 0)), float(o.get('to', 10)), float(o.get('increment', 1))
        out = []
        while a <= b + 1e-9 and len(out) < 2000:
            out.append('%g' % a)
            a += s
        return out

    def __init__(self, master=None, cnf=None, **kw):
        super().__init__(master, cnf, **kw)
        if not self.get() and self._values():
            self._v()._value = self._values()[0]

    def _used(self, v):  # one step up or down
        vals, t = self._values(), self.get()
        i = vals.index(t) if t in vals else 0
        self._v().set(vals[max(0, min(len(vals) - 1, i + int(v)))])
        f = self._opts.get('command')
        if callable(f):
            f()


class Scale(Widget):
    _type = 'scale'

    def __init__(self, master=None, cnf=None, **kw):
        self._own = DoubleVar()
        super().__init__(master, cnf, **kw)
        if not isinstance(self._opts.get('variable'), Variable):
            self._own._value = float(self._opts.get('from', 0))

    def _v(self):
        v = self._opts.get('variable')
        return v if isinstance(v, Variable) else self._own

    def get(self):
        v, r = float(self._v()._value or 0), float(self._opts.get('resolution', 1) or 0)
        return v if r and r != int(r) else int(round(v)) if r else v

    def set(self, v):
        self._v().set(v)

    def _used(self, v):
        self._v().set(v)
        f = self._opts.get('command')
        if callable(f):
            f(str(self.get()))

    def _tree(self):
        return {**super()._tree(), 'value': self.get()}


class Listbox(Widget):
    _type = 'list'

    def __init__(self, master=None, cnf=None, **kw):
        self._rows, self._sel, self._looks = [], [], {}
        super().__init__(master, cnf, **kw)
        v = self._opts.get('listvariable')
        if isinstance(v, Variable):
            x = v._value
            self._rows = [str(i) for i in (x if isinstance(x, (list, tuple)) else str(x).split())]

    def _i(self, i):
        return len(self._rows) if i == END else self._sel[0] if i in (ACTIVE, ANCHOR) and self._sel else 0 if i in (ACTIVE, ANCHOR) else int(i)

    def insert(self, i, *rows):
        i = self._i(i)
        self._rows[i:i] = [str(r) for r in rows]
        _changed()

    def delete(self, a, b=None):
        a = self._i(a)
        b = a if b is None else min(self._i(b), len(self._rows) - 1)
        del self._rows[a:b + 1]
        self._sel = [s for s in self._sel if s < a]
        _changed()

    def get(self, a, b=None):
        if b is None:
            i = self._i(a)
            return self._rows[i] if 0 <= i < len(self._rows) else ''
        return tuple(self._rows[self._i(a):self._i(b) + 1])

    def size(self):
        return len(self._rows)

    def index(self, i):
        return self._i(i)

    def curselection(self):
        return tuple(self._sel)

    def selection_set(self, a, b=None):
        a = self._i(a)
        self._sel = sorted({*self._sel, *range(a, (a if b is None else min(self._i(b), len(self._rows) - 1)) + 1)})
        _changed()

    def selection_clear(self, a=0, b=None):
        self._sel = []
        _changed()

    select_set, select_clear = selection_set, selection_clear

    def selection_includes(self, i):
        return self._i(i) in self._sel

    def itemconfig(self, i, **k):
        self._looks[self._i(i)] = k
        _changed()

    itemconfigure = itemconfig

    def see(self, *a):
        pass

    activate = yview = xview = nearest = see

    def _used(self, v):
        many = str(self._opts.get('selectmode', BROWSE)) in (MULTIPLE, EXTENDED)
        self._sel = sorted(set(self._sel) ^ {int(v)}) if many else [int(v)]
        self._fire('ListboxSelect')
        _changed()

    def _touch(self, do, num, e):
        return False

    def _tree(self):
        return {**super()._tree(), 'list': self._rows[:200], 'value': self._sel, 'looks': self._looks}


class Text(Widget):
    _type = 'text'

    def __init__(self, master=None, cnf=None, **kw):
        self._t, self._tags, self._tagged = '', {}, []
        super().__init__(master, cnf, **kw)

    def _i(self, i):
        i = str(i)
        t = self._t
        m = re.match(r'(.*?)\s*([+-])\s*(\d+)\s*(c|l|i)\w*$', i)
        if m:
            return max(0, min(len(t), self._i(m[1]) + (1 if m[2] == '+' else -1) * int(m[3])))
        if i in (END, 'end-1c', INSERT):
            return len(t)
        a, _, b = i.partition('.')
        lines = t.split('\n')
        row = max(1, int(a))
        if row > len(lines):
            return len(t)
        at = sum(len(x) + 1 for x in lines[:row - 1])
        return at + (len(lines[row - 1]) if b == 'end' else min(len(lines[row - 1]), int(b or 0)))

    def insert(self, i, s, *tags):
        at, s = self._i(i), str(s)
        self._t = self._t[:at] + s + self._t[at:]
        for t in tags:
            for x in t if isinstance(t, (list, tuple)) else [t]:
                self._tagged.append([x, at, at + len(s)])
        _changed()

    def get(self, a='1.0', b=None):
        i = self._i(a)
        if b is None:
            return self._t[i:i + 1]
        return self._t[i:self._i(b)] + ('\n' if str(b) == END else '')

    def delete(self, a, b=None):
        i = self._i(a)
        j = i + 1 if b is None else self._i(b)
        self._t = self._t[:i] + self._t[j:]
        if not self._t:
            self._tagged = []
        _changed()

    def replace(self, a, b, s):
        self.delete(a, b)
        self.insert(a, s)

    def tag_add(self, name, a, b=None):
        self._tagged.append([name, self._i(a), self._i(b) if b else self._i(a) + 1])
        _changed()

    def tag_config(self, name, **k):
        self._tags.setdefault(name, {}).update({self._short.get(a, a): _plain(v) for a, v in k.items()})
        _changed()

    tag_configure = tag_config

    def tag_remove(self, name, *a):
        self._tagged = [t for t in self._tagged if t[0] != name]
        _changed()

    tag_delete = tag_remove

    def search(self, what, start, stopindex=None, **k):
        n = self._t.find(what, self._i(start), self._i(stopindex) if stopindex else None)
        if n < 0:
            return ''
        return self.index_of(n)

    def index_of(self, n):
        head = self._t[:n]
        return '%d.%d' % (head.count('\n') + 1, n - (head.rfind('\n') + 1))

    def index(self, i):
        return self.index_of(self._i(i))

    def see(self, *a):
        pass

    yview = xview = mark_set = edit_undo = edit_redo = edit_reset = edit_modified = see

    def _typed(self, v):
        if v != self._t:
            self._t = v
            self._fire('keyup', None, Event(widget=self, char=v[-1:], keysym=v[-1:]))

    def window_create(self, i, window=None, **k):
        if window:
            window.pack()

    def _tree(self):
        return {**super()._tree(), 'value': self._t, 'tags': self._tags, 'tagged': self._tagged[-80:]}


class Scrollbar(Widget):
    _type = 'scrollbar'

    def set(self, *a):
        pass

    def get(self):
        return (0.0, 1.0)

    activate = set


class PhotoImage:
    _gn_hide = True
    _n = 0

    def __init__(self, name=None, cnf=None, master=None, file=None, data=None, width=0, height=0, format=None, **k):
        PhotoImage._n += 1
        self.name, self._w, self._h, self._px, self._png = 'pyimage%d' % PhotoImage._n, width, height, {}, None
        if file:
            import base64
            try:
                self._png = base64.b64encode(open(file, 'rb').read()).decode()
            except OSError:
                raise TclError('couldn\'t open "%s": no such file or directory' % file)
        elif data:
            self._png = data if isinstance(data, str) else __import__('base64').b64encode(data).decode()

    def put(self, data, to=(0, 0)):
        rows = [r.split() for r in re.findall(r'\{([^}]*)\}', data)] if isinstance(data, str) and '{' in data else [[data]] if isinstance(data, str) else data
        x0, y0 = to[0], to[1]
        if len(to) == 4 and len(rows) == 1 and len(rows[0]) == 1:
            for y in range(to[1], to[3]):
                for x in range(to[0], to[2]):
                    self._px[x, y] = rows[0][0]
        for j, r in enumerate(rows):
            for i, c in enumerate(r):
                self._px[x0 + i, y0 + j] = c
        _changed()

    def width(self):
        return self._w

    def height(self):
        return self._h

    def subsample(self, *a):
        return self

    zoom = copy = subsample

    def _data(self):
        if self._px:
            rows = {}
            for (x, y), c in self._px.items():
                rows.setdefault(c, []).append('M%d %dh1v1h-1z' % (x, y))
            return {'svg': ''.join('<path fill="%s" d="%s"/>' % (c, ''.join(d)) for c, d in rows.items()), 'w': self._w, 'h': self._h}
        return {'png': self._png, 'w': self._w, 'h': self._h}

    def __str__(self):
        return self.name


BitmapImage = PhotoImage


class Canvas(Widget):
    _type = 'canvas'

    def __init__(self, master=None, cnf=None, **kw):
        self._items, self._next, self._tagbinds, self._at = {}, 0, {}, (0, 0)
        super().__init__(master, cnf, **kw)

    def _make(self, kind, args, kw):
        flat = []

        def go(x):
            for v in x:
                go(v) if isinstance(v, (list, tuple)) else flat.append(float(v))
        go(args)
        self._next += 1
        tags = kw.pop('tags', kw.pop('tag', ()))
        self._items[self._next] = {'id': self._next, 'type': kind, 'at': flat, 'tags': list(tags.split() if isinstance(tags, str) else tags), **kw}
        _changed()
        return self._next

    def create_line(self, *a, **k):
        return self._make('line', a, k)

    def create_rectangle(self, *a, **k):
        return self._make('rect', a, k)

    def create_oval(self, *a, **k):
        return self._make('oval', a, k)

    def create_polygon(self, *a, **k):
        return self._make('polygon', a, k)

    def create_text(self, *a, **k):
        return self._make('words', a, k)

    def create_arc(self, *a, **k):
        return self._make('arc', a, k)

    def create_image(self, *a, **k):
        return self._make('image', a, k)

    def create_window(self, *a, window=None, **k):
        if window is not None:
            window.place(x=a[0] if not isinstance(a[0], (list, tuple)) else a[0][0], y=a[1] if len(a) > 1 else a[0][1], anchor=k.get('anchor', CENTER), in_=self)
        return self._make('window', a, k)

    def find_withtag(self, t):
        if t == ALL:
            return tuple(self._items)
        if t == CURRENT:
            hit = self._hit(*self._at)
            return (hit,) if hit else ()
        if isinstance(t, int) or str(t).isdigit():
            return (int(t),) if int(t) in self._items else ()
        return tuple(i for i, x in self._items.items() if t in x['tags'])

    def find_all(self):
        return tuple(self._items)

    def coords(self, t, *new):
        ids = self.find_withtag(t)
        if not ids:
            return []
        if not new:
            return list(self._items[ids[0]]['at'])
        flat = [float(v) for x in new for v in (x if isinstance(x, (list, tuple)) else [x])]
        self._items[ids[0]]['at'] = flat
        _changed()

    def move(self, t, dx, dy):
        for i in self.find_withtag(t):
            self._items[i]['at'] = [v + (dx if n % 2 == 0 else dy) for n, v in enumerate(self._items[i]['at'])]
        _changed()

    def moveto(self, t, x='', y=''):
        b = self.bbox(t)
        if b:
            self.move(t, float(x) - b[0] if x != '' else 0, float(y) - b[1] if y != '' else 0)

    def scale(self, t, ox, oy, sx, sy):
        for i in self.find_withtag(t):
            self._items[i]['at'] = [(v - ox) * sx + ox if n % 2 == 0 else (v - oy) * sy + oy for n, v in enumerate(self._items[i]['at'])]
        _changed()

    def delete(self, *ts):
        for t in ts:
            for i in self.find_withtag(t):
                self._items.pop(i, None)
        _changed()

    def itemconfig(self, t, cnf=None, **k):
        for i in self.find_withtag(t):
            self._items[i].update({**(cnf or {}), **k})
            if isinstance(self._items[i]['tags'], str):
                self._items[i]['tags'] = self._items[i]['tags'].split()
        _changed()

    itemconfigure = itemconfig

    def itemcget(self, t, key):
        ids = self.find_withtag(t)
        return self._items[ids[0]].get(key, '') if ids else ''

    def type(self, t):
        ids = self.find_withtag(t)
        return {'rect': 'rectangle', 'words': 'text'}.get(self._items[ids[0]]['type'], self._items[ids[0]]['type']) if ids else None

    def gettags(self, t):
        ids = self.find_withtag(t)
        return tuple(self._items[ids[0]]['tags']) if ids else ()

    def addtag_withtag(self, tag, t):
        for i in self.find_withtag(t):
            self._items[i]['tags'].append(tag)

    def dtag(self, t, tag=None):
        for i in self.find_withtag(t):
            self._items[i]['tags'] = [x for x in self._items[i]['tags'] if x != (tag or t)]

    def _box(self, i):
        x = self._items[i]
        a = x['at']
        xs, ys = a[::2], a[1::2]
        if x['type'] == 'words':
            s = str(x.get('text', ''))
            size = abs(_font(x.get('font'))[1])
            w, h = max(map(len, s.split('\n'))) * size * 0.6, size * 1.5 * (s.count('\n') + 1)
            return [a[0] - w / 2, a[1] - h / 2, a[0] + w / 2, a[1] + h / 2]
        if x['type'] == 'image':
            p = x.get('image')
            w, h = (p._w or 32, p._h or 32) if isinstance(p, PhotoImage) else (32, 32)
            return [a[0] - w / 2, a[1] - h / 2, a[0] + w / 2, a[1] + h / 2]
        return [min(xs), min(ys), max(xs), max(ys)]

    def bbox(self, *ts):
        b = [self._box(i) for t in (ts or (ALL,)) for i in self.find_withtag(t)]
        return tuple(int(v) for v in (min(x[0] for x in b), min(x[1] for x in b), max(x[2] for x in b), max(x[3] for x in b))) if b else None

    def find_overlapping(self, x1, y1, x2, y2):
        return tuple(i for i in self._items for b in [self._box(i)] if b[0] <= x2 and b[2] >= x1 and b[1] <= y2 and b[3] >= y1)

    def find_enclosed(self, x1, y1, x2, y2):
        return tuple(i for i in self._items for b in [self._box(i)] if b[0] >= x1 and b[2] <= x2 and b[1] >= y1 and b[3] <= y2)

    def find_closest(self, x, y, *a):
        if not self._items:
            return ()
        return (min(reversed(self._items), key=lambda i: sum(max(lo - v, 0, v - hi) for v, lo, hi in ((x, self._box(i)[0], self._box(i)[2]), (y, self._box(i)[1], self._box(i)[3])))),)

    def _hit(self, x, y):
        got = self.find_overlapping(x, y, x, y)
        return got[-1] if got else None

    def tag_bind(self, t, seq=None, func=None, add=None):
        self._tagbinds.setdefault(str(t), []).append((_names(seq), func))
        _changed()

    def tag_raise(self, t, above=None):
        for i in self.find_withtag(t):
            self._items[i] = self._items.pop(i)
        _changed()

    def tag_lower(self, t, below=None):
        ids = self.find_withtag(t)
        self._items = {**{i: self._items[i] for i in ids}, **{i: v for i, v in self._items.items() if i not in ids}}
        _changed()

    lift = tkraise = tag_raise

    def canvasx(self, x, *a):
        return float(x)

    canvasy = canvasx

    def xview(self, *a):
        pass

    yview = xview_moveto = yview_moveto = xview_scroll = yview_scroll = focus = postscript = scan_mark = scan_dragto = xview

    def _touch(self, do, num, e):
        hit = self._hit(e.x, e.y)
        if hit:
            for t, binds in self._tagbinds.items():
                if t == str(hit) or t in self._items[hit]['tags'] or t == ALL:
                    for (kind, x), f in binds:
                        if kind == do and x in (None, num):
                            f(e)
                            return not self._binds
        return False

    def winfo_width(self):
        return int(float(self._opts.get('width', 378)))

    def winfo_height(self):
        return int(float(self._opts.get('height', 265)))

    winfo_reqwidth, winfo_reqheight = winfo_width, winfo_height

    def _tree(self):
        items = [{k: _plain(v) for k, v in x.items() if k != 'tags'} for x in self._items.values() if x.get('state') != HIDDEN]
        hears = sorted({_names(s)[0] for s in self._binds} | {k[0] for b in self._tagbinds.values() for k, _ in b})
        return {**super()._tree(), 'items': items[-900:], 'hears': hears}


class Menu(Misc):
    _type = 'menu'

    def __init__(self, master=None, cnf=None, **kw):
        self._rows = []
        super().__init__(master, cnf, **kw)

    def add(self, kind, **k):
        self._rows.append({'kind': kind, **k})
        _changed()

    def add_command(self, **k):
        self.add('command', **k)

    def add_cascade(self, **k):
        self.add('cascade', **k)

    def add_separator(self, **k):
        self.add('separator', **k)

    def add_checkbutton(self, **k):
        self.add('command', **k)

    add_radiobutton = add_checkbutton

    def delete(self, a, b=None):
        self._rows = []

    def entryconfig(self, i, **k):
        for n, r in enumerate(self._rows):
            if i in (n, r.get('label')):
                r.update(k)
        _changed()

    entryconfigure = entryconfig

    def post(self, *a):
        pass

    tk_popup = post

    def _used(self, v):
        r = self._rows[int(v)]
        var = r.get('variable')
        if isinstance(var, Variable):
            var.set(r.get('value', not var.get()))
        if callable(r.get('command')):
            r['command']()

    def _tree(self):
        return {'id': self._id, 'rows': [{'kind': r['kind'], 'label': str(r.get('label', '')), **({'menu': r['menu']._tree()} if isinstance(r.get('menu'), Menu) else {})} for r in self._rows]}


class Menubutton(Button):
    pass


class OptionMenu(Widget):
    _type = 'choose'

    def __init__(self, master, variable, value, *values, command=None, **kw):
        super().__init__(master, {}, variable=variable, command=command)
        self._list = [value, *values]
        self._menu = Menu(self)

    def __getitem__(self, k):
        return self._menu if k == 'menu' else super().__getitem__(k)

    def _used(self, v):
        self._opts['variable'].set(v)
        if callable(self._opts.get('command')):
            self._opts['command'](v)

    def _tree(self):
        return {**super()._tree(), 'list': [str(x) for x in self._list], 'value': str(self._opts['variable'].get())}


def _font(f):
    """('Arial', 14, 'bold') or 'Arial 14 bold' -> name, size, is it bold."""
    if isinstance(f, str):
        m = re.match(r'\{?([A-Za-z ]*?)\}?\s*(-?\d+)?\s*([a-z ]*)$', f)
        return (m[1] or 'Arial', int(m[2] or 10), m[3] or '') if m else ('Arial', 10, '')
    if isinstance(f, (tuple, list)):
        return (str(f[0]), int(f[1]) if len(f) > 1 else 10, ' '.join(map(str, f[2:])))
    if hasattr(f, 'actual'):
        a = f.actual()
        return (a['family'], a['size'], a['weight'])
    return ('Arial', 10, '')


def _box_say(icon):
    def say(title=None, message=None, **k):
        _All.boxes.append({'title': str(title or ''), 'text': str(message or ''), 'icon': icon})
        if Ui.draw is None:
            Ui.show(_draw, _on)
        _changed()
        return 'ok'
    return say


def _box_ask(kind):
    def ask(title=None, message=None, **k):
        a = gn_input('%s %s (%s) ' % (title or '', message or '', 'ok or cancel' if kind == 'ok' else 'yes or no')).strip().lower()
        ok = a[:1] in ('y', 'o', 't', '1')
        return ('yes' if ok else 'no') if kind == 'question' else ok
    return ask


def image_names():
    return ()


def NoDefaultRoot():
    pass


__all__ = [n for n in dir() if not n.startswith('_') and n not in ('re', 'sys', 'Ui', 'Now', 'gn_sleep', 'gn_input')]
from . import messagebox, simpledialog, filedialog, colorchooser, font, constants, scrolledtext, ttk  # noqa: E402,F401
