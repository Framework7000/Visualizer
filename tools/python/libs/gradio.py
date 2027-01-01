# needs: streamlit
"""Gradio for CodeNext: put words, numbers or pictures in, press the button, see what your function answers."""
from gn_engine import Ui
import streamlit as _st

__version__ = '4.44.0'


class _G:
    blocks, app, kept = [], None, {}


def _label(c, i, kind):
    return c.label if c.label is not None else kind if i is None else kind


class Component:
    _gn_hide = True
    kind, _n = 'type', 0

    def __init__(self, *a, label=None, value=None, visible=True, interactive=None, **k):
        Component._n += 1
        self.id, self.label, self.value, self.k, self.does, self.visible = 'g%d' % Component._n, label, value, k, {}, visible
        self._take(*a)
        self.start = self.value
        if _G.blocks:
            _G.blocks[-1].append(self)

    def _take(self, *a):
        if a and self.value is None:
            self.value = a[0]

    def _part(self, out=False):
        return {'id': self.id, 'type': self.kind, 'label': self.label or '', 'value': self.value}

    def _in(self):
        return self.value

    def _out(self, v):
        if isinstance(v, _Update):
            for a, b in v.items():
                setattr(self, a, b)
        else:
            self.value = v

    def _when(name):
        def f(self, fn=None, inputs=None, outputs=None, **k):
            self.does[name] = (fn, inputs, outputs)
            return self
        return f

    click, change, submit, input, select, then, success, blur, upload, release, clear = map(_when, ('click', 'change', 'submit', 'change', 'change', 'then', 'then', 'change', 'change', 'change', 'clear'))

    def update(self, **k):
        return _Update(k)


class _Update(dict):
    pass


def update(**k):
    return _Update(k)


class Textbox(Component):
    def __init__(self, value='', lines=1, placeholder=None, type='text', **k):
        self.lines, self.hint, self.secret = lines, placeholder, type == 'password'
        super().__init__(value=value, **k)

    def _part(self, out=False):
        return {**super()._part(), 'tall': self.lines > 1, 'hint': self.hint, 'secret': self.secret, 'value': '' if self.value is None else str(self.value)}


Text = TextArea = Textbox


class Number(Component):
    kind = 'number'

    def _part(self, out=False):
        return {**super()._part(), 'step': 'any', 'value': '' if self.value is None else self.value}

    def _in(self):
        return None if self.value in (None, '') else float(self.value) if float(self.value) != int(float(self.value)) else int(float(self.value))


class Slider(Component):
    kind = 'slide'

    def __init__(self, minimum=0, maximum=100, value=None, step=None, **k):
        self.lo, self.hi, self.step = minimum, maximum, step or (1 if isinstance(minimum, int) and isinstance(maximum, int) else 0.01)
        super().__init__(value=minimum if value is None else value, **k)

    def _part(self, out=False):
        return {**super()._part(), 'min': self.lo, 'max': self.hi, 'step': self.step}


class Checkbox(Component):
    kind = 'check'

    def _take(self, *a):
        self.value = bool(a[0]) if a else bool(self.value)


class _Choices(Component):
    def __init__(self, choices=(), value=None, multiselect=False, **k):
        self.names = [c[0] if isinstance(c, tuple) else str(c) for c in choices or ()]
        self.vals = [c[1] if isinstance(c, tuple) else c for c in choices or ()]
        self.many = multiselect or self.kind == 'many'
        super().__init__(value=value if value is not None else [] if self.many else None, **k)

    def _part(self, out=False):
        return {**super()._part(), 'type': 'many' if self.many else self.kind, 'list': self.names, 'across': True}

    def _in(self):
        one = lambda v: self.vals[self.names.index(v)] if v in self.names else v
        return [one(v) for v in self.value] if self.many else one(self.value)


class Radio(_Choices):
    kind = 'radio'


class Dropdown(_Choices):
    kind = 'select'


class CheckboxGroup(_Choices):
    kind = 'many'


class Button(Component):
    kind = 'button'

    def __init__(self, value='Run', variant='secondary', **k):
        self.main = variant == 'primary'
        super().__init__(value=value, **k)

    def _part(self, out=False):
        return {'id': self.id, 'type': 'button', 'label': str(self.value), 'main': self.main}


