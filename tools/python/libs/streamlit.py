"""Streamlit for CodeNext: the app appears beside the code and runs again after every click, like the real one."""
import functools
import hashlib
import json as _json
import sys
_map = map
from gn_engine import Ui, gn_sleep

__version__ = '1.40.0'


class _S:
    values, clicked, root, page, forms, state, seen = {}, None, None, {}, {}, None, {}


class _Stop(SystemExit):
    pass


class _State(dict):
    _gn_hide = True

    def __repr__(self):
        return repr(dict(self))

    def __getattr__(self, k):
        try:
            return self[k]
        except KeyError:
            raise AttributeError('st.session_state has no attribute "%s". Did you forget to initialize it?' % k)

    def __setattr__(self, k, v):
        self[k] = v

    def __setitem__(self, k, v):
        super().__setitem__(k, v)
        _S.values[k] = v

    def __delattr__(self, k):
        self.pop(k, None)


def _gn_reset():
    _S.values, _S.clicked, _S.forms, _S.seen = {}, None, {}, {}
    session_state.clear()
    _fresh()
    Ui.show(_draw, _on, again=True)
    Ui.fresh = _clean


def _fresh():
    _S.root, _S.page, _S.seen = Box([]), {'title': 'Streamlit app', 'layout': 'centered'}, {}
    global sidebar
    side = {'id': 'side', 'type': 'side', 'kids': []}
    _S.root.parts.append(side)
    sidebar = Box(side['kids'])


def _clean():
    _S.clicked, _S.calls = None, {}
    _fresh()


def _draw():
    return {'kind': 'web', 'title': _S.page['title'], 'theme': 'streamlit', 'wide': _S.page.get('layout') == 'wide', 'parts': [p for p in _S.root.parts if p['type'] != 'side' or p['kids']]}


def _on(p):
    k, do = p.get('id'), p.get('do')
    for a, b in (p.get('fields') or {}).items():
        _S.values[a] = b
    _S.clicked = None
    if do == 'click':
        _S.clicked = k
    elif do == 'set':
        _S.values[k] = p.get('value')
        if k in _S.keys:
            dict.__setitem__(session_state, k, p.get('value'))
    call = _S.calls.get(k)
    for a, b in (p.get('fields') or {}).items():
        if a in _S.keys:
            dict.__setitem__(session_state, a, b)
    if call:
        f, args, kwargs = call
        f(*(args or ()), **(kwargs or {}))
    _fresh()
    _S.calls = {}


_S.calls, _S.keys = {}, set()


def _num(v):
    return v.item() if hasattr(v, 'item') and getattr(v, 'shape', ()) == () else v


def _words(args):
    return ' '.join(a if isinstance(a, str) else _json.dumps(a, default=str, indent=2) if isinstance(a, (dict, list)) else str(a) for a in args)


def _cell(x):
    x = _num(x)
    return ('%.4g' % x) if isinstance(x, float) else x if isinstance(x, (int, str, bool)) or x is None else str(x)


def _rows(data):
    """Anything table-like -> columns, rows."""
    if hasattr(data, 'to_frame') and not hasattr(data, 'columns'):
        data = data.to_frame()
    if hasattr(data, 'data') and hasattr(getattr(data, 'data'), 'columns'):  # a styled table
        data = data.data
    if hasattr(data, 'columns') and hasattr(data, 'index'):
        d = data.head(200)
        return [''] + [str(c) for c in d.columns], [[str(i)] + [_cell(v) for v in r] for i, r in zip(d.index, d.values.tolist())]
    if hasattr(data, 'tolist'):
        data = data.tolist()
    if isinstance(data, dict):
        cols = {k: (list(v) if isinstance(v, (list, tuple)) or hasattr(v, 'tolist') else [v]) for k, v in data.items()}
        n = max(_map(len, cols.values()), default=0)
        return [''] + list(_map(str, cols)), [[str(i)] + [_cell(v[i]) if i < len(v) else '' for v in cols.values()] for i in range(min(n, 200))]
    rows = list(data)
    if rows and isinstance(rows[0], dict):
        cols = list(rows[0])
        return [''] + list(_map(str, cols)), [[str(i)] + [_cell(r.get(c, '')) for c in cols] for i, r in enumerate(rows[:200])]
    rows = [r if isinstance(r, (list, tuple)) else [r] for r in rows]
    return [''] + [str(i) for i in range(max(_map(len, rows), default=0))], [[str(i)] + [_cell(v) for v in r] for i, r in enumerate(rows[:200])]


