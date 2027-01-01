# needs: torch tensorflow numpy
"""jax, practice size: jax.numpy with slopes, on top of the small torch."""
import sys as _s
import types as _t
import numpy as _np
import torch as _torch
import tensorflow as _tf

__version__ = '0.4.30'
_T = _torch.Tensor


def _in(x):
    return x if isinstance(x, _T) else _tf.constant(x)


numpy = _t.ModuleType('jax.numpy')
for _n in dir(_np):
    if not _n.startswith('_'):
        f = getattr(_np, _n)
        setattr(numpy, _n, (lambda f: lambda *a, **k: _wrap(f(*[_np.asarray(x._d) if isinstance(x, _T) else x for x in a], **k)))(f) if callable(f) and not isinstance(f, type) else f)


def _wrap(r):
    return _T(r.astype(_np.float32) if r.dtype == _np.float64 else r) if isinstance(r, _np.ndarray) else _T(_np.asarray(r, _np.float32)) if isinstance(r, _np.floating) else tuple(map(_wrap, r)) if isinstance(r, tuple) else r


numpy.__dict__.update(array=_in, asarray=_in, sum=lambda x, axis=None, **k: _in(x).sum(axis), mean=lambda x, axis=None, **k: _in(x).float().mean(axis), dot=lambda a, b: _in(a) @ _in(b) if _in(a).ndim and _in(b).ndim else _in(a) * b, matmul=lambda a, b: _in(a) @ _in(b), where=lambda c, a, b: _torch.where(_in(c), a, b), maximum=lambda a, b: _in(a).clamp(min=b) if not isinstance(b, _T) else _in(a).max(b), ndarray=_T, float32=_np.float32, int32=_np.int32, **{n: (lambda n: lambda x: getattr(_in(x) if _in(x)._d.dtype.kind == 'f' else _in(x).float(), n)())(n) for n in ('exp', 'log', 'sin', 'cos', 'tanh', 'sqrt', 'abs', 'square')})


def _walk(x, f):
    return {k: _walk(v, f) for k, v in x.items()} if isinstance(x, dict) else type(x)(_walk(v, f) for v in x) if isinstance(x, (list, tuple)) else f(x)


def value_and_grad(f, argnums=0, has_aux=False, **k):
    many = isinstance(argnums, (tuple, list))

    def g(*a, **k):
        a, ids = list(a), argnums if many else (argnums,)
        for i in ids:
            def leaf(v):
                t = _T(_np.asarray(v._d if isinstance(v, _T) else v, _np.float32).copy())
                t.requires_grad = True
                return t
            a[i] = _walk(a[i], leaf)
        y = f(*a, **k)
        (y[0] if has_aux else y).backward()
        out = tuple(_walk(a[i], lambda t: t.grad if t.grad is not None else _T(_np.zeros_like(t._d))) for i in ids)
        return (y[0].detach(), y[1]) if has_aux else y.detach(), out if many else out[0]
    return g


def grad(f, argnums=0, **k):
    g = value_and_grad(f, argnums, **k)
    return lambda *a, **k: g(*a, **k)[1]


jit = lambda f=None, **k: f if f else (lambda g: g)


def vmap(f, in_axes=0, **k):
    def g(*a):
        ax = in_axes if isinstance(in_axes, (tuple, list)) else [in_axes] * len(a)
        n = next(len(x) for x, i in zip(a, ax) if i is not None)
        rows = [f(*[x if i is None else x[j] for x, i in zip(a, ax)]) for j in range(n)]
        return _torch.stack(rows)
    return g


class random:
    PRNGKey = key = staticmethod(lambda n: n)
    split = staticmethod(lambda k, n=2: [hash((k, i)) % 2 ** 31 for i in range(n)])
    normal = staticmethod(lambda k, shape=(), **kw: _T(_np.asarray(_np.random.RandomState(k).randn(*shape), _np.float32)))
    uniform = staticmethod(lambda k, shape=(), **kw: _T(_np.asarray(_np.random.RandomState(k).rand(*shape), _np.float32)))
    randint = staticmethod(lambda k, shape, lo, hi, **kw: _T(_np.random.RandomState(k).randint(lo, hi, shape)))


class nn:
    relu, sigmoid, tanh, softmax = staticmethod(lambda x: x.relu()), staticmethod(lambda x: x.sigmoid()), staticmethod(lambda x: x.tanh()), staticmethod(lambda x, axis=-1: x.softmax(axis))
    one_hot = staticmethod(lambda x, n: _T(_np.eye(n, dtype=_np.float32)[_in(x)._d]))


devices = lambda *a: ['CpuDevice(id=0)']
tree_map = lambda f, *t: {k: tree_map(f, *(x[k] for x in t)) for k in t[0]} if isinstance(t[0], dict) else type(t[0])(tree_map(f, *x) for x in zip(*t)) if isinstance(t[0], (list, tuple)) else f(*t)
tree = tree_util = _t.SimpleNamespace(map=tree_map, tree_map=tree_map)
_s.modules['jax.numpy'] = numpy
for _n in ('random', 'nn'):
    _m = _s.modules['jax.' + _n] = _t.ModuleType('jax.' + _n)
    _m.__dict__.update({k: getattr(globals()[_n], k) for k in dir(globals()[_n]) if not k.startswith('_')})
