"""The themed widgets."""
import tkinter as tk
from tkinter import Frame as _F, Label as _L, Button as _B, Checkbutton as _C, Radiobutton as _R, Scale as _S, Scrollbar, Spinbox as _Sp, LabelFrame as _LF, PanedWindow, OptionMenu as _O, _changed


class _T:
    def _set(self, opts):
        super()._set({**opts, 'themed': True})

    def state(self, s=None):
        if s:
            self.configure(state='normal' if '!disabled' in s else 'disabled' if 'disabled' in s else self.cget('state'))

    def instate(self, s, *a):
        return (self.cget('state') == 'disabled') == ('disabled' in s)


class Frame(_T, _F):
    pass


class Label(_T, _L):
    pass


class Button(_T, _B):
    pass


class Checkbutton(_T, _C):
    pass


class Radiobutton(_T, _R):
    pass


class Scale(_T, _S):
    def get(self):
        return float(self._v()._value)


class Spinbox(_T, _Sp):
    pass


class LabelFrame(_T, _LF):
    pass


Labelframe, Panedwindow = LabelFrame, PanedWindow


class Entry(_T, tk.Entry):
    pass


class OptionMenu(_O):
    def __init__(self, master, variable, default=None, *values, **k):
        if default is not None:
            variable.set(default)
        super().__init__(master, variable, *(values or (default,)), **k)


class Combobox(Entry):
    _type = 'combo'

    def current(self, i=None):
        v = [str(x) for x in self._opts.get('values', ())]
        if i is None:
            return v.index(self.get()) if self.get() in v else -1
        self._v().set(v[i])

    def set(self, v):
        self._v().set(v)

    def _used(self, v):
        self._v().set(v)
        self._fire('ComboboxSelected')

    def _tree(self):
        return {**super()._tree(), 'list': [str(x) for x in self._opts.get('values', ())]}


class Progressbar(_T, tk.Widget):
    _type = 'progress'

    def _v(self):
        v = self._opts.get('variable')
        return float(v.get()) if isinstance(v, tk.Variable) else float(self._opts.get('value', 0) or 0)

    def step(self, n=1.0):
        self.configure(value=(self._v() + n) % (float(self._opts.get('maximum', 100)) + 1e-9))

    def start(self, *a):
        self.configure(moving=True)

    def stop(self):
        self.configure(moving=False)

    def _tree(self):
        return {**super()._tree(), 'value': self._v() / float(self._opts.get('maximum', 100) or 100)}


class Separator(_T, tk.Widget):
    _type = 'line'


class Sizegrip(Separator):
    pass


class Notebook(_T, tk.Widget):
    _type = 'tabs'

    def __init__(self, *a, **k):
        self._names, self._now = {}, 0
        super().__init__(*a, **k)

    def add(self, child, text='', **k):
        self._names[child._id] = text
        child._place = child._place or {'how': 'pack', 'fill': 'both', 'expand': True}
        _changed()

    def select(self, i=None):
        pages = [k for k in self._kids if k._id in self._names]
        if i is None:
            return str(pages[self._now]) if pages else ''
        self._now = i if isinstance(i, int) else pages.index(i) if i in pages else 0
        _changed()

    def index(self, i):
        return self._now if i in ('current', self.select()) else len(self._names) if i == 'end' else i

    def tab(self, i, option=None, **k):
        return ''

    def tabs(self):
        return [str(k) for k in self._kids]

    def _used(self, v):
        self._now = int(v)
        self._fire('NotebookTabChanged')
        _changed()

    def _tree(self):
        return {**super()._tree(), 'list': [self._names.get(k._id, '') for k in self._kids], 'value': self._now}


class Treeview(_T, tk.Widget):
    _type = 'table'

    def __init__(self, *a, **k):
        self._rows, self._heads, self._sel, self._n, self._sizes = {}, {}, [], 0, {}
        super().__init__(*a, **k)

    def heading(self, col, text=None, **k):
        if text is not None:
            self._heads[str(col)] = text
            _changed()

    def column(self, col, width=None, **k):
        if width:
            self._sizes[str(col)] = width

    def insert(self, parent, index, iid=None, text='', values=(), **k):
        self._n += 1
        iid = str(iid) if iid is not None else 'I%03X' % self._n
        self._rows[iid] = {'text': str(text), 'values': list(values), 'parent': parent}
        _changed()
        return iid

    def delete(self, *ids):
        for i in ids:
            for x in i if isinstance(i, (list, tuple)) else [i]:
                self._rows.pop(x, None)
        self._sel = [s for s in self._sel if s in self._rows]
        _changed()

    def get_children(self, item=''):
        return tuple(k for k, r in self._rows.items() if r['parent'] == item)

    def item(self, i, option=None, **k):
        r = self._rows[i]
        if k:
            r.update({a: list(b) if a == 'values' else b for a, b in k.items()})
            _changed()
        return r[option] if option else {'text': r['text'], 'values': r['values'], 'image': '', 'open': 0, 'tags': ''}

    def set(self, i, col=None, value=None):
        cols = [str(c) for c in self._opts.get('columns', ())]
        if value is None:
            d = dict(zip(cols, self._rows[i]['values']))
            return d if col is None else d.get(col)
        self._rows[i]['values'][cols.index(str(col))] = value
        _changed()

    def selection(self):
        return tuple(self._sel)

    def selection_set(self, *i):
        self._sel = [x for y in i for x in (y if isinstance(y, (list, tuple)) else [y])]
        _changed()

    def focus(self, *a):
        return self._sel[0] if self._sel else ''

    def see(self, *a):
        pass

    yview = xview = tag_configure = move = see

    def _used(self, v):
        self._sel = [v]
        self._fire('TreeviewSelect')
        _changed()

    def _tree(self):
        cols = [str(c) for c in self._opts.get('columns', ())]
        tree = str(self._opts.get('show', 'tree headings'))
        heads = ([self._heads.get('#0', '')] if 'tree' in tree else []) + [str(self._heads.get(c, c)) for c in cols]
        return {**super()._tree(), 'heads': heads, 'rows': [[k, *([r['text']] if 'tree' in tree else []), *map(str, r['values'])] for k, r in list(self._rows.items())[:200]], 'value': self._sel}


class Style:
    _gn_hide = True

    def __init__(self, *a):
        pass

    def theme_use(self, name=None):
        return 'default'

    def theme_names(self):
        return ('default', 'clam', 'alt')

    def configure(self, *a, **k):
        pass

    map = layout = element_create = lookup = configure