class _Column:
    def __init__(self, kind, label=None, **k):
        self.kind, self.label, self.k = kind, label, k


class column_config:
    _gn_hide = True


for _n in 'Column TextColumn NumberColumn CheckboxColumn SelectboxColumn DateColumn ProgressColumn LineChartColumn BarChartColumn ImageColumn LinkColumn ListColumn'.split():
    setattr(column_config, _n, staticmethod(functools.partial(_Column, _n)))


class Box:
    """A place on the page: the page itself, a column, a tab, the sidebar."""
    _gn_hide = True

    def __init__(self, parts, part=None):
        self.parts, self.part = parts, part

    def __enter__(self):
        _stack.append(self)
        return self

    def __exit__(self, *e):
        _stack.pop()
        return False

    def _here(self):
        return _stack[-1].parts if self is _S.root and _stack else self.parts

    def _add(self, type, **k):
        where = self._here()
        part = {'id': '%s-%d' % (type, sum(1 for _ in where) + id(where) % 997 * 1000), 'type': type, **k}
        where.append(part)
        Ui.dirty = True
        return Box(part.get('kids', []), part)

    # ---- words
    def title(self, body, anchor=None, **k):
        return self._add('head', level=1, text=str(body))

    def header(self, body, divider=None, **k):
        return self._add('head', level=2, text=str(body), line=bool(divider))

    def subheader(self, body, divider=None, **k):
        return self._add('head', level=3, text=str(body), line=bool(divider))

    def markdown(self, body, unsafe_allow_html=False, **k):
        return self._add('words', text=str(body), html=unsafe_allow_html)

    def html(self, body, **k):
        return self._add('words', text=str(body), html=True)

    def text(self, body, **k):
        return self._add('mono', text=str(body))

    def caption(self, body, **k):
        return self._add('words', text=str(body), small=True)

    def code(self, body, language='python', **k):
        return self._add('code', text=str(body))

    def latex(self, body, **k):
        return self._add('latex', text=str(getattr(body, '_repr_latex_', lambda: body)()).strip('$'))

    def divider(self):
        return self._add('line')

    def write(self, *args, **k):
        for a in args:
            n = type(a).__name__
            if hasattr(a, 'columns') and hasattr(a, 'index') or n in ('Series', 'ndarray', 'Styler'):
                self.dataframe(a)
            elif n == 'Figure' and hasattr(a, 'savefig'):
                self.pyplot(a)
            elif n == 'Figure' and hasattr(a, '_gn_parts'):
                self.plotly_chart(a)
            elif isinstance(a, (dict, list)):
                self.json(a)
            elif isinstance(a, BaseException):
                self.exception(a)
            elif hasattr(a, '__next__'):
                self.write_stream(a)
            else:
                self.markdown(a if isinstance(a, str) else str(a))

    def write_stream(self, stream):
        box, text = self.empty(), ''
        for piece in stream() if callable(stream) else stream:
            text += str(piece)
            box.markdown(text)
        return text

    def json(self, body, expanded=True, **k):
        return self._add('code', text=body if isinstance(body, str) else _json.dumps(body, indent=2, default=str))

    # ---- messages
    def _note(kind):
        def note(self, body, icon=None, **k):
            return self._add('note', kind=kind, text=str(body))
        return note

    success, info, warning, error = _note('good'), _note('info'), _note('warn'), _note('bad')

    def exception(self, e):
        return self._add('note', kind='bad', text='%s: %s' % (type(e).__name__, e))

    def toast(self, body, icon=None, **k):
        return self._add('note', kind='info', text=str(body))

    def balloons(self):
        return self._add('party', kind='balloons')

    def snow(self):
        return self._add('party', kind='snow')

    def metric(self, label, value, delta=None, delta_color='normal', **k):
        d = None if delta is None else str(_cell(delta))
        return self._add('metric', label=str(label), text=str(_cell(value)), delta=d, up=None if d is None or delta_color == 'off' else (not d.startswith('-')) == (delta_color == 'normal'), down=bool(d and d.startswith('-')))

    # ---- things to use
    def _key(self, type, label, key):
        if key is not None:
            _S.keys.add(str(key))
            return str(key)
        base = hashlib.md5(('%s|%s' % (type, label)).encode()).hexdigest()[:10]
        n = _S.seen[base] = _S.seen.get(base, 0) + 1
        if n > 1:
            raise Exception('There are two %s elements with the same label "%s". Give each one its own key=...' % (type, label))
        return base

    def _ask(self, type, label, key, default, on_change=None, args=None, kwargs=None, **more):
        k = self._key(type, label, key)
        if k in _S.keys and k in session_state:
            _S.values[k] = dict.__getitem__(session_state, k)
        elif k not in _S.values:
            _S.values[k] = default
        if k in _S.keys:
            dict.__setitem__(session_state, k, _S.values[k])
        if on_change:
            _S.calls[k] = (on_change, args, kwargs)
        self._add(type, label=str(label), value=more.pop('show', lambda v: v)(_S.values[k]), **more)
        self._here()[-1]['id'] = k
        return _S.values[k]

    def button(self, label, key=None, help=None, on_click=None, args=None, kwargs=None, type='secondary', disabled=False, **k):
        id = self._key('button', label, key)
        if on_click:
            _S.calls[id] = (on_click, args, kwargs)
        self._add('button', label=str(label), main=type == 'primary', off=disabled)
        self._here()[-1]['id'] = id
        return _S.clicked == id

    def form_submit_button(self, label='Submit', **k):
        k.pop('key', None)
        form = next((b.part['name'] for b in reversed(_stack) if b.part and b.part['type'] == 'form'), '')
        got = self.button(label, key=None if not form else 'form-%s-%s' % (form, label), **k)
        self._here()[-1]['send'] = True
        return got

    def download_button(self, label, data=None, file_name='file.txt', mime=None, **k):
        self._add('download', label=str(label), name=file_name, text=data if isinstance(data, str) else '')
        return False

    def link_button(self, label, url, **k):
        return self._add('words', text='[%s](%s)' % (label, url))

    def checkbox(self, label, value=False, key=None, **k):
        return bool(self._ask('check', label, key, value, **_calls(k)))

    def toggle(self, label, value=False, key=None, **k):
        return bool(self._ask('check', label, key, value, switch=True, **_calls(k)))

    def radio(self, label, options, index=0, format_func=str, key=None, horizontal=False, **k):
        return self._pick('radio', label, options, index, format_func, key, k, across=horizontal)

    def selectbox(self, label, options, index=0, format_func=str, key=None, **k):
        return self._pick('select', label, options, index, format_func, key, k)

    def pills(self, label, options, selection_mode='single', default=None, format_func=str, key=None, **k):
        return self._pick('radio', label, options, None if default is None else list(options).index(default), format_func, key, k, across=True)

    segmented_control = pills

    def _pick(self, type, label, options, index, name, key, k, **more):
        options = list(options)
        first = None if index is None or not options else options[index]
        texts = [name(o) for o in options]
        v = self._ask(type, label, key, first, list=texts, show=lambda v: name(v) if v in options else v, **more, **_calls(k))
        if v not in options and v in texts:
            v = options[texts.index(v)]
            _S.values[self._here()[-1]['id']] = v
            if self._here()[-1]['id'] in _S.keys:
                dict.__setitem__(session_state, self._here()[-1]['id'], v)
        elif v not in options and v is not None and options:
            v = first
        return v

    def multiselect(self, label, options, default=None, format_func=str, key=None, **k):
        options = list(options)
        texts = [format_func(o) for o in options]
        v = self._ask('many', label, key, [default] if isinstance(default, str) else list(default or []), list=texts, show=lambda v: [format_func(x) if x in options else x for x in v], **_calls(k))
        return [options[texts.index(x)] if x in texts and x not in options else x for x in v]

    def slider(self, label, min_value=None, max_value=None, value=None, step=None, format=None, key=None, **k):
        two = isinstance(value, (tuple, list))
        kind = float if any(isinstance(x, float) for x in ([min_value, max_value, step] + (list(value) if two else [value]))) else int
        lo = min_value if min_value is not None else kind(0)
        hi = max_value if max_value is not None else kind(1) if kind is float else 100
        v = self._ask('slide', label, key, tuple(value) if two else lo if value is None else value, min=lo, max=hi, step=step or (1 if kind is int else 0.01), **_calls(k))
        return tuple(kind(x) for x in v) if two else kind(v)

    def select_slider(self, label, options=(), value=None, key=None, format_func=str, **k):
        return self._pick('select', label, options, 0 if value is None else list(options).index(value), format_func, key, k)

    def text_input(self, label, value='', max_chars=None, key=None, type='default', placeholder=None, **k):
        v = self._ask('type', label, key, value, hint=placeholder, secret=type == 'password', **_calls(k))
        return v if v is None else str(v)

    def text_area(self, label, value='', height=None, key=None, placeholder=None, **k):
        return str(self._ask('type', label, key, value, hint=placeholder, tall=True, **_calls(k)) or '')

    def chat_input(self, placeholder='Your message', key=None, on_submit=None, args=None, kwargs=None, **k):
        id = self._key('chat', placeholder, key)
        if on_submit:
            _S.calls[id] = (on_submit, args, kwargs)
        self._add('chat', hint=placeholder)
        self._here()[-1]['id'] = id
        return _S.values.pop(id, None)

    def chat_message(self, name, avatar=None):
        return self._add('message', who=str(name), kids=[])

    def number_input(self, label, min_value=None, max_value=None, value='min', step=None, format=None, key=None, **k):
        kind = float if any(isinstance(x, float) for x in (min_value, max_value, value, step)) else int
        if value == 'min':
            value = min_value if min_value is not None else 0.0 if kind is float else 0
        if all(x is None or isinstance(x, str) for x in (min_value, max_value, step)) and value == 0 and kind is int and min_value is None:
            kind, value = (float, 0.0) if step is None and not k.pop('_int', False) and value == 0 and format else (int, value)
        v = self._ask('number', label, key, value, min=min_value, max=max_value, step=step or (1 if kind is int else 0.01), **_calls(k))
        return None if v is None else kind(float(v))

    def date_input(self, label, value='today', key=None, **k):
        import datetime
        day = datetime.date.today() if value in ('today', None) else value
        v = self._ask('date', label, key, day, show=str, **_calls(k))
        return datetime.date.fromisoformat(v) if isinstance(v, str) else v

    def time_input(self, label, value='now', key=None, **k):
        import datetime
        v = self._ask('time', label, key, datetime.datetime.now().time().replace(second=0, microsecond=0) if value == 'now' else value, show=lambda t: str(t)[:5], **_calls(k))
        return datetime.time.fromisoformat(v) if isinstance(v, str) else v

    def color_picker(self, label, value='#7C5CFF', key=None, **k):
        return self._ask('color', label, key, value, **_calls(k))

    def file_uploader(self, label, type=None, accept_multiple_files=False, key=None, **k):
        v = self._ask('file', label, key, None, show=lambda f: f and f.get('name'), many=accept_multiple_files)
        if not v:
            return [] if accept_multiple_files else None
        import base64
        import io
        f = io.BytesIO(base64.b64decode(v['data']))
        f.name, f.type, f.size = v['name'], v.get('type', ''), len(f.getvalue())
        return [f] if accept_multiple_files else f

    camera_input = file_uploader

    def feedback(self, options='thumbs', key=None, **k):
        v = self._pick('radio', 'Your rating', ['1', '2', '3', '4', '5'] if options == 'stars' else ['No', 'Yes'], None, str, key, k, across=True)
        return None if v is None else {'No': 0, 'Yes': 1}.get(v, int(v) - 1 if v.isdigit() else 0)

    # ---- tables, charts, pictures
    def dataframe(self, data=None, **k):
        cols, rows = _rows(data if data is not None else [])
        if k.get('hide_index'):
            cols, rows = cols[1:], [r[1:] for r in rows]
        return self._add('table', cols=cols, rows=rows)

    def table(self, data=None):
        return self.dataframe(data)

    def data_editor(self, data, **k):
        self.dataframe(data)
        return data

    def _plot(self, kind, data, x=None, y=None, color=None, **k):
        if hasattr(data, 'to_frame') and not hasattr(data, 'columns'):
            data = data.to_frame()
        if hasattr(data, 'columns'):
            labels = [str(v) for v in (data[x] if x else data.index)]
            ys = [y] if isinstance(y, str) else list(y) if y else [c for c in data.columns if c != x and c != color]
            if isinstance(color, str) and color in data.columns and len(ys) == 1:
                data = data.pivot_table(index=x, columns=color, values=ys[0], aggfunc='sum')
                labels, ys = [str(v) for v in data.index], list(data.columns)
            lines = {str(c): [None if v != v else float(v) for v in data[c]] for c in ys if str(data[c].dtype) != 'object'}
        else:
            if isinstance(data, dict):
                labels, lines = None, {str(a): [float(v) for v in b] if hasattr(b, '__iter__') else [float(b)] for a, b in data.items()}
                if x in lines:
                    labels = [str(v) for v in lines.pop(x)]
                elif x in data:
                    labels = [str(v) for v in data[x]]
                    lines.pop(x, None)
                if all(len(v) == 1 for v in lines.values()):
                    labels, lines = list(lines), {'value': [v[0] for v in lines.values()]}
            else:
                data = data.tolist() if hasattr(data, 'tolist') else list(data)
                lines = {str(i): [float(r[i]) for r in data] for i in range(len(data[0]))} if data and isinstance(data[0], (list, tuple)) else {'value': [float(_num(v)) for v in data]}
                labels = None
        n = max(_map(len, lines.values()), default=0)
        return self._add('plot', kind=kind, labels=labels or [str(i) for i in range(n)], lines=lines, h=k.get('height'))

    def line_chart(self, data=None, **k):
        return self._plot('line', data, **k)

    def area_chart(self, data=None, **k):
        return self._plot('area', data, **k)

    def bar_chart(self, data=None, **k):
        return self._plot('bar', data, **k)

    def scatter_chart(self, data=None, **k):
        return self._plot('dots', data, **k)

    def map(self, data=None, **k):
        d = {c.lower(): data[c] for c in data.columns}
        lat, lon = next(d[c] for c in ('lat', 'latitude') if c in d), next(d[c] for c in ('lon', 'longitude', 'lng') if c in d)
        return self._add('plot', kind='map', labels=[str(float(v)) for v in lon], lines={'places': [float(v) for v in lat]})

    def pyplot(self, fig=None, **k):
        import base64
        import io
        import matplotlib.pyplot as plt
        fig = fig if hasattr(fig, 'savefig') else plt.gcf()
        b = io.BytesIO()
        fig.savefig(b, format='png', bbox_inches='tight', dpi=110)
        plt.close(fig)
        return self._add('picture', png=base64.b64encode(b.getvalue()).decode(), wide=True)

    def plotly_chart(self, fig, **k):
        return self.pyplot(fig._gn_figure())

    def altair_chart(self, chart, **k):
        d = chart.to_dict()
        rows = d.get('data', {}).get('values') or next(iter(d.get('datasets', {}).values()), [])
        enc, mark = d.get('encoding', {}), d.get('mark', {})
        kind = {'bar': 'bar', 'line': 'line', 'area': 'area'}.get(mark if isinstance(mark, str) else mark.get('type'), 'dots')
        x, y = enc.get('x', {}).get('field'), enc.get('y', {}).get('field')
        return self._add('plot', kind=kind, labels=[str(r.get(x)) for r in rows], lines={str(y): [float(r.get(y) or 0) for r in rows]})

    bokeh_chart = vega_lite_chart = graphviz_chart = pydeck_chart = lambda self, *a, **k: self._add('note', kind='info', text='This kind of chart cannot be drawn here. Try st.line_chart or st.pyplot.')

    def image(self, image, caption=None, width=None, **k):
        for one in image if isinstance(image, list) else [image]:
            if isinstance(one, str):
                self._add('picture', url=one, text=caption, w=width if isinstance(width, int) else None)
                continue
            import base64
            import io
            if hasattr(one, 'shape'):
                from PIL import Image
                import numpy as np
                a = np.asarray(one)
                one = Image.fromarray((a * 255).clip(0, 255).astype('uint8') if a.dtype.kind == 'f' else a.astype('uint8'))
            if hasattr(one, 'save'):
                b = io.BytesIO()
                one.save(b, format='PNG')
                one = b.getvalue()
            self._add('picture', png=base64.b64encode(one.getvalue() if hasattr(one, 'getvalue') else one).decode(), text=caption, w=width if isinstance(width, int) else None)

    logo = image

    def audio(self, *a, **k):
        return self._add('note', kind='info', text='Sound plays in the real Streamlit.')

    def video(self, *a, **k):
        return self._add('note', kind='info', text='Videos play in the real Streamlit.')

    # ---- places
    def columns(self, spec, gap='small', **k):
        sizes = [1] * spec if isinstance(spec, int) else list(spec)
        kids = [{'id': 'c%d' % i, 'type': 'box', 'kids': []} for i in range(len(sizes))]
        self._add('row', weights=sizes, kids=kids)
        return [Box(c['kids'], c) for c in kids]

    def tabs(self, names):
        kids = [{'id': 't%d' % i, 'type': 'box', 'kids': []} for i in range(len(names))]
        self._add('tabs', list=[str(n) for n in names], kids=kids)
        return [Box(c['kids'], c) for c in kids]

    def container(self, border=False, height=None, **k):
        return self._add('box', line=bool(border), kids=[])

    def expander(self, label, expanded=False, **k):
        return self._add('fold', label=str(label), open=expanded, kids=[])

    popover = expander

    def status(self, label, expanded=True, state='running', **k):
        b = self._add('fold', label=str(label), open=expanded, kids=[])
        b.update = lambda label=None, state=None, expanded=None: b.part.update({a: v for a, v in (('label', label), ('open', expanded)) if v is not None})
        return b

    def form(self, key, clear_on_submit=False, **k):
        return self._add('form', name=str(key), kids=[])

    def empty(self):
        b = self._add('box', kids=[])
        b.single = True
        return b

    def __getattribute__(self, name):
        f = object.__getattribute__(self, name)
        if not name.startswith('_') and callable(f) and object.__getattribute__(self, '__dict__').get('single') and name != 'update':
            object.__getattribute__(self, 'parts').clear()  # a place made with st.empty() holds one thing
        return f

    def progress(self, value, text=None):
        v = float(value)
        b = self._add('progress', value=v / 100 if isinstance(value, int) and v > 1 or value == 1 and isinstance(value, int) else v, text=text)

        def again(value, text=None):
            b.part.update(value=value / 100 if isinstance(value, int) else value, text=text)
            Ui.dirty = True
        b.progress = again
        b.empty = lambda: (b.part.update(type='box', kids=[]), setattr(Ui, 'dirty', True))
        return b

    def spinner(self, text='Loading...', **k):
        return _Spin(self, text)


