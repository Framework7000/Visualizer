from .graph_objects import Figure


def make_subplots(rows=1, cols=1, subplot_titles=(), **k):
    f = Figure()
    f.rows, f.cols, f.titles = rows, cols, list(subplot_titles or ())
    return f
