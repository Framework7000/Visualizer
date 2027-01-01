# needs: torch torchvision sklearn numpy
"""TensorFlow, practice size: tensors, GradientTape and Keras that really learn, in the page."""
import sys as _sys
import types as _types
import numpy as _np
from torch import _core as _C
from . import _keras

__version__ = '2.18.0+codenext'
_K = _keras._t


class Tensor(_C.Tensor):
    def numpy(self):
        return self._d if self._d.ndim else self._d[()]


def _show(t):
    d = t._d
    n = {'float32': 'float32', 'bool_': 'bool'}.get(d.dtype.name, d.dtype.name)
    kind = type(t).__name__
    if kind in ('Variable', 'Parameter'):
        return "<tf.Variable 'Variable:0' shape=%s dtype=%s, numpy=%s>" % (d.shape, n, _np.array2string(d, separator=', ') if d.ndim else d[()])
    return 'tf.Tensor(%s, shape=%s, dtype=%s)' % (_np.array2string(d) if d.ndim else d[()], d.shape, n)


_C.Tensor.numpy = Tensor.numpy
_torch_look = _C.Tensor.__repr__


def _look(t):
    import sys
    g = getattr(sys.modules.get('__main__'), '__dict__', {})
    if 'jax' in g or 'jnp' in g:
        return 'Array(%s, dtype=%s)' % (_np.array2string(t._d, separator=', '), t._d.dtype)
    return _torch_look(t) if 'torch' in g and 'tf' not in g else _show(t)


_C.Tensor.__repr__ = _C.Tensor.__str__ = _look
float32, float64, int32, int64, bool, string, float16, uint8 = _np.float32, _np.float64, _np.int32, _np.int64, _np.bool_, _np.str_, _np.float16, _np.uint8


def constant(v, dtype=None, shape=None, name=None):
    d = _np.array(v._d if isinstance(v, _C.Tensor) else v)
    if dtype is not None:
        d = d.astype(dtype if not isinstance(dtype, str) else dtype)
    elif d.dtype == _np.float64 and not isinstance(v, _np.ndarray):
        d = d.astype(_np.float32)
    elif d.dtype == _np.int64 and not isinstance(v, _np.ndarray):
        d = d.astype(_np.int32)
    return _C.Tensor(_np.broadcast_to(d, shape).copy() if shape is not None else d)


convert_to_tensor = constant


class Variable(_C.Tensor):
    def __init__(self, v, trainable=True, dtype=None, name=None, **k):
        v = v() if callable(v) and not isinstance(v, _C.Tensor) else v
        super().__init__(constant(v, dtype)._d.copy())
        self.requires_grad = trainable and self._d.dtype.kind == 'f'

    def assign(self, v):
        self._d = _np.asarray(v._d if isinstance(v, _C.Tensor) else v, self._d.dtype)
        return self

    def assign_add(self, v):
        return self.assign(self._d + (v._d if isinstance(v, _C.Tensor) else v))

    def assign_sub(self, v):
        return self.assign(self._d - (v._d if isinstance(v, _C.Tensor) else v))

    def value(self):
        return self


class GradientTape:
    def __init__(self, persistent=False, **k):
        pass

    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False

    def watch(self, t):
        for x in t if isinstance(t, (list, tuple)) else [t]:
            x.requires_grad = True

    def gradient(self, y, xs, **k):
        many = isinstance(xs, (list, tuple))
        ps = list(xs) if many else [xs]
        for p in ps:
            p.grad, p._keep = None, True
        if y.requires_grad:
            (y if y._d.size == 1 else y.sum()).backward()
        g = [p.grad for p in ps]
        for p in ps:
            p.grad = None
        return g if many else g[0]


def function(f=None, **k):
    return f if f else (lambda g: g)


def _ax(f):
    def g(x, axis=None, keepdims=False, **k):
        return f(_K(x), axis, keepdims)
    return g


