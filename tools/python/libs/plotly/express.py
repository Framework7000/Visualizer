import numpy as np
import pandas as pd
from . import graph_objects as go
from . import data  # noqa: F401


class colors:
    class qualitative:
        Plotly = Set1 = Set2 = Pastel = Vivid = Bold = D3 = go.COLORS

    class sequential:
        Viridis = Plasma = Blues = Reds = Greens = ['#440154', '#21918c', '#fde725']


def _frame(df, **cols):
    if df is None or isinstance(df, (dict, list)) and not hasattr(df, 'columns'):
        df = pd.DataFrame(df) if df is not None else pd.DataFrame(index=range(max((len(v) for v in cols.values() if hasattr(v, '__len__') and not isinstance(v, str)), default=0)))
    elif isinstance(df, pd.Series):
        df = df.to_frame()
    df, names = df.copy(), {}
    for k, v in cols.items():
        if v is None or isinstance(v, str) or isinstance(v, list) and v and all(isinstance(i, str) and i in df.columns for i in v):
            names[k] = v
        elif hasattr(v, '__len__') or hasattr(v, '__iter__'):
            name = getattr(v, 'name', None) or k
            df[name] = list(v)
            names[k] = name
    return df, names


def _chart(kind):
    def chart(data_frame=None, x=None, y=None, color=None, size=None, names=None, values=None, title=None, labels=None, barmode='relative', orientation=None, markers=False, hole=0, nbins=None, text=None, trendline=None, template=None, hover_name=None, hover_data=None, size_max=20, log_x=False, log_y=False, color_discrete_sequence=None, color_discrete_map=None, z=None, symbol=None, facet_col=None, animation_frame=None, opacity=None, text_auto=False, histfunc=None, **k):
        df, c = _frame(data_frame, x=x, y=y, color=color, size=size, names=names, values=values, text=text, z=z)
        x, y, color = c.get('x'), c.get('y'), c.get('color')
        say = lambda n: (labels or {}).get(n, n)
        if kind not in ('pie', 'histogram') and isinstance(y, list):
            df = df.melt(id_vars=[x] if x else None, value_vars=y, var_name='variable', value_name='value')
            y, color = 'value', 'variable'
        if x is None and y is not None and kind in ('line', 'bar', 'area'):
            df, x = df.reset_index(), 'index'
        if orientation is None and kind == 'bar' and x and y and df[x].dtype.kind in 'if' and df[y].dtype.kind not in 'ifM':
            orientation = 'h'
        f = go.Figure()
        paint = color_discrete_sequence or go.COLORS
        if kind == 'pie':
            f.data = [go.Pie(labels=df[c['names']] if c.get('names') else df.index, values=df[c['values']] if c.get('values') else [1] * len(df), hole=hole, marker_colors=color_discrete_sequence)]
        else:
            number = color and df[color].dtype.kind in 'if' and kind in ('scatter', 'scatter_3d')
            groups = [(None, df)] if not color or number else [(g, df[df[color] == g]) for g in df[color].unique()]
            for n, (g, d) in enumerate(groups):
                own = dict(name=None if g is None else str(g), marker_color=(color_discrete_map or {}).get(g) or paint[n % len(paint)], opacity=opacity or 0.85)
                X, Y = (d[x] if x else None), (d[y] if y else None)
                if kind in ('line', 'area'):
                    own.pop('opacity')
                    t = go.Scatter(x=X, y=Y, mode='lines+markers' if markers else 'lines', **own, **({'fill': 'tozeroy'} if kind == 'area' else {}))
                elif kind in ('scatter', 'scatter_3d', 'strip'):
                    s = c.get('size')
                    big = np.sqrt(d[s] / df[s].max()) * size_max if s else 7
                    t = (go.Scatter3d if kind == 'scatter_3d' else go.Scatter)(x=X, y=Y, mode='markers', marker_size=big, **own, **({'z': d[c['z']]} if kind == 'scatter_3d' else {}))
                    if number:
                        t.k['marker_color'] = d[color].tolist()
                elif kind == 'bar':
                    t = go.Bar(x=X, y=Y, orientation=orientation, text=d[c['text']] if c.get('text') and not isinstance(text, bool) else None, **own)
                elif kind == 'histogram' and y:
                    s = d.groupby(x)[y].agg(histfunc or 'sum')
                    t = go.Bar(x=s.index, y=s.values, **own)
                elif kind == 'histogram':
                    if d[x].dtype.kind in 'ifM':
                        t = go.Histogram(x=X, nbinsx=nbins, **own)
                    else:
                        s = d[x].value_counts(sort=False)
                        t = go.Bar(x=s.index, y=s.values, **own)
                else:
                    t = (go.Violin if kind == 'violin' else go.Box)(x=X if Y is not None else None, y=Y if Y is not None else X, **own)
                f.data.append(t)
                if trendline == 'ols':
                    a, b = np.polyfit(X, Y, 1)
                    line = np.array([X.min(), X.max()])
                    f.data.append(go.Scatter(x=line, y=a * line + b, mode='lines', marker_color=own['marker_color']))
        f.layout.update(title=title, barmode='group' if barmode == 'group' else 'stack', xaxis_title=say(x) if x and kind != 'pie' else None, yaxis_title=say(y) if y else 'count' if kind == 'histogram' else None, legend_title_text=say(color) if color else None, xaxis_type='log' if log_x else None, yaxis_type='log' if log_y else None)
        return f
    chart.__name__ = kind
    return chart


line, bar, area, scatter, pie, histogram, box, violin, strip, scatter_3d = map(_chart, ('line', 'bar', 'area', 'scatter', 'pie', 'histogram', 'box', 'violin', 'strip', 'scatter_3d'))


def imshow(img, x=None, y=None, title=None, text_auto=False, labels=None, **k):
    if hasattr(img, 'columns'):
        x, y, img = list(img.columns), list(img.index), img.values
    return go.Figure([go.Heatmap(z=img, x=x, y=y, text_auto=text_auto)], {'title': title})


density_heatmap = lambda df, x, y, title=None, **k: go.Figure([go.Heatmap(z=np.histogram2d(df[y], df[x], bins=12)[0])], {'title': title, 'xaxis_title': x, 'yaxis_title': y})


def sunburst(df, path=None, names=None, values=None, title=None, **k):
    return pie(df, names=(path or [names])[0], values=values, title=title, hole=0.3)


treemap = sunburst
funnel = lambda df, x, y, title=None, **k: bar(df, x=x, y=y, orientation='h', title=title)