class ClearButton(Button):
    def __init__(self, components=(), value='Clear', **k):
        super().__init__(value=value, **k)
        cs = components if isinstance(components, (list, tuple)) else [components]
        self.click(lambda: [c.start for c in cs] if len(cs) != 1 else cs[0].start, None, list(cs))


class Markdown(Component):
    def _part(self, out=False):
        return {'id': self.id, 'type': 'words', 'text': str(self.value or '')}


class HTML(Markdown):
    def _part(self, out=False):
        return {**super()._part(), 'html': True}


class Label(Component):
    def _part(self, out=False):
        v = self.value
        if isinstance(v, dict):
            v = v.get('confidences') and {c['label']: c['confidence'] for c in v['confidences']} or v
            top = sorted(v.items(), key=lambda x: -x[1])[:self.k.get('num_top_classes') or 5]
            return {'id': self.id, 'type': 'box', 'line': True, 'kids': [{'id': 'h', 'type': 'head', 'level': 3, 'text': str(top[0][0])}] + [{'id': 'l%d' % i, 'type': 'progress', 'value': float(b), 'text': '%s  %d%%' % (a, round(b * 100))} for i, (a, b) in enumerate(top)]} if top else {'id': self.id, 'type': 'box', 'kids': []}
        return {'id': self.id, 'type': 'metric', 'label': self.label or 'Answer', 'text': '' if v is None else str(v)}


class JSON(Component):
    def _part(self, out=False):
        import json
        return {'id': self.id, 'type': 'code', 'text': '' if self.value is None else json.dumps(self.value, indent=2, default=str)}


class Code(JSON):
    def _part(self, out=False):
        return {'id': self.id, 'type': 'code', 'text': str(self.value or '')}


class Dataframe(Component):
    def _part(self, out=False):
        cols, rows = _st._rows(self.value if self.value is not None else [])
        return {'id': self.id, 'type': 'table', 'cols': self.k.get('headers') or cols[1:], 'rows': [r[1:] for r in rows]}


DataFrame = Dataframe


class Image(Component):
    def _part(self, out=False):
        if self.value is None or isinstance(self.value, dict) and not out:
            return {'id': self.id, 'type': 'file', 'label': self.label or 'Picture', 'value': self.value and self.value.get('name')}
        box = _st.Box([])
        box.image(self.value)
        return {**box.parts[-1], 'id': self.id}

    def _in(self):
        if not isinstance(self.value, dict):
            return self.value
        import base64
        import io
        from PIL import Image as P
        im = P.open(io.BytesIO(base64.b64decode(self.value['data']))).convert('RGB')
        if self.k.get('type', 'numpy') == 'pil':
            return im
        import numpy as np
        return np.array(im)


class Plot(Component):
    def _part(self, out=False):
        if self.value is None:
            return {'id': self.id, 'type': 'box', 'kids': []}
        box = _st.Box([])
        box.plotly_chart(self.value) if hasattr(self.value, '_gn_parts') else box.pyplot(self.value)
        return {**box.parts[-1], 'id': self.id}


class File(Component):
    def _part(self, out=False):
        return {'id': self.id, 'type': 'file', 'label': self.label or 'File', 'value': self.value and self.value.get('name')}

    def _in(self):
        if not self.value:
            return None
        import base64
        open(self.value['name'], 'wb').write(base64.b64decode(self.value['data']))
        return self.value['name']


class State(Component):
    def _part(self, out=False):
        return {'id': self.id, 'type': 'box', 'kids': []}


class Chatbot(Component):
    def _part(self, out=False):
        rows = []
        for m in self.value or []:
            rows += [(m['role'], m['content'])] if isinstance(m, dict) else [('user', m[0]), ('assistant', m[1])]
        return {'id': self.id, 'type': 'box', 'line': True, 'kids': [{'id': 'm%d' % i, 'type': 'message', 'who': w, 'kids': [{'id': 't', 'type': 'words', 'text': str(t)}]} for i, (w, t) in enumerate(rows) if t is not None]}


