import numpy as np

COLORS = ['#636EFA', '#EF553B', '#00CC96', '#AB63FA', '#FFA15A', '#19D3F3', '#FF6692', '#B6E880', '#FF97FF', '#FECB52']


class _Trace:
    kind = 'scatter'

    def __init__(self, **k):
        self.k = k
        for a, b in k.items():
            setattr(self, a, b)

    def update(self, **k):
        self.k.update(k)


def _trace(name):
    return type(name, (_Trace,), {'kind': name.lower()})


Scatter, Bar, Pie, Histogram, Box, Violin, Heatmap, Surface, Scatter3d, Indicator, Table, Scattergl, Funnel, Waterfall, Candlestick, Choropleth, Contour, Scatterpolar = map(_trace, 'Scatter Bar Pie Histogram Box Violin Heatmap Surface Scatter3d Indicator Table Scattergl Funnel Waterfall Candlestick Choropleth Contour Scatterpolar'.split())


class Layout(dict):
    def __init__(self, **k):
        super().__init__(k)


def _first(*v):
    return next(x for x in v if x is not None)


def _text(v):
    return v.get('text', '') if isinstance(v, dict) else '' if v is None else str(v)


def _clean(s):
    import re
    return re.sub(r'<[^>]+>', ' ', _text(s)).strip()


