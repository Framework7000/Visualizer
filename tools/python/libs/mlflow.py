"""mlflow for CodeNext: writes what you log on the page."""
class _Run:
    _gn_hide = True
    info = type('I', (), {'run_id': 'practice'})
    __enter__ = lambda self: self
    __exit__ = lambda self, *a: False


_f = lambda v: round(v, 4) if isinstance(v, float) else v
start_run = lambda *a, **k: _Run()
log_metric = log_param = set_tag = lambda k, v, *a, **kw: print('log %s=%s' % (k, _f(v)))
log_metrics = log_params = set_tags = lambda d, *a, **k: [log_metric(a, b) for a, b in d.items()] and None
end_run = set_experiment = set_tracking_uri = autolog = log_artifact = log_figure = lambda *a, **k: None


class sklearn:
    log_model = autolog = save_model = staticmethod(lambda *a, **k: None)