reduce_sum, reduce_mean = _ax(lambda x, a, k: x.sum(a, k)), _ax(lambda x, a, k: (x if x._d.dtype.kind == 'f' else x.float()).mean(a, k))
reduce_max, reduce_min = _ax(lambda x, a, k: x.max() if a is None else x.max(a, k)[0]), _ax(lambda x, a, k: x.min() if a is None else x.min(a, k)[0])
reduce_prod, reduce_std = _ax(lambda x, a, k: x.prod(a)), _ax(lambda x, a, k: x.std(a, False, k))
argmax, argmin = (lambda x, axis=0, **k: _C.Tensor(_np.argmax(_K(x)._d, axis))), (lambda x, axis=0, **k: _C.Tensor(_np.argmin(_K(x)._d, axis)))
matmul = lambda a, b, **k: _K(a) @ _K(b)
add, subtract, multiply, divide, pow = (lambda a, b, **k: _K(a) + _K(b)), (lambda a, b, **k: _K(a) - _K(b)), (lambda a, b, **k: _K(a) * _K(b)), (lambda a, b, **k: _K(a) / _K(b)), (lambda a, b, **k: _K(a) ** _K(b))
for _n in 'exp log sqrt square sin cos tan tanh sigmoid abs floor round sign'.split():
    globals()[_n] = (lambda n: lambda x, **k: getattr(_K(x) if _K(x)._d.dtype.kind == 'f' or n in ('square', 'abs') else _K(x).float(), n)())(_n)
maximum, minimum = (lambda a, b: _K(a).max(_K(b))), (lambda a, b: _K(a).min(_K(b)))
equal, greater, less, not_equal = (lambda a, b: _K(a) == _K(b)), (lambda a, b: _K(a) > _K(b)), (lambda a, b: _K(a) < _K(b)), (lambda a, b: _K(a) != _K(b))
cast = lambda x, dtype, **k: _K(x).type(_np.dtype(dtype) if isinstance(dtype, str) else dtype)
reshape, transpose = (lambda x, shape, **k: _K(x).reshape(*[int(v) for v in shape])), (lambda x, perm=None, **k: _K(x).permute(*(perm or range(_K(x).ndim)[::-1])))
expand_dims, squeeze = (lambda x, axis=-1, **k: _K(x).unsqueeze(axis)), (lambda x, axis=None, **k: _K(x).squeeze(axis))
concat, stack = (lambda xs, axis=0, **k: _C.cat([_K(x) for x in xs], axis)), (lambda xs, axis=0, **k: _C.stack([_K(x) for x in xs], axis))
zeros, ones = (lambda s, dtype=float32, **k: _C.Tensor(_np.zeros(s, dtype))), (lambda s, dtype=float32, **k: _C.Tensor(_np.ones(s, dtype)))
zeros_like, ones_like = (lambda x, **k: _C.Tensor(_np.zeros_like(_K(x)._d))), (lambda x, **k: _C.Tensor(_np.ones_like(_K(x)._d)))
fill, eye, linspace = (lambda s, v: constant(_np.full(s, v))), (lambda n, **k: _C.Tensor(_np.eye(n, dtype=_np.float32))), (lambda a, b, n, **k: _C.Tensor(_np.linspace(a, b, n, dtype=_np.float32)))
range_ = range
shape, size, rank = (lambda x, **k: constant(list(_K(x)._d.shape))), (lambda x: constant(_K(x)._d.size)), (lambda x: constant(_K(x)._d.ndim))
one_hot = lambda x, depth, **k: _C.Tensor(_np.eye(depth, dtype=_np.float32)[_K(x)._d])
where = lambda c, a=None, b=None: _C.where(_K(c), a, b)
clip_by_value = lambda x, a, b: _K(x).clamp(a, b)
gather = lambda x, i, axis=0, **k: _C.Tensor(_np.take(_K(x)._d, _K(i)._d, axis))
tile, sort = (lambda x, n: _C.Tensor(_np.tile(_K(x)._d, n))), (lambda x, **k: _C.Tensor(_np.sort(_K(x)._d)))
print_ = print


def range(a, b=None, step=1, **k):  # noqa: A001
    return _C.Tensor(_np.arange(*((0, a) if b is None else (a, b)), step).astype(_np.int32 if all(isinstance(v, int) for v in (a, b or 0, step)) else _np.float32))


def _space(name, **k):
    m = _types.ModuleType('tensorflow.' + name)
    m.__dict__.update(k)
    _sys.modules['tensorflow.' + name] = m
    return m