class Audio(Component):
    def _part(self, out=False):
        return {'id': self.id, 'type': 'note', 'kind': 'info', 'text': 'Sound works in the real Gradio.'}


Video = Audio
LoginButton = DuplicateButton = Button


class _Box:
    """Rows, columns, tabs: places that hold parts."""
    _gn_hide = True
    how = 'box'

    def __init__(self, *a, **k):
        self.a, self.k, self.parts = a, k, []
        if _G.blocks:
            _G.blocks[-1].append(self)

    def append(self, c):
        self.parts.append(c)

    def __enter__(self):
        _G.blocks.append(self)
        return self

    def __exit__(self, *e):
        _G.blocks.pop()
        return False

    def _part(self, out=False):
        kids = [p._part() for p in self.parts if getattr(p, 'visible', True)]
        if self.how == 'row':
            return {'id': str(id(self)), 'type': 'row', 'weights': [getattr(p, 'k', {}).get('scale') or 1 for p in self.parts if getattr(p, 'visible', True)], 'kids': [{'id': 'r%d' % i, 'type': 'box', 'kids': [k]} for i, k in enumerate(kids)]}
        if self.how == 'tabs':
            return {'id': str(id(self)), 'type': 'tabs', 'list': [p.name for p in self.parts], 'kids': kids}
        if self.how == 'fold':
            return {'id': str(id(self)), 'type': 'fold', 'label': str(self.a[0] if self.a else ''), 'open': self.k.get('open', True), 'kids': kids}
        return {'id': str(id(self)), 'type': 'box', 'line': self.how == 'group', 'kids': kids}

    @property
    def name(self):
        return str(self.a[0] if self.a else self.k.get('label', 'Tab'))


def _kind(n):
    return type(n.title(), (_Box,), {'how': n})


Row, Column, Group, Tabs, Accordion, Tab, Box = _kind('row'), _kind('column'), _kind('group'), _kind('tabs'), _kind('fold'), _kind('tab'), _kind('group')
TabItem = Tab


class Blocks(_Box):
    def __init__(self, title='Gradio', theme=None, css=None, **k):
        self.title = title
        super().__init__()

    def _all(self, box=None):
        for p in (box or self).parts:
            yield p
            if isinstance(p, _Box):
                yield from self._all(p)

    def load(self, fn=None, inputs=None, outputs=None, **k):
        self.first = (fn, inputs, outputs)

    def queue(self, *a, **k):
        return self

    def launch(self, *a, **k):
        _G.app = self
        print('* Running on local URL:  http://127.0.0.1:7860')
        if getattr(self, 'first', None):
            _call(self.first)
        Ui.show(lambda: {'kind': 'web', 'title': self.title, 'theme': 'gradio', 'parts': [p._part() for p in self.parts if getattr(p, 'visible', True)]}, self._on)
        Ui.again = False

    def _on(self, p):
        cs = {c.id: c for c in self._all() if isinstance(c, Component)}
        for a, b in (p.get('fields') or {}).items():
            if a in cs:
                cs[a].value = b
        c = cs.get(p.get('id'))
        if c is None:
            return
        if p['do'] == 'set':
            c.value = p.get('value')
            for n in ('change', 'submit'):
                if n in c.does:
                    _call(c.does[n])
        elif 'click' in c.does:
            _call(c.does['click'])
            if 'then' in c.does:
                _call(c.does['then'])
        Ui.dirty = True


def _call(what):
    fn, ins, outs = what
    ins = [] if ins is None else list(ins) if isinstance(ins, (list, tuple, set)) else [ins]
    outs = [] if outs is None else list(outs) if isinstance(outs, (list, tuple)) else [outs]
    got = fn(*[c._in() for c in ins]) if fn else [c._in() for c in ins]
    if hasattr(got, '__next__'):
        for got in got:
            _give(outs, got)
    else:
        _give(outs, got)


def _give(outs, got):
    if isinstance(got, dict) and outs and all(isinstance(k, Component) for k in got) and got:
        for c, v in got.items():
            c._out(v)
    elif len(outs) == 1:
        outs[0]._out(got)
    else:
        for c, v in zip(outs, got or ()):
            c._out(v)
    Ui.dirty = True


