import sys as _s
import types as _t
display = _t.ModuleType('IPython.display')


def _show(*a, **k):
    for x in a:
        if hasattr(x, 'show') and type(x).__module__.startswith(('altair', 'plotly')):
            x.show()
        elif not hasattr(x, 'savefig'):
            print(getattr(x, 'data', x) if type(x).__name__ in ('HTML', 'Markdown') else x)


display.display = _show
display.clear_output = lambda *a, **k: None
for _n in ('HTML', 'Markdown', 'Image', 'Audio', 'YouTubeVideo', 'Math', 'Latex'):
    setattr(display, _n, type(_n, (), {'__init__': lambda self, data='', **k: setattr(self, 'data', data), '__str__': lambda self: str(self.data)}))
_s.modules['IPython.display'] = display
get_ipython = lambda: None
