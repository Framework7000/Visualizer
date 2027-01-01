"""wandb for CodeNext: writes what you log on the page instead of sending it."""
class _Run:
    _gn_hide = True
    config, summary, name = {}, {}, 'practice-run'

    def log(self, d, **k):
        log(d)

    def finish(self):
        pass

    __enter__ = lambda self: self
    __exit__ = lambda self, *a: False


run, config = _Run(), type('Config', (dict,), {'__getattr__': dict.__getitem__, '__setattr__': dict.__setitem__})()


def init(project='', config=None, **k):
    globals()['config'].update(config or {})
    run.config = globals()['config']
    print('(practice run of %s: nothing is sent)' % (project or 'your project'))
    return run


def log(d, step=None, **k):
    print('log', ' '.join('%s=%s' % (a, round(b, 4) if isinstance(b, float) else b) for a, b in d.items()))


login = finish = watch = save = lambda *a, **k: None
Image = Table = Histogram = lambda *a, **k: 'picture'