def _calls(k):
    return {a: k[a] for a in ('on_change', 'args', 'kwargs') if a in k}


class _Spin:
    _gn_hide = True

    def __init__(self, box, text):
        self.box, self.text = box, text

    def __enter__(self):
        self.b = self.box._add('words', text=self.text, small=True)

    def __exit__(self, *e):
        self.b.part.update(type='box', kids=[])
        Ui.dirty = True


_stack = []
session_state = _State()
_fresh()


def _page(name):
    def f(*a, **k):
        return getattr(_S.root, name)(*a, **k)
    f.__name__ = name
    return f


for _n in [n for n in dir(Box) if not n.startswith('_')]:
    globals()[_n] = _page(_n)


def set_page_config(page_title=None, page_icon=None, layout='centered', **k):
    if page_title:
        _S.page['title'] = str(page_title)
    _S.page['layout'] = layout


def stop():
    raise _Stop()


def rerun(**k):
    raise _Again()


class _Again(SystemExit):
    pass


experimental_rerun = rerun


def _cache(f=None, **k):
    if f is None:
        return lambda g: _cache(g)
    kept = {}

    @functools.wraps(f)
    def g(*a, **b):
        key = repr((a, b))
        if key not in kept:
            kept[key] = f(*a, **b)
        return kept[key]
    g.clear = kept.clear
    return g


cache_data = cache_resource = cache = experimental_memo = experimental_singleton = _cache


def fragment(f=None, **k):
    return f if f else (lambda g: g)


def dialog(title, **k):
    def d(f):
        def g(*a, **b):
            with _S.root._add('box', line=True, kids=[]):
                subheader(title)
                f(*a, **b)
        return g
    return d


class _Query(dict):
    __getattr__ = dict.get


query_params, secrets = _Query(), _Query()


def navigation(pages, **k):
    flat = [p for v in pages.values() for p in v] if isinstance(pages, dict) else list(pages)
    names = [p.title for p in flat]
    pick = sidebar.radio('Pages', names, key='_page')
    return flat[names.index(pick)]


class Page:
    def __init__(self, page, title=None, icon=None, **k):
        self.page, self.title = page, title or getattr(page, '__name__', str(page)).replace('_', ' ').title()

    def run(self):
        self.page() if callable(self.page) else None


def switch_page(p):
    pass


def get_option(k):
    return None


set_option = connection = lambda *a, **k: None


_gn_reset()
