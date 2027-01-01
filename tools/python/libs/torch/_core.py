"""A small torch in numpy: tensors that remember how they were made, so they can learn."""
import builtins
import math
import numpy as np
import gn_fast

float32, float64, float16, bfloat16, int64, int32, int16, int8, uint8 = np.float32, np.float64, np.float16, np.float32, np.int64, np.int32, np.int16, np.int8, np.uint8
float, double, half, long, int, short, bool = float32, float64, float16, int64, int32, int16, np.bool_
_NAMES = {'float32': 'torch.float32', 'int64': 'torch.int64', 'float64': 'torch.float64', 'bool': 'torch.bool', 'int32': 'torch.int32', 'uint8': 'torch.uint8', 'float16': 'torch.float16'}


class _Grad:
    on = True


class dtype:
    """How a kind of number is shown: torch.float32."""
    def __init__(self, t):
        self.t = np.dtype(t)

    def __repr__(self):
        return _NAMES.get(self.t.name, 'torch.' + self.t.name)

    def __eq__(self, o):
        return np.dtype(o.t if isinstance(o, dtype) else o) == self.t

    def __hash__(self):
        return hash(self.t)

    is_floating_point = property(lambda s: s.t.kind == 'f')


def _np(t):
    return None if t is None else t.t if isinstance(t, dtype) else t


class Size(tuple):
    def __repr__(self):
        return 'torch.Size(%s)' % list(self)

    def numel(self):
        return builtins.int(np.prod(self)) if self else 1


class device:
    def __init__(self, type='cpu', index=None):
        self.type, self.index = str(type).split(':')[0], index

    def __repr__(self):
        return "device(type='%s')" % self.type

    def __str__(self):
        return self.type

    def __eq__(self, o):
        return str(self) == str(o)


def _fit(g, shape):
    """A gradient has the shape of the thing it belongs to."""
    while g.ndim > len(shape):
        g = g.sum(0)
    for i, n in enumerate(shape):
        if n == 1 and g.shape[i] != 1:
            g = g.sum(i, keepdims=True)
    return g


def _raw(x):
    return x._d if isinstance(x, Tensor) else x