random = _space('random', set_seed=lambda n: _np.random.seed(n), normal=lambda shape, mean=0., stddev=1., **k: _C.Tensor(_np.asarray(_np.random.normal(mean, stddev, shape), _np.float32)), uniform=lambda shape, minval=0, maxval=None, dtype=float32, **k: _C.Tensor((_np.random.randint(minval, maxval, shape) if dtype in (int32, int64) else _np.random.uniform(minval, 1 if maxval is None else maxval, shape)).astype(dtype)), shuffle=lambda x, **k: _C.Tensor(_np.random.permutation(_K(x)._d)), truncated_normal=lambda shape, **k: _C.Tensor(_np.random.randn(*shape).astype(_np.float32)))
_F = _keras.F
nn = _space('nn', relu=lambda x: _F.relu(_K(x)), sigmoid=lambda x: _K(x).sigmoid(), tanh=lambda x: _K(x).tanh(), softmax=lambda x, axis=-1: _K(x).softmax(axis), leaky_relu=lambda x, alpha=0.2: _F.leaky_relu(_K(x), alpha), sigmoid_cross_entropy_with_logits=lambda labels, logits: _F.binary_cross_entropy_with_logits(logits, _K(labels), reduction='none'), sparse_softmax_cross_entropy_with_logits=lambda labels, logits: _F.cross_entropy(logits, _K(labels).long(), reduction='none'), softmax_cross_entropy_with_logits=lambda labels, logits: -(logits.log_softmax(-1) * _K(labels)).sum(-1), dropout=lambda x, rate: _F.dropout(x, rate))
math = _space('math', **{k: globals()[k] for k in 'reduce_sum reduce_mean reduce_max reduce_min exp log sqrt square sin cos tanh sigmoid add subtract multiply divide pow argmax equal greater less maximum minimum'.split()}, abs=abs, confusion_matrix=lambda y, p, **k: constant(_np.histogram2d(_K(y)._d, _K(p)._d, bins=int(max(_K(y)._d.max(), _K(p)._d.max())) + 1)[0].astype(int)))
linalg = _space('linalg', matmul=matmul, inv=lambda x: _K(x).inverse(), det=lambda x: _K(x).det(), norm=lambda x, **k: _K(x).norm(), eye=eye)
config = _space('config', list_physical_devices=lambda *a: [], experimental=_types.SimpleNamespace(list_physical_devices=lambda *a: [], set_memory_growth=lambda *a: None))
test = _space('test', is_gpu_available=lambda *a: False, gpu_device_name=lambda: '')
losses = _keras.losses


class Dataset:
    _rows = True

    def __init__(self, make, n):
        self.make, self.n = make, n

    @staticmethod
    def from_tensor_slices(x):
        many = isinstance(x, tuple)
        ts = [_np.asarray(_K(i)._d) for i in (x if many else (x,))]
        return Dataset(lambda: (tuple(_C.Tensor(_np.asarray(t[i])) for t in ts) if many else _C.Tensor(_np.asarray(ts[0][i])) for i in range_(len(ts[0]))), len(ts[0]))

    def _next(self, f, n=None):
        make = self.make
        return Dataset(lambda: f(make()), self.n if n is None else n)

    def shuffle(self, *a, **k):
        def f(it):
            rows = list(it)
            return (rows[i] for i in _np.random.permutation(len(rows)))
        return self._next(f)

    def batch(self, size, drop_remainder=False, **k):
        def f(it):
            rows = []
            glue = lambda r: tuple(_C.stack(list(x)) for x in zip(*r)) if isinstance(r[0], tuple) else _C.stack(r)
            for x in it:
                rows.append(x)
                if len(rows) == size:
                    yield glue(rows)
                    rows = []
            if rows and not drop_remainder:
                yield glue(rows)
        return self._next(f, -(-self.n // size))

    def map(self, g, *a, **k):
        return self._next(lambda it: (g(*x) if isinstance(x, tuple) else g(x) for x in it))

    def take(self, n):
        import itertools
        return self._next(lambda it: itertools.islice(it, n), min(n, self.n))

    def skip(self, n):
        import itertools
        return self._next(lambda it: itertools.islice(it, n, None), self.n - n)

    def repeat(self, n=1):
        make = self.make
        return Dataset(lambda: (x for _ in range_(n or 1) for x in make()), self.n * (n or 1))

    def prefetch(self, *a):
        return self

    cache = prefetch

    def as_numpy_iterator(self):
        return (tuple(i.numpy() for i in x) if isinstance(x, tuple) else x.numpy() for x in self)

    def __iter__(self):
        return iter(self.make())

    def __len__(self):
        return self.n


data = _space('data', Dataset=Dataset, AUTOTUNE=-1, experimental=_types.SimpleNamespace(AUTOTUNE=-1))
keras = _space('keras', __path__=[], __version__='3.6.0', **_keras.PARTS)
_keras.install('tensorflow.keras')
initializers, optimizers, metrics = _keras.initializers, _keras.optimizers, _keras.metrics
newaxis = None