_SHORT = {'text': Textbox, 'textbox': Textbox, 'number': Number, 'checkbox': Checkbox, 'image': Image, 'label': Label, 'json': JSON, 'slider': Slider, 'file': File, 'dataframe': Dataframe, 'html': HTML, 'markdown': Markdown, 'plot': Plot, 'audio': Audio, 'code': Code}


def _make(x, name):
    many = list(x) if isinstance(x, (list, tuple)) else [] if x is None else [x]
    out = []
    for i, c in enumerate(many):
        c = _SHORT[c.lower()]() if isinstance(c, str) else c
        if c.label is None:
            c.label = name[i] if i < len(name) else 'output' if len(many) == 1 else 'output %d' % i
        out.append(c)
    return out


class Interface(Blocks):
    def __init__(self, fn, inputs=None, outputs=None, title=None, description=None, examples=None, live=False, article=None, **k):
        import inspect
        super().__init__(title=title or 'Gradio')
        kept, _G.blocks = _G.blocks, []
        try:
            names = [n.replace('_', ' ') for n in inspect.signature(fn).parameters]
        except (TypeError, ValueError):
            names = []
        self.ins, self.outs = _make(inputs, names), _make(outputs, ['output'] if not isinstance(outputs, (list, tuple)) else [])
        go, wipe = Button('Submit', variant='primary'), ClearButton(self.ins + self.outs)
        go.click(fn, self.ins, self.outs)
        if live:
            for c in self.ins:
                c.change(fn, self.ins, self.outs)
        a, b, row, keys = Column(), Column(), Row(), Row()
        keys.parts = [wipe, go]
        a.parts, b.parts, row.parts = self.ins + [keys], self.outs, [a, b]
        self.parts = ([Markdown('# ' + title)] if title else []) + ([Markdown(description)] if description else []) + [row]
        if examples:
            ex = Row()
            for e in examples[:4]:
                e = e if isinstance(e, (list, tuple)) else [e]
                x = Button(', '.join(map(str, e)))
                x.click((lambda e: lambda: e if len(e) > 1 else e[0])(list(e)), None, self.ins)
                ex.parts.append(x)
            self.parts.append(ex)
        if article:
            self.parts.append(Markdown(article))
        _G.blocks = kept


class ChatInterface(Blocks):
    def __init__(self, fn, title=None, description=None, examples=None, type='tuples', **k):
        super().__init__(title=title or 'Chat')
        kept, _G.blocks = _G.blocks, []
        talk, box = Chatbot(value=[]), Textbox(placeholder='Type a message', label='')
        pairs = []

        def say(m):
            past = pairs if type != 'messages' else [x for a, b in pairs for x in ({'role': 'user', 'content': a}, {'role': 'assistant', 'content': b})]
            a = fn(m, [list(p) for p in past] if type != 'messages' else past)
            if hasattr(a, '__next__'):
                for a in a:
                    pass
            pairs.append((m, a.get('content') if isinstance(a, dict) else a))
            return list(pairs), ''
        box.submit(say, box, [talk, box])
        go = Button('Send', variant='primary')
        go.click(say, box, [talk, box])
        self.parts = ([Markdown('# ' + title)] if title else []) + ([Markdown(description)] if description else []) + [talk, box]
        _G.blocks = kept


class TabbedInterface(Blocks):
    def __init__(self, interfaces, tab_names=None, title='Gradio', **k):
        super().__init__(title=title)
        t = Tabs()
        for i, f in enumerate(interfaces):
            x = Tab((tab_names or [])[i] if tab_names else 'Tab %d' % (i + 1))
            x.parts = f.parts
            t.parts.append(x)
        self.parts = [t]


class themes:
    Soft = Default = Base = Monochrome = Glass = staticmethod(lambda *a, **k: None)


class Progress:
    def __call__(self, *a, **k):
        pass

    def tqdm(self, it, *a, **k):
        return it


Warning = Info = lambda s, *a, **k: print(s)


class Error(Exception):
    pass


Request = object