class Figure:
    _gn_parts = True

    def __init__(self, data=None, layout=None, **k):
        self.data = list(data) if isinstance(data, (list, tuple)) else [data] if data is not None else []
        self.layout = dict(layout or {})
        self.lines, self.notes, self.rows, self.cols, self.titles = [], [], 1, 1, []

    def add_trace(self, t, row=1, col=1, **k):
        t.at = (row - 1, col - 1)
        self.data.append(t)
        return self

    def add_traces(self, ts, **k):
        for t in ts:
            self.add_trace(t)
        return self

    def __getattr__(self, name):
        if name.startswith('add_') and name[4:].capitalize() in globals():
            return lambda row=1, col=1, **k: self.add_trace(globals()[name[4:].capitalize()](**k), row, col)
        if name.startswith(('update_', 'for_each_', 'set_', 'add_')):
            return lambda *a, **k: self
        raise AttributeError(name)

    def update_layout(self, d=None, **k):
        self.layout.update(d or {})
        self.layout.update(k)
        return self

    def update_xaxes(self, title=None, title_text=None, **k):
        self.layout['xaxis_title'] = _text(title) or title_text or self.layout.get('xaxis_title')
        return self

    def update_yaxes(self, title=None, title_text=None, **k):
        self.layout['yaxis_title'] = _text(title) or title_text or self.layout.get('yaxis_title')
        return self

    def update_traces(self, **k):
        for t in self.data:
            t.k.update(k)
        return self

    def add_hline(self, y=0, line_color=None, **k):
        self.lines.append(('h', y, line_color))
        return self

    def add_vline(self, x=0, line_color=None, **k):
        self.lines.append(('v', x, line_color))
        return self

    def add_annotation(self, x=0, y=0, text='', **k):
        self.notes.append((x, y, _clean(text)))
        return self

    def _gn_figure(self):
        import matplotlib.pyplot as plt
        solid = any(t.kind in ('surface', 'scatter3d') for t in self.data)
        fig, axes = plt.subplots(self.rows, self.cols, figsize=(7.2 * max(1, self.cols * 0.75), 4.6 * max(1, self.rows * 0.75)), squeeze=False, subplot_kw={'projection': '3d'} if solid else {})
        L = self.layout
        stack, bars = L.get('barmode') in ('stack', 'relative'), [t for t in self.data if t.kind == 'bar']
        base, named = {}, False
        for n, t in enumerate(self.data):
            k = {**t.k}
            ax = axes[getattr(t, 'at', (0, 0))]
            mark = k.get('marker') or {}
            color = _first(k.get('marker_color'), mark.get('color') if isinstance(mark, dict) else None, k.get('line_color'), (k.get('line') or {}).get('color'), COLORS[n % 10])
            x, y = (None if k.get(a) is None else list(k[a]) for a in ('x', 'y'))
            name = k.get('name')
            named = named or bool(name) and len(self.data) > 1
            if t.kind in ('scatter', 'scattergl', 'scatterpolar'):
                x = list(range(len(y))) if x is None else x
                mode = k.get('mode', 'lines')
                size = _first(k.get('marker_size'), mark.get('size') if isinstance(mark, dict) else None, 7)
                if 'lines' in mode:
                    ax.plot(x, y, '-o' if 'markers' in mode else '-', color=color if isinstance(color, str) else None, label=name, markersize=6)
                else:
                    ax.scatter(x, y, s=np.square(np.asarray(size, float)) * 0.9, c=color, label=name, alpha=k.get('opacity', 0.85), cmap='plasma')
                if k.get('fill'):
                    ax.fill_between(x, y, color=color, alpha=0.3)
            elif t.kind == 'bar':
                side = k.get('orientation') == 'h'
                a, b = (y, x) if side else (x, y)
                a = list(range(len(b))) if a is None else a
                if stack or len(bars) == 1:
                    low = [base.get(str(v), 0) for v in a]
                    (ax.barh if side else ax.bar)([str(v) if isinstance(v, str) else v for v in a], b, **({'left': low} if side else {'bottom': low}), color=color, label=name)
                    for v, h in zip(a, b):
                        base[str(v)] = base.get(str(v), 0) + h
                else:
                    i, names = bars.index(t), list(dict.fromkeys(str(v) for q in bars for v in (q.k['y'] if side else q.k['x'])))
                    w = 0.8 / len(bars)
                    at = [names.index(str(v)) + (i - (len(bars) - 1) / 2) * w for v in a]
                    (ax.barh if side else ax.bar)(at, b, w, color=color, label=name)
                    (ax.set_yticks if side else ax.set_xticks)(range(len(names)), names)
                if k.get('text') is not None and not side:
                    for v, h, s in zip(a, b, k['text'] if not isinstance(k['text'], str) else b):
                        ax.annotate(str(s), (v, h), ha='center', va='bottom')
            elif t.kind == 'pie':
                v, l = list(k.get('values', [])), list(k.get('labels', []))
                parts = {}
                for a, b in zip(l, v):
                    parts[a] = parts.get(a, 0) + b
                ax.pie(list(parts.values()), labels=list(map(str, parts)), autopct='%1.1f%%', colors=k.get('marker_colors') or COLORS, wedgeprops={'width': 1 - k.get('hole', 0)}, pctdistance=(1 + k.get('hole', 0)) / 2 if k.get('hole') else 0.6)
            elif t.kind == 'histogram':
                ax.hist(x if x is not None else y, bins=k.get('nbinsx') or 20, color=color, label=name, alpha=0.8 if len(self.data) > 1 else 1, edgecolor='white', linewidth=0.6)
            elif t.kind in ('box', 'violin'):
                groups = {}
                for i, v in enumerate(y if y is not None else x):
                    groups.setdefault(x[i] if x is not None and y is not None else name or '', []).append(v)
                at = len(ax.get_xticks()) if ax.has_data() else 0
                at = getattr(ax, '_gn', 0)
                if t.kind == 'box':
                    ax.boxplot(list(groups.values()), positions=range(at, at + len(groups)), widths=0.6, patch_artist=True, boxprops={'facecolor': color})
                else:
                    ax.violinplot(list(groups.values()), positions=range(at, at + len(groups)), widths=0.7)
                ax._gn_names = getattr(ax, '_gn_names', []) + list(map(str, groups))
                ax._gn = at + len(groups)
                ax.set_xticks(range(ax._gn), ax._gn_names)
                named = False
            elif t.kind in ('heatmap', 'contour'):
                z = np.asarray(k['z'], float)
                im = ax.imshow(z, cmap='plasma', aspect='auto', origin='lower')
                fig.colorbar(im, ax=ax)
                for f, v in ((ax.set_xticks, x), (ax.set_yticks, y)):
                    if v is not None and len(v) <= 16:
                        f(range(len(v)), list(map(str, v)))
                if k.get('text_auto'):
                    for (i, j), v in np.ndenumerate(z):
                        ax.text(j, i, '%.3g' % v, ha='center', va='center', color='white')
            elif t.kind == 'surface':
                z = np.asarray(k['z'], float)
                X, Y = np.meshgrid(np.arange(z.shape[1]), np.arange(z.shape[0])) if x is None else (np.asarray(k['x']), np.asarray(k['y']))
                if X.ndim == 1:
                    X, Y = np.meshgrid(X, Y)
                ax.plot_surface(X, Y, z, cmap='plasma')
            elif t.kind == 'scatter3d':
                ax.scatter(x, y, list(k['z']), c=color, label=name)
            elif t.kind == 'indicator':
                ax.axis('off')
                ax.text(0.5, 0.5, str(k.get('value')), fontsize=54, ha='center', va='center')
                ax.text(0.5, 0.86, _clean(k.get('title')), fontsize=18, ha='center')
            elif t.kind == 'table':
                ax.axis('off')
                cells, heads = k['cells']['values'], k['header']['values']
                ax.table([list(map(str, r)) for r in zip(*cells)], colLabels=[_clean(h) for h in heads], loc='center')
        ax = axes[0][0]
        for way, v, c in self.lines:
            (ax.axhline if way == 'h' else ax.axvline)(v, color=c or '#8B72FF', linestyle='--')
        for x, y, s in self.notes:
            ax.annotate(s, (x, y), xytext=(0, 14), textcoords='offset points', ha='center', arrowprops={'arrowstyle': '->', 'color': '#8B72FF'})
        for i, s in enumerate(self.titles):
            axes.flat[i].set_title(s)
        if L.get('title'):
            (fig.suptitle if self.titles else ax.set_title)(_clean(L['title']))
        for key, f in (('xaxis', ax.set_xlabel), ('yaxis', ax.set_ylabel)):
            s = L.get(key + '_title') or _text((L.get(key) or {}).get('title') if isinstance(L.get(key), dict) else None)
            if s:
                f(_clean(s))
        if L.get('xaxis_type') == 'log':
            ax.set_xscale('log')
        if L.get('yaxis_type') == 'log':
            ax.set_yscale('log')
        if named and L.get('showlegend') is not False:
            ax.legend(title=_clean(L.get('legend_title_text') or L.get('legend_title')) or None)
        labels = [x.get_text() for x in ax.get_xticklabels()]
        if sum(map(len, labels)) > 70:
            ax.tick_params(axis='x', rotation=45)
        return fig

    def show(self, *a, **k):
        self._gn_figure()

    def write_html(self, file=None, *a, **k):
        open(file, 'w').write('<h1>%s</h1>' % _clean(self.layout.get('title')))

    write_image = write_json = lambda self, *a, **k: None

    def to_html(self, *a, **k):
        return ''