class Tensor:
    __array_priority__ = 100

    def __init__(self, data=None, *more, requires_grad=False, _from=(), _back=None, _name=''):
        if more or isinstance(data, builtins.int) and _back is None and not _from:
            data = np.zeros((data, *more), np.float32)
        d = data._d if isinstance(data, Tensor) else np.asarray([] if data is None else data)
        if not isinstance(data, (np.ndarray, np.generic, Tensor)) and d.dtype == np.float64:
            d = d.astype(np.float32)
        self._d, self.grad, self.requires_grad, self._from, self._back, self._name = d, None, requires_grad, _from, _back, _name
        self._hooks = []

    # ---- looks
    @property
    def shape(self):
        return Size(self._d.shape)

    def size(self, i=None):
        return self.shape if i is None else self._d.shape[i]

    dtype = property(lambda s: dtype(s._d.dtype))
    ndim = property(lambda s: s._d.ndim)
    device = property(lambda s: device('cpu'))
    is_leaf = property(lambda s: s._back is None)
    layout, is_cuda = 'torch.strided', False

    @property
    def data(self):
        t = Tensor(self._d)
        return t

    @data.setter
    def data(self, v):
        self._d = _raw(v)

    @property
    def grad_fn(self):
        return None if self._back is None else '<%sBackward0>' % self._name

    def dim(self):
        return self._d.ndim

    def numel(self):
        return self._d.size

    nelement = numel

    def __len__(self):
        return len(self._d)

    def __repr__(self):
        k = self._d.dtype.kind
        with np.printoptions(precision=4, suppress=True, threshold=200, edgeitems=3, floatmode='maxprec_equal' if k == 'f' and self._d.size and not np.all(self._d == np.round(self._d)) else 'maxprec'):
            s = np.array2string(self._d, separator=', ', prefix='tensor(')
        tail = [] if self._d.dtype in (np.float32, np.int64, np.bool_) else ['dtype=%r' % self.dtype]
        if self._back is not None:
            tail.append('grad_fn=<%sBackward0>' % self._name)
        elif self.requires_grad:
            tail.append('requires_grad=True')
        return ('Parameter containing:\n' if type(self).__name__ == 'Parameter' else '') + 'tensor(%s%s)' % (s, ''.join(', ' + t for t in tail))

    def __format__(self, f):
        return format(self._d.item(), f) if self._d.size == 1 and f else repr(self)

    def item(self):
        if self._d.size != 1:
            raise RuntimeError('a Tensor with %d elements cannot be converted to Scalar' % self._d.size)
        return self._d.item()

    def tolist(self):
        return self._d.tolist()

    def numpy(self, force=False):
        if self.requires_grad and not force:
            raise RuntimeError("Can't call numpy() on Tensor that requires grad. Use tensor.detach().numpy() instead.")
        return self._d

    def __array__(self, dtype=None, copy=None):
        return self._d if dtype is None else self._d.astype(dtype)

    def __float__(self):
        return builtins.float(self.item())

    def __int__(self):
        return builtins.int(self.item())

    def __index__(self):
        return builtins.int(self.item())

    def __bool__(self):
        if self._d.size != 1:
            raise RuntimeError('Boolean value of Tensor with more than one value is ambiguous')
        return builtins.bool(self._d.item())

    def __iter__(self):
        return (self[i] for i in range(len(self._d)))

    def __hash__(self):
        return id(self)

    # ---- learning
    def backward(self, gradient=None, retain_graph=False, **k):
        if not self.requires_grad:
            raise RuntimeError('element 0 of tensors does not require grad and does not have a grad_fn')
        if gradient is None and self._d.size != 1:
            raise RuntimeError('grad can be implicitly created only for scalar outputs')
        order, seen, todo = [], set(), [(self, False)]
        while todo:
            t, done = todo.pop()
            if done:
                order.append(t)
            elif id(t) not in seen:
                seen.add(id(t))
                todo.append((t, True))
                todo.extend((p, False) for p in t._from if p.requires_grad and id(p) not in seen)
        grads = {id(self): np.ones_like(self._d) if gradient is None else _raw(gradient)}
        for t in reversed(order):
            g = grads.pop(id(t), None)
            if g is None:
                continue
            if t._back is None or getattr(t, '_keep', False):
                t.grad = Tensor(g.astype(t._d.dtype)) if t.grad is None else Tensor(t.grad._d + g)
            if t._back is not None:
                for p, q in zip(t._from, t._back(g)):
                    if p.requires_grad and q is not None:
                        if q.__class__ is not np.ndarray:
                            q = np.asarray(q)
                        if q.shape != p._d.shape:
                            q = _fit(q, p._d.shape)
                        n = id(p)
                        grads[n] = grads[n] + q if n in grads else q

    def retain_grad(self):
        self._keep = True

    def requires_grad_(self, on=True):
        self.requires_grad = on
        return self

    def zero_grad(self):
        self.grad = None

    def detach(self):
        return Tensor(self._d)

    def detach_(self):
        self._from, self._back, self.requires_grad = (), None, False
        return self

    def clone(self):
        return _op(self._d.copy(), (self,), lambda g: (g,), 'Clone')

    def register_hook(self, f):
        pass

    # ---- kinds and places
    def to(self, *a, **k):
        t = next((x for x in [*a, *k.values()] if isinstance(x, (dtype, type, np.dtype))), None)
        return self if t is None else self.type(t)

    def type(self, t=None):
        if t is None:
            return 'torch.FloatTensor' if self._d.dtype == np.float32 else 'torch.LongTensor'
        t = _np(t)
        return _op(self._d.astype(t), (self,), lambda g: (g,), 'To') if np.dtype(t).kind == 'f' else Tensor(self._d.astype(t))

    def cpu(self, *a, **k):
        return self

    cuda = contiguous = pin_memory = cpu

    def float(self):
        return self.type(np.float32)

    def double(self):
        return self.type(np.float64)

    def long(self):
        return Tensor(self._d.astype(np.int64))

    def int(self):
        return Tensor(self._d.astype(np.int32))

    def bool(self):
        return Tensor(self._d.astype(np.bool_))

    def is_floating_point(self):
        return self._d.dtype.kind == 'f'

    def new_zeros(self, *s, **k):
        return zeros(*s)

    def new_tensor(self, d, **k):
        return tensor(d)

    # ---- sums
    def __add__(self, o):
        return _op(self._d + _num(o, self), _pair(self, o), lambda g: (g, g), 'Add')

    __radd__ = __add__

    def __sub__(self, o):
        return _op(self._d - _num(o, self), _pair(self, o), lambda g: (g, -g), 'Sub')

    def __rsub__(self, o):
        return _op(_num(o, self) - self._d, (self,), lambda g: (-g,), 'Rsub')

    def __mul__(self, o):
        a, b = self._d, _num(o, self)
        return _op(a * b, _pair(self, o), lambda g: (g * b, g * a), 'Mul')

    __rmul__ = __mul__

    def __truediv__(self, o):
        a, b = self._d, _num(o, self)
        a = a.astype(np.float32) if a.dtype.kind != 'f' else a
        return _op((a / b).astype(a.dtype) if not isinstance(o, Tensor) else a / b, _pair(self, o), lambda g: (g / b, -g * a / (b * b)), 'Div')

    def __rtruediv__(self, o):
        a = self._d
        b = _num(o, self)
        return _op(b / a, (self,), lambda g: (-g * b / (a * a),), 'Div')

    def __pow__(self, n):
        a, b = self._d, _num(n, self)
        out = a ** b
        return _op(out, _pair(self, n), lambda g: (g * b * a ** (b - 1), g * out * np.log(np.maximum(a, 1e-12)) if isinstance(n, Tensor) else None), 'Pow')

    def __rpow__(self, b):
        out = np.power(builtins.float(b), self._d).astype(self._d.dtype if self._d.dtype.kind == 'f' else np.float32)
        return _op(out, (self,), lambda g: (g * out * math.log(b),), 'Pow')

    def __floordiv__(self, o):
        return Tensor(self._d // _raw(o))

    def __mod__(self, o):
        return Tensor(self._d % _raw(o))

    def __neg__(self):
        return _op(-self._d, (self,), lambda g: (-g,), 'Neg')

    def __abs__(self):
        return self.abs()

    def __matmul__(self, o):
        return matmul(self, o)

    def _cmp(f):
        return lambda self, o: Tensor(f(self._d, _raw(o)))

    __eq__, __ne__, __lt__, __le__, __gt__, __ge__, __and__, __or__, __xor__ = map(_cmp, (np.equal, np.not_equal, np.less, np.less_equal, np.greater, np.greater_equal, np.bitwise_and, np.bitwise_or, np.bitwise_xor))
    eq, ne, lt, le, gt, ge = __eq__, __ne__, __lt__, __le__, __gt__, __ge__

    def __invert__(self):
        return Tensor(~self._d)

    def _in(f):
        def g(self, o, **k):
            if self.requires_grad and self._back is None and _Grad.on:
                raise RuntimeError('a leaf Variable that requires grad is being used in an in-place operation.')
            n = f(self, o, **k)
            self._d = n._d.astype(self._d.dtype)
            self._from, self._back, self._name, self.requires_grad = n._from, n._back, n._name, self.requires_grad or n.requires_grad
            return self
        return g

    __iadd__, __isub__, __imul__, __itruediv__ = _in(lambda a, b: a + b), _in(lambda a, b: a - b), _in(lambda a, b: a * b), _in(lambda a, b: a / b)
    add_, sub_, mul_, div_ = _in(lambda a, b, alpha=1: a + b * alpha), _in(lambda a, b, alpha=1: a - b * alpha), __imul__, __itruediv__

    def zero_(self):
        self._d = np.zeros_like(self._d)
        return self

    def fill_(self, v):
        self._d = np.full_like(self._d, v)
        return self

    def copy_(self, o):
        self._d = np.broadcast_to(_raw(o), self._d.shape).astype(self._d.dtype).copy()
        return self

    def normal_(self, mean=0, std=1):
        self._d = (np.random.randn(*self._d.shape) * std + mean).astype(self._d.dtype)
        return self

    def uniform_(self, a=0, b=1):
        self._d = np.random.uniform(a, b, self._d.shape).astype(self._d.dtype)
        return self

    def clamp_(self, min=None, max=None):
        self._d = np.clip(self._d, min, max)
        return self

    def __getitem__(self, i):
        i = tuple(_raw(x) for x in i) if isinstance(i, tuple) else _raw(i)
        shape = self._d.shape

        def back(g):
            z = np.zeros(shape, g.dtype)
            np.add.at(z, i, g)
            return (z,)
        return _op(self._d[i], (self,), back, 'Select')

    def __setitem__(self, i, v):
        i = tuple(_raw(x) for x in i) if isinstance(i, tuple) else _raw(i)
        self._d = self._d.copy()
        self._d[i] = _raw(v)

    # ---- shapes
    def reshape(self, *s):
        s = tuple(s[0]) if len(s) == 1 and isinstance(s[0], (tuple, list)) else s
        old = self._d.shape
        try:
            return _op(self._d.reshape([builtins.int(x) for x in s]), (self,), lambda g: (g.reshape(old),), 'View')
        except ValueError:
            raise RuntimeError("shape '%s' is invalid for input of size %d" % (list(s), self._d.size))

    view = reshape

    def view_as(self, o):
        return self.reshape(o.shape)

    def flatten(self, start_dim=0, end_dim=-1):
        s = self._d.shape
        e = end_dim % builtins.max(1, len(s))
        return self.reshape(*s[:start_dim], builtins.int(np.prod(s[start_dim:e + 1])), *s[e + 1:])

    def squeeze(self, dim=None):
        old = self._d.shape
        return _op(self._d.squeeze() if dim is None else self._d.squeeze(dim) if old[dim] == 1 else self._d, (self,), lambda g: (g.reshape(old),), 'Squeeze')

    def unsqueeze(self, dim):
        old = self._d.shape
        return _op(np.expand_dims(self._d, dim), (self,), lambda g: (g.reshape(old),), 'Unsqueeze')

    def transpose(self, a, b):
        return _op(np.swapaxes(self._d, a, b), (self,), lambda g: (np.swapaxes(g, a, b),), 'Transpose')

    swapaxes = transpose

    def t(self):
        return self.transpose(0, 1) if self._d.ndim > 1 else self

    T = property(lambda s: s.permute(*range(s._d.ndim)[::-1]))
    mT = property(lambda s: s.transpose(-1, -2))

    def permute(self, *d):
        d = tuple(d[0]) if len(d) == 1 and isinstance(d[0], (tuple, list)) else d
        return _op(self._d.transpose(d), (self,), lambda g: (g.transpose(np.argsort(d)),), 'Permute')

    def expand(self, *s):
        s = tuple(s[0]) if len(s) == 1 and isinstance(s[0], (tuple, list)) else s
        pad = (1,) * (len(s) - self._d.ndim) + self._d.shape
        return _op(np.broadcast_to(self._d, [n if n != -1 else m for n, m in zip(s, pad)]).copy(), (self,), lambda g: (g,), 'Expand')

    def expand_as(self, o):
        return self.expand(*o.shape)

    def repeat(self, *s):
        s = tuple(s[0]) if len(s) == 1 and isinstance(s[0], (tuple, list)) else s
        return cat([cat([self.reshape(*((1,) * (len(s) - self._d.ndim) + self._d.shape))] * s[0], 0)] * 1, 0) if len(s) == 1 else Tensor(np.tile(self._d, s))

    def chunk(self, n, dim=0):
        return split(self, -(-self._d.shape[dim] // n), dim)

    def split(self, n, dim=0):
        return split(self, n, dim)

    def unbind(self, dim=0):
        return tuple(self.select(dim, i) for i in range(self._d.shape[dim]))

    def select(self, dim, i):
        return self[(slice(None),) * (dim % self._d.ndim) + (i,)]

    def narrow(self, dim, start, n):
        return self[(slice(None),) * dim + (slice(start, start + n),)]

    def masked_fill(self, m, v):
        m = _raw(m)
        return _op(np.where(m, np.asarray(v, self._d.dtype), self._d), (self,), lambda g: (np.where(m, 0, g),), 'MaskedFill')

    def gather(self, dim, index):
        i = _raw(index)
        d = self._d

        def back(g):
            z = np.zeros_like(d)
            at = list(np.indices(i.shape))
            at[dim] = i
            np.add.at(z, tuple(at), g)
            return (z,)
        return _op(np.take_along_axis(d, i, dim), (self,), back, 'Gather')

    def scatter_(self, dim, index, src):
        d = self._d.copy()
        np.put_along_axis(d, _raw(index), _raw(src), dim)
        self._d = d
        return self

    # ---- over all
    def sum(self, dim=None, keepdim=False, **k):
        dim = tuple(dim) if isinstance(dim, list) else dim
        s = self._d.shape
        d = self._d.astype(np.int64) if self._d.dtype.kind in 'bu' else self._d

        def back(g):
            if dim is not None and not keepdim:
                g = np.expand_dims(g, dim)
            return (np.broadcast_to(g, s),)
        return _op(np.asarray(d.sum(axis=dim, keepdims=keepdim)), (self,), back, 'Sum')

    def mean(self, dim=None, keepdim=False, **k):
        if self._d.dtype.kind != 'f':
            raise RuntimeError('mean(): could not infer output dtype. Input dtype must be either a floating point or complex dtype.')
        dim = tuple(dim) if isinstance(dim, list) else dim
        n = self._d.size if dim is None else np.prod([self._d.shape[i] for i in (dim if isinstance(dim, tuple) else (dim,))])
        t = self.sum(dim, keepdim) / builtins.float(n)
        t._name = 'Mean'
        return t

    def var(self, dim=None, unbiased=True, keepdim=False, correction=None, **k):
        n = self._d.size if dim is None else self._d.shape[dim]
        c = correction if correction is not None else 1 if unbiased else 0
        return ((self - self.mean(dim, True) if dim is not None else self - self.mean()) ** 2).sum(dim, keepdim) / builtins.float(builtins.max(1, n - c))

    def std(self, dim=None, unbiased=True, keepdim=False, **k):
        return self.var(dim, unbiased, keepdim, **k).sqrt()

    def prod(self, dim=None, **k):
        d, out = self._d, np.asarray(self._d.prod(axis=dim))
        return _op(out, (self,), lambda g: ((g if dim is None else np.expand_dims(g, dim)) * (out if dim is None else np.expand_dims(out, dim)) / np.where(d == 0, 1e-12, d),), 'Prod')

    def _best(name, pick, arg):
        def f(self, dim=None, keepdim=False, other=None):
            if isinstance(dim, Tensor):
                other, dim = dim, None
            if other is not None:
                m = (np.maximum if name == 'Max' else np.minimum)(self._d, other._d)
                return _op(m, (self, other), lambda g: (g * (self._d == m), g * (self._d != m)), name + 'imum')
            d = self._d
            if dim is None:
                out, i = np.asarray(pick(d)), np.unravel_index(arg(d), d.shape) if d.size else ()

                def back(g):
                    z = np.zeros_like(d)
                    z[i] = g
                    return (z,)
                return _op(out, (self,), back, name)
            i = np.expand_dims(arg(d, axis=dim), dim)

            def back(g):
                z = np.zeros_like(d)
                np.put_along_axis(z, i, g if keepdim else np.expand_dims(g, dim), dim)
                return (z,)
            v = np.take_along_axis(d, i, dim)
            return _Pair(_op(v if keepdim else v.squeeze(dim), (self,), back, name), Tensor(i if keepdim else i.squeeze(dim)))
        return f

    max, min = _best('Max', np.max, np.argmax), _best('Min', np.min, np.argmin)
    amax, amin = (lambda s, dim=None, keepdim=False: s.max(dim, keepdim)[0] if dim is not None else s.max()), (lambda s, dim=None, keepdim=False: s.min(dim, keepdim)[0] if dim is not None else s.min())

    def argmax(self, dim=None, keepdim=False):
        return Tensor(np.asarray(self._d.argmax(axis=dim)) if not keepdim else np.expand_dims(self._d.argmax(axis=dim), dim))

    def argmin(self, dim=None, keepdim=False):
        return Tensor(np.asarray(self._d.argmin(axis=dim)))

    def argsort(self, dim=-1, descending=False):
        i = np.argsort(self._d, axis=dim, kind='stable')
        return Tensor(np.flip(i, dim).copy() if descending else i)

    def sort(self, dim=-1, descending=False):
        i = self.argsort(dim, descending)
        return _Pair(self.gather(dim % self._d.ndim, i), i)

    def topk(self, k, dim=-1, largest=True):
        i = self.argsort(dim, largest)._d
        i = Tensor(np.take(i, range(k), axis=dim))
        return _Pair(self.gather(dim % self._d.ndim, i), i)

    def median(self, dim=None):
        return Tensor(np.sort(self._d.ravel())[(self._d.size - 1) // 2])

    def all(self, *a):
        return Tensor(np.asarray(self._d.all(*a)))

    def any(self, *a):
        return Tensor(np.asarray(self._d.any(*a)))

    def cumsum(self, dim):
        return _op(np.cumsum(self._d, axis=dim), (self,), lambda g: (np.flip(np.cumsum(np.flip(g, dim), axis=dim), dim),), 'Cumsum')

    def norm(self, p=2, dim=None, keepdim=False):
        return (self ** 2).sum(dim, keepdim).sqrt() if p in (2, 'fro', None) else (self.abs() ** p).sum(dim, keepdim) ** (1 / p)

    def dot(self, o):
        return (self * o).sum()

    def mm(self, o):
        return matmul(self, o)

    matmul = bmm = mv = mm

    def unique(self, **k):
        return Tensor(np.unique(self._d))

    def nonzero(self, **k):
        return Tensor(np.argwhere(self._d))

    def tril(self, k=0):
        return Tensor(np.tril(self._d, k))

    def triu(self, k=0):
        return Tensor(np.triu(self._d, k))

    def diag(self, k=0):
        return Tensor(np.diag(self._d, k))

    def outer(self, o):
        return self.unsqueeze(1) * o.unsqueeze(0)

    def inverse(self):
        return Tensor(np.linalg.inv(self._d))

    def det(self):
        return Tensor(np.asarray(np.linalg.det(self._d)))

    def clamp(self, min=None, max=None):
        d = self._d
        return _op(np.clip(d, min, max), (self,), lambda g: (g * ((d >= (min if min is not None else -np.inf)) & (d <= (max if max is not None else np.inf))),), 'Clamp')

    clip = clamp

    def softmax(self, dim=-1, **k):
        e = np.exp(self._d - self._d.max(axis=dim, keepdims=True))
        p = e / e.sum(axis=dim, keepdims=True)
        return _op(p, (self,), lambda g: (p * (g - (g * p).sum(axis=dim, keepdims=True)),), 'Softmax')

    def log_softmax(self, dim=-1, **k):
        m = self._d - self._d.max(axis=dim, keepdims=True)
        out = m - np.log(np.exp(m).sum(axis=dim, keepdims=True))
        return _op(out, (self,), lambda g: (g - np.exp(out) * g.sum(axis=dim, keepdims=True),), 'LogSoftmax')


class _Pair(tuple):
    def __new__(cls, a, b):
        return tuple.__new__(cls, (a, b))

    values, indices = property(lambda s: s[0]), property(lambda s: s[1])

    def __repr__(self):
        return 'torch.return_types(\nvalues=%r,\nindices=%r)' % tuple(self)


def _num(o, like):
    if isinstance(o, Tensor):
        return o._d
    if isinstance(o, np.ndarray):
        return o
    return np.asarray(o, like._d.dtype) if like._d.dtype.kind == 'f' else np.asarray(o, np.float32) if isinstance(o, builtins.float) else o


def _pair(a, b):
    return (a, b) if isinstance(b, Tensor) else (a,)


def _op(d, parents, back, name):
    on = _Grad.on and builtins.any(p.requires_grad for p in parents)
    return Tensor(d if isinstance(d, np.ndarray) else np.asarray(d), requires_grad=on, _from=parents if on else (), _back=back if on else None, _name=name)


def _curve(name, f, df):
    """A curve and its slope: df(x, y)."""
    def g(self, *a, **k):
        x = self._d.astype(np.float32) if self._d.dtype.kind != 'f' else self._d
        y = f(x)
        return _op(y.astype(x.dtype), (self,), lambda g: (g * df(x, y),), name)
    return g


for _n, _f, _d in [('exp', np.exp, lambda x, y: y), ('log', lambda x: np.log(x), lambda x, y: 1 / x), ('log2', np.log2, lambda x, y: 1 / (x * math.log(2))), ('log10', np.log10, lambda x, y: 1 / (x * math.log(10))), ('log1p', np.log1p, lambda x, y: 1 / (1 + x)), ('sqrt', np.sqrt, lambda x, y: 0.5 / np.maximum(y, 1e-12)), ('rsqrt', lambda x: 1 / np.sqrt(x), lambda x, y: -0.5 * y / x), ('sin', np.sin, lambda x, y: np.cos(x)), ('cos', np.cos, lambda x, y: -np.sin(x)), ('tan', np.tan, lambda x, y: 1 + y * y), ('atan', np.arctan, lambda x, y: 1 / (1 + x * x)),
                   ('tanh', np.tanh, lambda x, y: 1 - y * y), ('sigmoid', lambda x: 1 / (1 + np.exp(-np.clip(x, -60, 60))), lambda x, y: y * (1 - y)), ('relu', lambda x: np.maximum(x, 0), lambda x, y: x > 0), ('abs', np.abs, lambda x, y: np.sign(x)), ('square', np.square, lambda x, y: 2 * x), ('reciprocal', lambda x: 1 / x, lambda x, y: -y * y), ('floor', np.floor, lambda x, y: 0 * x), ('ceil', np.ceil, lambda x, y: 0 * x), ('sign', np.sign, lambda x, y: 0 * x), ('erf', lambda x: np.vectorize(math.erf)(x) if x.size else x, lambda x, y: 2 / math.sqrt(math.pi) * np.exp(-x * x))]:
    setattr(Tensor, _n, _curve(_n.title(), _f, _d))
Tensor.round = lambda s, decimals=0: Tensor(np.round(s._d, decimals))
Tensor.isnan = lambda s: Tensor(np.isnan(s._d))
Tensor.isinf = lambda s: Tensor(np.isinf(s._d))
Tensor.relu = lambda s, *a, **k: _op(gn_fast.relu(s._d), (s,), lambda g: (gn_fast.relu_back(s._d, g),), 'Relu')
Tensor.relu_ = Tensor.relu


def matmul(a, b):
    x, y = a._d, b._d
    try:
        out = np.asarray(gn_fast.matmul(x, y))
    except ValueError:
        raise RuntimeError('mat1 and mat2 shapes cannot be multiplied (%s and %s)' % ('x'.join(map(str, x.shape)), 'x'.join(map(str, y.shape))))
    if out.dtype.kind == 'f' and x.dtype != y.dtype:
        raise RuntimeError('expected m1 and m2 to have the same dtype, but got: %r != %r' % (a.dtype, b.dtype))

    def back(g):
        if x.ndim == 1 and y.ndim == 1:
            return g * y, g * x
        if y.ndim == 1:
            return np.expand_dims(g, -1) * y, (np.swapaxes(x, -1, -2) @ np.expand_dims(g, -1)).squeeze(-1)
        if x.ndim == 1:
            return (np.expand_dims(g, -2) @ np.swapaxes(y, -1, -2)).squeeze(-2), np.outer(x, g)
        return gn_fast.matmul(g, np.swapaxes(y, -1, -2)) if a.requires_grad else None, gn_fast.matmul(np.swapaxes(x, -1, -2), g) if b.requires_grad else None
    return _op(out, (a, b), back, 'Mm')


def tensor(data, dtype=None, requires_grad=False, device=None):
    if isinstance(data, Tensor):
        data = data._d
    if isinstance(data, (list, tuple)) and len(data) and isinstance(data[0], Tensor):
        data = [x._d for x in data]
    d = np.array(data)
    if dtype is not None:
        d = d.astype(_np(dtype))
    elif d.dtype == np.float64 and not isinstance(data, np.ndarray):
        d = d.astype(np.float32)
    elif d.dtype == np.int32:
        d = d.astype(np.int64)
    if d.dtype == object:
        raise ValueError('expected sequence of equal length')
    if requires_grad and d.dtype.kind != 'f':
        raise RuntimeError('Only Tensors of floating point and complex dtype can require gradients')
    return Tensor(d, requires_grad=requires_grad)


def _shape(s):
    return tuple(builtins.int(x) for x in (s[0] if len(s) == 1 and isinstance(s[0], (tuple, list)) else s))


def _filled(f):
    def make(*s, dtype=None, requires_grad=False, device=None, generator=None, out=None):
        d = f(_shape(s))
        return Tensor(d.astype(_np(dtype) or d.dtype), requires_grad=requires_grad)
    return make


zeros, ones, empty = _filled(lambda s: np.zeros(s, np.float32)), _filled(lambda s: np.ones(s, np.float32)), _filled(lambda s: np.zeros(s, np.float32))
rand, randn = _filled(lambda s: np.asarray(np.random.rand(*s), np.float32)), _filled(lambda s: np.asarray(np.random.randn(*s), np.float32))


def _like(f):
    return lambda t, dtype=None, requires_grad=False, **k: f(*t.shape, dtype=dtype or t._d.dtype, requires_grad=requires_grad) if t._d.ndim else Tensor(f(1)._d.reshape(()), requires_grad=requires_grad)


zeros_like, ones_like, rand_like, randn_like, empty_like = map(_like, (zeros, ones, rand, randn, empty))


def full(size, v, dtype=None, **k):
    d = np.full(size, v)
    return Tensor(d.astype(_np(dtype) or (np.float32 if d.dtype == np.float64 else d.dtype)))


def full_like(t, v, **k):
    return Tensor(np.full_like(t._d, v))


def randint(low, high=None, size=None, dtype=None, **k):
    if size is None:
        low, high, size = 0, low, high
    elif high is None:
        low, high = 0, low
    return Tensor(np.random.randint(low, high, size).astype(_np(dtype) or np.int64))


def randperm(n, **k):
    return Tensor(np.random.permutation(n).astype(np.int64))


def normal(mean=0., std=1., size=None, **k):
    return Tensor(np.asarray(np.random.normal(_raw(mean), _raw(std), size), np.float32))


def arange(a, b=None, step=1, dtype=None, requires_grad=False, **k):
    a, b = (0, a) if b is None else (a, b)
    d = np.arange(a, b, step)
    return Tensor(d.astype(_np(dtype) or (np.float32 if d.dtype.kind == 'f' else np.int64)), requires_grad=requires_grad)


def linspace(a, b, steps=100, requires_grad=False, **k):
    return Tensor(np.linspace(a, b, steps, dtype=np.float32), requires_grad=requires_grad)


def logspace(a, b, steps=100, **k):
    return Tensor(np.logspace(a, b, steps, dtype=np.float32))


def eye(n, m=None, **k):
    return Tensor(np.eye(n, m, dtype=np.float32))


def from_numpy(a):
    return Tensor(a)


def as_tensor(d, dtype=None, **k):
    return d if isinstance(d, Tensor) and dtype is None else tensor(d, dtype)


asarray = as_tensor


def cat(ts, dim=0, **k):
    ts = list(ts)
    at = np.cumsum([t._d.shape[dim] for t in ts])[:-1]
    return _op(np.concatenate([t._d for t in ts], dim), tuple(ts), lambda g: np.split(g, at, dim), 'Cat')


concat = concatenate = cat


def stack(ts, dim=0, **k):
    return cat([t.unsqueeze(dim) for t in ts], dim)


hstack = lambda ts: cat(ts, 0 if ts[0]._d.ndim == 1 else 1)
vstack = lambda ts: cat([t.unsqueeze(0) if t._d.ndim == 1 else t for t in ts], 0)


def split(t, n, dim=0):
    out, i, size = [], 0, t._d.shape[dim]
    for k in n if isinstance(n, (list, tuple)) else [n] * (-(-size // n)):
        out.append(t[(slice(None),) * (dim % t._d.ndim) + (slice(i, i + k),)])
        i += k
    return tuple(out)


def chunk(t, n, dim=0):
    return t.chunk(n, dim)


def where(c, a=None, b=None):
    m = _raw(c)
    if a is None:
        return tuple(Tensor(i) for i in np.nonzero(m))
    ps = [x for x in (a, b) if isinstance(x, Tensor)]
    d = np.where(m, _raw(a), _raw(b))
    return _op(d.astype(ps[0]._d.dtype) if ps else d, tuple(ps), lambda g: [np.where(m, g, 0) if x is a else np.where(m, 0, g) for x in ps], 'Where')


def einsum(how, *ts):
    ts = ts[0] if len(ts) == 1 and isinstance(ts[0], (list, tuple)) else ts
    left, _, right = how.replace(' ', '').partition('->')
    names = left.split(',')
    ds = [t._d for t in ts]

    def back(g):
        out = []
        for i, t in enumerate(ts):
            others = [n for j, n in enumerate(names) if j != i]
            have = set(right).union(*others) if others else set(right)
            miss = [c for c in names[i] if c not in have]
            q = np.einsum(','.join([right] + others) + '->' + ''.join(c for c in names[i] if c not in miss), g, *[d for j, d in enumerate(ds) if j != i])
            for k, c in enumerate(names[i]):
                if c in miss:
                    q = np.repeat(np.expand_dims(q, k), ds[i].shape[k], k)
            out.append(q)
        return out
    return _op(np.einsum(how, *ds), tuple(ts), back, 'Einsum')


def meshgrid(*ts, indexing='ij'):
    return tuple(Tensor(x) for x in np.meshgrid(*[t._d for t in (ts[0] if len(ts) == 1 and isinstance(ts[0], (list, tuple)) else ts)], indexing=indexing))


def multinomial(p, n, replacement=False, **k):
    q = p._d if p._d.ndim > 1 else p._d[None]
    out = np.stack([np.random.choice(len(r), n, replace=replacement, p=r.astype(np.float64) / r.astype(np.float64).sum()) for r in q])
    return Tensor(out if p._d.ndim > 1 else out[0])


def bernoulli(p, **k):
    return Tensor((np.random.rand(*p._d.shape) < p._d).astype(np.float32))


def allclose(a, b, rtol=1e-5, atol=1e-8):
    return builtins.bool(np.allclose(a._d, b._d, rtol, atol))


def equal(a, b):
    return a._d.shape == b._d.shape and builtins.bool((a._d == b._d).all())


class _Quiet:
    def __init__(self, on=False):
        self.on = on

    def __enter__(self):
        self.was, _Grad.on = _Grad.on, self.on
        return self

    def __exit__(self, *a):
        _Grad.on = self.was
        return False

    def __call__(self, f=None):
        if f is None:
            return self
        import functools

        @functools.wraps(f)
        def g(*a, **k):
            with _Quiet(self.on):
                return f(*a, **k)
        return g


no_grad = inference_mode = lambda f=None: _Quiet(False)(f) if callable(f) else _Quiet(False)
enable_grad = lambda f=None: _Quiet(True)(f) if callable(f) else _Quiet(True)
set_grad_enabled = lambda on: (_Quiet(on), setattr(_Grad, 'on', on))[0]
is_grad_enabled = lambda: _Grad.on


def manual_seed(n):
    np.random.seed(n % (2 ** 32))
    return Generator()


class Generator:
    def __init__(self, *a):
        pass

    def manual_seed(self, n):
        np.random.seed(n % (2 ** 32))
        return self


for _n in 'exp log log2 log10 log1p sqrt rsqrt sin cos tan atan tanh sigmoid relu abs square floor ceil sign erf round isnan isinf sum mean var std prod max min argmax argmin argsort sort topk median all any cumsum norm dot mm bmm mv unique nonzero tril triu diag outer inverse det clamp clip softmax log_softmax reshape flatten squeeze unsqueeze transpose permute gather masked_fill t unbind select clone numel amax amin eq ne lt le gt ge reciprocal'.split():
    globals()[_n] = (lambda n: lambda x, *a, **k: getattr(x, n)(*a, **k))(_n)
maximum, minimum, pow, add, mul, sub, div, multiply, subtract, divide, neg = (lambda a, b: a.max(b)), (lambda a, b: a.min(b)), (lambda a, b: a ** b), (lambda a, b, alpha=1: a + b * alpha), (lambda a, b: a * b), (lambda a, b: a - b), (lambda a, b: a / b), (lambda a, b: a * b), (lambda a, b: a - b), (lambda a, b: a / b), (lambda a: -a)
empty_cache = lambda: None
