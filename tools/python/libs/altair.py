# needs: numpy pandas matplotlib
"""altair for CodeNext: marks and channels, drawn as a still chart."""
import re
import numpy as np
import pandas as pd
import matplotlib.pyplot as plt

__version__ = '5.3.0'


class _Chan:
    def __init__(self, field=None, title=None, aggregate=None, bin=False, sort=None, **k):
        self.field, self.title, self.aggregate, self.bin, self.sort, self.k = field, title, aggregate, bin, sort, k

    def __getattr__(self, n):
        if n.startswith('__'):
            raise AttributeError(n)
        return lambda *a, **k: (setattr(self, {'title': 'title', 'sort': 'sort', 'bin': 'bin'}.get(n, '_x'), a[0] if a else True), self)[1]


X = Y = Color = Size = Tooltip = Column = Row = Shape = Opacity = Order = Theta = Text = Detail = X2 = Y2 = _Chan
value = lambda v: {'value': v}
datum = Scale = Axis = Legend = Bin = Title = lambda *a, **k: None
condition = lambda *a, **k: a[-1]


def _read(c):
    c = c if isinstance(c, _Chan) else _Chan(c)
    m = re.match(r'(?:(\w+)\((.*?)\)|([^:]*?))(?::([QNOT]))?$', str(c.field or ''))
    agg, f = (m[1], m[2]) if m[1] else (c.aggregate, m[3])
    return agg, f or None, c, m[4]


class Chart:
    _gn_hide = True

    def __init__(self, data=None, title='', width=420, height=300, **k):
        self.s = {'data': data, 'title': title, 'w': width, 'h': height, 'mark': 'point', 'look': {}, 'on': {}}
        self.layers = [self]

    def _with(self, **k):
        c = Chart()
        c.s = {**self.s, **k}
        c.layers = [c] if self.layers == [self] else self.layers
        return c

    def __getattr__(self, n):
        if n.startswith('mark_'):
            return lambda **k: self._with(mark=n[5:], look=k)
        if n.startswith('__'):
            raise AttributeError(n)
        return lambda *a, **k: self  # interactive, configure_..., transform_... change nothing here

    def encode(self, *a, **k):
        for c, n in zip(a, ('x', 'y', 'color')):
            k.setdefault(n, c)
        return self._with(on={**self.s['on'], **k})

    def properties(self, title=None, width=None, height=None, **k):
        return self._with(title=title or self.s['title'], w=width if isinstance(width, int) else self.s['w'], h=height if isinstance(height, int) else self.s['h'])

    def __add__(self, o):
        c = self._with()
        c.layers = self.layers + o.layers
        return c

    def _paint(self, ax):
        s, on = self.s, self.s['on']
        d = pd.DataFrame(s['data']).copy()
        (ax_, x, cx, _), (ay, y, cy, _) = _read(on.get('x')), _read(on.get('y'))
        color = on.get('color')
        plain = color.get('value') if isinstance(color, dict) else s['look'].get('color')
        group = None if color is None or isinstance(color, dict) else _read(color)[1]
        if cx.bin and x:
            edges = np.histogram_bin_edges(d[x].dropna(), 10)
            n = [(edges[i], edges[i + 1], ((d[x] >= edges[i]) & ((d[x] < edges[i + 1]) | (i == len(edges) - 2))).sum()) for i in range(len(edges) - 1)]
            ax.bar([a for a, _, _ in n], [c for _, _, c in n], [b - a for a, b, _ in n], align='edge', edgecolor='#12101F', color=plain)
            ax.set(xlabel=cx.title or x, ylabel=cy.title or 'Count of records')
            return
        side = ax_ and not ay
        agg, v, by = (ax_, x, y) if side else (ay, y, x)
        if agg:
            keys = [k for k in (by, group) if k]
            keys = list(dict.fromkeys(keys))
            d['_n'] = 1
            d = d.groupby(keys, as_index=False).agg(_v=(v or '_n', {'average': 'mean'}.get(agg, agg)))
            v = '_v'
            x, y = (v, by) if side else (by, v)
        elif s['mark'] == 'bar' and d[x].dtype.kind in 'if' and d[y].dtype == object:
            side = True
        if cy.sort == '-x' or cx.sort == '-y':
            d = d.sort_values(v if agg else (x if side else y), ascending=side)
        for name, g in ([(None, d)] if not group else d.groupby(group)):
            k = {'label': None if name is None else str(name), **({'color': plain} if plain and name is None else {})}
            m = s['mark']
            if m == 'bar':
                (ax.barh if side else ax.bar)(*((g[y].astype(str), g[x]) if side else (g[x].astype(str) if g[x].dtype == object else g[x], g[y])), **k)
            elif m in ('line', 'trail', 'area'):
                g = g.sort_values(x)
                ax.fill_between(g[x], g[y], alpha=.6, **k) if m == 'area' else ax.plot(g[x], g[y], marker='o' if s['look'].get('point') else None, **k)
            elif m == 'text':
                for a, b, t in zip(g[x], g[y], g[_read(on['text'])[1]]):
                    ax.text(a, b, t, ha='center')
            elif m == 'rule':
                [ax.axhline(t, **({'color': plain} if plain else {})) for t in g[y].unique()] if y else [ax.axvline(t) for t in g[x].unique()]
            elif m == 'arc':
                th = _read(on.get('theta'))[1]
                ax.pie(d[th], labels=d[group] if group else None)
                return
            else:
                size = _read(on['size'])[1] if 'size' in on and not isinstance(on['size'], dict) else None
                ax.scatter(g[x], g[y], s=60 if size is None else 20 + 200 * (g[size] - d[size].min()) / (np.ptp(d[size]) or 1), **k)
        t = lambda c, a, n: c.title or ('%s of %s' % (a.title(), n) if a and n else 'Count of records' if a else n)
        ax.set(xlabel=t(cx, ax_, _read(on.get('x'))[1]), ylabel=t(cy, ay, _read(on.get('y'))[1]))
        if group and group != by:
            ax.legend(title=group)

    def show(self):
        fig, ax = plt.subplots(figsize=(self.s['w'] / 70, self.s['h'] / 70))
        for c in self.layers:
            c._paint(ax)
        ax.set_title(next((c.s['title'] for c in [self, *self.layers] if c.s['title']), ''))
        self.fig = fig
        return fig

    display = show
    save = lambda self, *a, **k: self.show() and None


def layer(*cs, **k):
    out = cs[0]
    for c in cs[1:]:
        out = out + c
    return out


hconcat = vconcat = layer


class data_transformers:
    disable_max_rows = enable = staticmethod(lambda *a, **k: None)
