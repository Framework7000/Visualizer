# needs: numpy matplotlib
"""bokeh for CodeNext: the same calls, drawn as a still chart."""
import sys
import types
import matplotlib.pyplot as plt

__version__ = '3.4.1'
__path__ = []


class ColumnDataSource:
    def __init__(self, data=None, **k):
        self.data = dict(data if data is not None else k)
        self.column_names = list(self.data)


class _Any:
    _gn_hide = True

    def __getattr__(self, n):
        if n.startswith('__'):
            raise AttributeError(n)
        v = self.__dict__[n] = _Any()
        return v

    def __call__(self, *a, **k):
        return self


class figure(_Any):
    def __init__(self, title='', x_axis_label='', y_axis_label='', width=600, height=400, x_range=None, **k):
        self.fig, self.ax = plt.subplots(figsize=(width / 95, height / 95))
        self.ax.set(title=getattr(title, 'text', title) or '', xlabel=x_axis_label, ylabel=y_axis_label)
        self.names = list(x_range) if isinstance(x_range, (list, tuple)) and x_range and isinstance(x_range[0], str) else None

    def _get(self, k, *vs):
        d = k.pop('source', None)
        d = d.data if hasattr(d, 'data') else d
        return [d[v] if d is not None and isinstance(v, str) and v in d else v for v in vs]

    def _look(self, k):
        out = {'color': k.get('color', k.get('fill_color', k.get('line_color'))), 'alpha': k.get('alpha', k.get('fill_alpha')), 'label': k.get('legend_label')}
        return {a: b for a, b in out.items() if isinstance(b, (str, int, float))}

    def _end(self, k):
        if k.get('legend_label'):
            self.ax.legend()
        return _Any()

    def line(self, x='x', y='y', **k):
        x, y = self._get(k, x, y)
        self.ax.plot(x, y, linewidth=k.get('line_width', 2), linestyle={'dashed': '--', 'dotted': ':'}.get(k.get('line_dash'), '-'), **self._look(k))
        return self._end(k)

    def scatter(self, x='x', y='y', size=8, marker='circle', **k):
        x, y, size = self._get(k, x, y, size)
        self.ax.scatter(x, y, s=[v ** 2 for v in size] if hasattr(size, '__len__') else size ** 2, marker={'square': 's', 'triangle': '^', 'x': 'x', 'cross': '+', 'diamond': 'D', 'star': '*'}.get(marker, 'o'), **self._look(k))
        return self._end(k)

    circle = scatter

    def square(self, *a, **k):
        return self.scatter(*a, marker='square', **k)

    def triangle(self, *a, **k):
        return self.scatter(*a, marker='triangle', **k)

    def vbar(self, x='x', top='top', width=0.8, bottom=0, **k):
        x, top = self._get(k, x, top)
        self.ax.bar(x, top, width, bottom=bottom, **self._look(k))
        return self._end(k)

    def hbar(self, y='y', right='right', height=0.8, left=0, **k):
        y, right = self._get(k, y, right)
        self.ax.barh(y, right, height, left=left, **self._look(k))
        return self._end(k)

    def quad(self, top=(), bottom=0, left=(), right=(), **k):
        top, left, right = self._get(k, top, left, right)
        self.ax.bar(left, top, [b - a for a, b in zip(left, right)], align='edge', **self._look(k))
        return self._end(k)

    def varea(self, x='x', y1='y1', y2='y2', **k):
        x, y1, y2 = self._get(k, x, y1, y2)
        self.ax.fill_between(x, y1, y2, **self._look(k))
        return self._end(k)

    def text(self, x='x', y='y', text='text', **k):
        for a, b, t in zip(*self._get(k, x, y, text)):
            self.ax.text(a, b, t)
        return _Any()

    def add_tools(self, *a):
        pass


for _n, _v in {'plotting': {'figure': figure, 'ColumnDataSource': ColumnDataSource}, 'models': {'ColumnDataSource': ColumnDataSource}, 'io': {}, 'layouts': {}, 'palettes': {'Spectral6': ['#3288bd', '#99d594', '#e6f598', '#fee08b', '#fc8d59', '#d53e4f'], 'Category10': {n: ['#1f77b4', '#ff7f0e', '#2ca02c', '#d62728', '#9467bd', '#8c564b', '#e377c2', '#7f7f7f', '#bcbd22', '#17becf'][:n] for n in range(3, 11)}}, 'transform': {}}.items():
    _m = types.ModuleType('bokeh.' + _n)
    _m.__dict__.update(_v)
    for _f in ('show', 'output_file', 'output_notebook', 'save', 'row', 'column', 'gridplot', 'curdoc', 'push_notebook', 'HoverTool', 'factor_cmap', 'linear_cmap', 'Slider', 'Legend', 'NumeralTickFormatter'):
        _m.__dict__.setdefault(_f, lambda *a, **k: _Any())
    sys.modules['bokeh.' + _n] = _m
    globals()[_n] = _m
