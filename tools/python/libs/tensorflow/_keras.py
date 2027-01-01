"""Keras on top of the small torch: layers, models, fit, evaluate, predict."""
import math
import sys
import types
import numpy as np
import gn_fast
import torch
from torch import nn, _core as C
from torch.nn import functional as F

T = C.Tensor
_ACT = {None: lambda x: x, 'linear': lambda x: x, 'relu': F.relu, 'sigmoid': F.sigmoid, 'tanh': F.tanh, 'softmax': lambda x: x.softmax(-1), 'gelu': F.gelu, 'elu': F.elu, 'selu': F.selu, 'swish': F.silu, 'silu': F.silu, 'softplus': F.softplus, 'leaky_relu': lambda x: F.leaky_relu(x, 0.2), 'exponential': lambda x: x.exp()}


def _act(a):
    return a if callable(a) else _ACT[a]


def _t(x):
    if isinstance(x, T):  # keeps its memory of how it was made, or nothing could learn
        return x if x._d.dtype not in (np.float64, np.uint8) else x.float()
    x = x.to_numpy() if hasattr(x, 'to_numpy') else np.asarray(x)
    return T(x.astype(np.float32) if x.dtype == np.float64 or x.dtype == np.uint8 else x)


_count = {}


def _name(cls):
    import re
    n = re.sub(r'(?<=[a-z0-9])(?=[A-Z])', '_', cls).lower()
    _count[n] = _count.get(n, 0) + 1
    return n if _count[n] == 1 else '%s_%d' % (n, _count[n] - 1)


class Node:
    """A step in a functional model: Dense(4)(inputs)."""
    def __init__(self, shape, layer=None, parents=()):
        self.shape, self.layer, self.parents = (None, *shape), layer, parents

    def __repr__(self):
        return '<KerasTensor shape=%s>' % (self.shape,)

    def __add__(self, o):
        return Add()([self, o])


class Layer(nn.Module):
    def __init__(self, name=None, input_shape=None, input_dim=None, trainable=True, dtype=None, **k):
        nn.Module.__init__(self)
        self.name = name or _name(type(self).__name__)
        self.trainable, self.built, self.first = trainable, False, (input_dim,) if input_dim else tuple(input_shape) if input_shape is not None else None

    def build(self, shape):
        pass

    def add_weight(self, shape=(), initializer='glorot_uniform', trainable=True, name=None, **k):
        shape = (shape,) if isinstance(shape, int) else tuple(shape)
        if initializer in ('zeros', 'zero'):
            d = np.zeros(shape)
        elif initializer in ('ones', 'one'):
            d = np.ones(shape)
        elif 'normal' in str(initializer):
            d = np.random.randn(*shape) * 0.05
        else:
            fan = np.prod(shape[:-1]) + (shape[-1] if shape else 1)
            d = np.random.uniform(-1, 1, shape) * math.sqrt(6 / max(1, fan if len(shape) < 3 else np.prod(shape[:-2]) * (shape[-1] + shape[-2])))
        p = nn.Parameter(np.asarray(d, np.float32), requires_grad=trainable)
        self._pars[name or 'w%d' % len(self._pars)] = p
        return p

    def out(self, shape):
        return shape

    def _ready(self, shape):
        if not self.built:
            self.build((None, *shape))
            self.built = True

    def __call__(self, x, *a, training=None, **k):
        if isinstance(x, Node) or isinstance(x, (list, tuple)) and x and isinstance(x[0], Node):
            ps = list(x) if isinstance(x, (list, tuple)) else [x]
            shape = [p.shape[1:] for p in ps] if isinstance(x, (list, tuple)) else x.shape[1:]
            if not isinstance(x, (list, tuple)):
                self._ready(shape)
            return Node(self.out(shape), self, ps)
        many = isinstance(x, (list, tuple))
        x = [_t(i) for i in x] if many else _t(x)
        if not many:
            self._ready(tuple(x.shape[1:]))
        was = self.training
        if training is not None:
            self.train(training)
        try:
            import inspect
            takes = 'training' in inspect.signature(self.call).parameters
            return self.call(x, *a, **({'training': self.training} if takes else {}), **k)
        finally:
            self.train(was)

    def call(self, x):
        return x

    @property
    def weights(self):
        return list(self.parameters())

    trainable_weights = trainable_variables = variables = weights

    def get_weights(self):
        return [p._d.copy() for p in self.parameters()]

    def set_weights(self, ws):
        for p, w in zip(self.parameters(), ws):
            p._d = np.asarray(w, np.float32)

    def count_params(self):
        return sum(p._d.size for p in self.parameters())

    def get_config(self):
        return {'name': self.name}

    def __repr__(self):
        return '<%s name=%s, built=%s>' % (type(self).__name__, self.name, self.built)


class InputLayer(Layer):
    def __init__(self, shape=None, input_shape=None, **k):
        super().__init__(input_shape=shape or input_shape, **k)


class Dense(Layer):
    def __init__(self, units, activation=None, use_bias=True, **k):
        super().__init__(**k)
        self.units, self.f, self.b = units, _act(activation), use_bias

    def build(self, s):
        self.kernel = self.add_weight((s[-1], self.units), name='kernel')
        self.bias = self.add_weight((self.units,), 'zeros', name='bias') if self.b else None

    def call(self, x):
        y = x @ self.kernel
        return self.f(y if self.bias is None else y + self.bias)

    def out(self, s):
        return (*s[:-1], self.units)


class Flatten(Layer):
    def call(self, x):
        return x.reshape(x.shape[0], -1)

    def out(self, s):
        return (int(np.prod(s)),)


class Reshape(Layer):
    def __init__(self, shape, **k):
        super().__init__(**k)
        self.s = tuple(shape)

    def call(self, x):
        return x.reshape(x.shape[0], *self.s)

    def out(self, s):
        return tuple(int(np.prod(s) / -np.prod(self.s)) if v == -1 else v for v in self.s)


class Dropout(Layer):
    def __init__(self, rate, **k):
        super().__init__(**k)
        self.rate = rate

    def call(self, x):
        return F.dropout(x, self.rate, self.training)


class Activation(Layer):
    def __init__(self, a, **k):
        super().__init__(**k)
        self.f = _act(a)

    def call(self, x):
        return self.f(x)


def _simple(name, f):
    return type(name, (Activation,), {'__init__': lambda self, *a, **k: Activation.__init__(self, f, **{x: y for x, y in k.items() if x in ('name', 'input_shape')})})


ReLU, LeakyReLU, Softmax, ELU = _simple('ReLU', F.relu), _simple('LeakyReLU', lambda x: F.leaky_relu(x, 0.3)), _simple('Softmax', lambda x: x.softmax(-1)), _simple('ELU', F.elu)


class Rescaling(Layer):
    def __init__(self, scale, offset=0., **k):
        super().__init__(**k)
        self.s, self.o = scale, offset

    def call(self, x):
        return _t(x).float() * self.s + self.o


class Normalization(Layer):
    def __init__(self, axis=-1, **k):
        super().__init__(**k)
        self.m, self.v = 0, 1

    def adapt(self, x):
        d = np.asarray(_t(x)._d, np.float32)
        self.m, self.v = d.mean(0), d.std(0) + 1e-7

    def call(self, x):
        return T((x._d - self.m) / self.v) if not x.requires_grad else (x - T(self.m)) / T(self.v)


_two = lambda v: tuple(v) if isinstance(v, (tuple, list)) else (v, v)


class Conv2D(Layer):
    def __init__(self, filters, kernel_size, strides=1, padding='valid', activation=None, use_bias=True, **k):
        super().__init__(**k)
        self.n, self.k, self.s, self.p, self.f = filters, _two(kernel_size), _two(strides), padding.lower(), _act(activation)

    def build(self, s):
        if len(s) != 4:
            raise ValueError('Input 0 of layer "%s" is incompatible with the layer: expected min_ndim=4, found ndim=%d. Full shape received: %s' % (self.name, len(s), s))
        self.kernel = self.add_weight((*self.k, s[-1], self.n), name='kernel')
        self.bias = self.add_weight((self.n,), 'zeros', name='bias')

    def call(self, x):
        x = x.permute(0, 3, 1, 2)
        if self.p == 'same':
            need = [max(0, (-(-n // s) - 1) * s + k - n) for n, s, k in zip(x.shape[2:], self.s, self.k)]
            x = F.pad(x, (need[1] // 2, need[1] - need[1] // 2, need[0] // 2, need[0] - need[0] // 2))
        return self.f((F.conv2d(x, self.kernel.permute(3, 2, 0, 1), None, self.s)).permute(0, 2, 3, 1) + self.bias)

    def out(self, s):
        return (*(-(-n // t) if self.p == 'same' else (n - k) // t + 1 for n, t, k in zip(s, self.s, self.k)), self.n)


class Conv1D(Layer):
    def __init__(self, filters, kernel_size, strides=1, padding='valid', activation=None, **k):
        super().__init__(**k)
        self.inner = Conv2D(filters, (1, kernel_size), (1, strides), 'same' if padding == 'causal' else padding, activation)

    def build(self, s):
        self.inner._ready((1, *s[1:]))

    def call(self, x):
        return self.inner(x.unsqueeze(1)).squeeze(1)

    def out(self, s):
        return self.inner.out((1, *s))[1:]


class MaxPooling2D(Layer):
    pool = staticmethod(F.max_pool2d)

    def __init__(self, pool_size=2, strides=None, padding='valid', **k):
        super().__init__(**k)
        self.k = _two(pool_size)
        self.s = _two(strides or pool_size)

    def call(self, x):
        return self.pool(x.permute(0, 3, 1, 2), self.k, self.s).permute(0, 2, 3, 1)

    def out(self, s):
        return ((s[0] - self.k[0]) // self.s[0] + 1, (s[1] - self.k[1]) // self.s[1] + 1, s[2])


class AveragePooling2D(MaxPooling2D):
    pool = staticmethod(F.avg_pool2d)


class MaxPooling1D(MaxPooling2D):
    def __init__(self, pool_size=2, strides=None, **k):
        super().__init__((1, pool_size), (1, strides or pool_size), **k)

    def call(self, x):
        return super().call(x.unsqueeze(1)).squeeze(1)

    def out(self, s):
        return super().out((1, *s))[1:]


class _Over(Layer):
    def call(self, x):
        d = tuple(range(1, x.ndim - 1))
        return x.mean(d) if 'Average' in type(self).__name__ else x.reshape(x.shape[0], -1, x.shape[-1]).max(1)[0]

    def out(self, s):
        return (s[-1],)


GlobalAveragePooling2D, GlobalMaxPooling2D, GlobalAveragePooling1D, GlobalMaxPooling1D = (type(n, (_Over,), {}) for n in ('GlobalAveragePooling2D', 'GlobalMaxPooling2D', 'GlobalAveragePooling1D', 'GlobalMaxPooling1D'))


class UpSampling2D(Layer):
    def call(self, x):
        return F.interpolate(x.permute(0, 3, 1, 2), scale_factor=2).permute(0, 2, 3, 1)

    def out(self, s):
        return (s[0] * 2, s[1] * 2, s[2])


class BatchNormalization(Layer):
    def __init__(self, axis=-1, momentum=0.99, epsilon=1e-3, **k):
        super().__init__(**k)
        self.m, self.e = momentum, epsilon

    def build(self, s):
        self.gamma, self.beta = self.add_weight((s[-1],), 'ones', name='gamma'), self.add_weight((s[-1],), 'zeros', name='beta')
        self.mm, self.mv = self.add_weight((s[-1],), 'zeros', False, name='moving_mean'), self.add_weight((s[-1],), 'ones', False, name='moving_variance')

    def call(self, x):
        if self.training:
            d = tuple(range(x.ndim - 1))
            m = x.mean(d, True)
            v = ((x - m) ** 2).mean(d, True)
            self.mm._d, self.mv._d = self.m * self.mm._d + (1 - self.m) * m._d.ravel(), self.m * self.mv._d + (1 - self.m) * v._d.ravel()
        else:
            m, v = self.mm, self.mv
        return (x - m) / (v + self.e).sqrt() * self.gamma + self.beta


class LayerNormalization(Layer):
    def build(self, s):
        self.gamma, self.beta = self.add_weight((s[-1],), 'ones', name='gamma'), self.add_weight((s[-1],), 'zeros', name='beta')

    def call(self, x):
        return F.layer_norm(x, None, self.gamma, self.beta, 1e-3)


class Embedding(Layer):
    def __init__(self, input_dim, output_dim, input_length=None, mask_zero=False, **k):
        super().__init__(**k)
        self.n, self.d = input_dim, output_dim

    def build(self, s):
        self.embeddings = self.add_weight((self.n, self.d), 'normal', name='embeddings')

    def call(self, x):
        return self.embeddings[x.long()]

    def out(self, s):
        return (*s, self.d)


class _Loop(Layer):
    kind = nn.RNN

    def __init__(self, units, activation=None, return_sequences=False, return_state=False, dropout=0, **k):
        k.pop('recurrent_dropout', None)
        super().__init__(**k)
        self.units, self.all, self.st = units, return_sequences, return_state

    def build(self, s):
        self.net = self.kind(s[-1], self.units, batch_first=True)

    def call(self, x, initial_state=None):
        y, h = self.net(x.float())
        out = y if self.all else y[:, -1]
        return [out, *(t[0] for t in (h if isinstance(h, tuple) else (h,)))] if self.st else out

    def out(self, s):
        return (s[0], self.units) if self.all else (self.units,)


SimpleRNN, LSTM, GRU = type('SimpleRNN', (_Loop,), {}), type('LSTM', (_Loop,), {'kind': nn.LSTM}), type('GRU', (_Loop,), {'kind': nn.GRU})


class Bidirectional(Layer):
    def __init__(self, layer, **k):
        super().__init__(**k)
        self.a, self.b = layer, type(layer)(layer.units, return_sequences=layer.all)

    def build(self, s):
        self.a._ready(s[1:])
        self.b._ready(s[1:])

    def call(self, x):
        y = self.b(x[:, np.arange(x.shape[1])[::-1].copy()])
        return C.cat([self.a(x), y[:, np.arange(x.shape[1])[::-1].copy()] if self.a.all else y], -1)

    def out(self, s):
        o = self.a.out(s)
        return (*o[:-1], o[-1] * 2)


class TimeDistributed(Layer):
    def __init__(self, layer, **k):
        super().__init__(**k)
        self.a = layer

    def call(self, x):
        y = self.a(x.reshape(-1, *x.shape[2:]))
        return y.reshape(*x.shape[:2], *y.shape[1:])

    def out(self, s):
        return (s[0], *self.a.out(s[1:]))


class MultiHeadAttention(Layer):
    def __init__(self, num_heads, key_dim, **k):
        super().__init__(**k)
        self.h, self.k = num_heads, key_dim

    def build(self, s):
        n = self.h * self.k
        self.q, self.key, self.v, self.o = Dense(n), Dense(n), Dense(n), Dense(s[-1])

    def call(self, q, v=None, key=None, use_causal_mask=False, **k):
        v = q if v is None else _t(v)
        cut = lambda x: x.reshape(x.shape[0], x.shape[1], self.h, self.k).transpose(1, 2)
        y = F.scaled_dot_product_attention(cut(self.q(q)), cut(self.key(v)), cut(self.v(v)), is_causal=use_causal_mask)
        return self.o(y.transpose(1, 2).reshape(q.shape[0], q.shape[1], -1))

    def __call__(self, q, v=None, *a, **k):
        if isinstance(q, Node):
            return Layer.__call__(self, q)
        return Layer.__call__(self, q, v, *a, **k)


class _Merge(Layer):
    def __call__(self, xs, **k):
        return Layer.__call__(self, list(xs), **k)

    def out(self, s):
        return s[0]


class Add(_Merge):
    def call(self, xs):
        y = xs[0]
        for x in xs[1:]:
            y = y + x
        return y


class Multiply(_Merge):
    def call(self, xs):
        y = xs[0]
        for x in xs[1:]:
            y = y * x
        return y


class Concatenate(_Merge):
    def __init__(self, axis=-1, **k):
        super().__init__(**k)

    def call(self, xs):
        return C.cat(xs, -1)

    def out(self, s):
        return (*s[0][:-1], sum(x[-1] for x in s))


concatenate, add = (lambda xs, axis=-1, **k: Concatenate()(xs)), (lambda xs, **k: Add()(xs))


class Lambda(Layer):
    def __init__(self, f, **k):
        super().__init__(**k)
        self.f = f

    def call(self, x):
        return self.f(x)


class TextVectorization(Layer):
    def __init__(self, max_tokens=None, output_sequence_length=None, output_mode='int', **k):
        super().__init__(**k)
        self.n, self.len, self.words = max_tokens, output_sequence_length, ['', '[UNK]']

    def _cut(self, s):
        import re
        return re.sub(r'[^\w\s]', '', str(s).lower()).split()

    def adapt(self, rows):
        from collections import Counter
        c = Counter(w for r in np.asarray(rows).ravel() for w in self._cut(r))
        self.words += [w for w, _ in c.most_common(self.n and self.n - 2)]

    def get_vocabulary(self):
        return self.words

    def __call__(self, rows, **k):
        at = {w: i for i, w in enumerate(self.words)}
        rows = [rows] if isinstance(rows, str) else list(np.asarray(rows).ravel())
        ids = [[at.get(w, 1) for w in self._cut(r)] for r in rows]
        n = self.len or max(map(len, ids))
        return T(np.array([(r + [0] * n)[:n] for r in ids], np.int64))


def _augment(name):
    return type(name, (Layer,), {'__init__': lambda self, *a, **k: Layer.__init__(self, **{x: y for x, y in k.items() if x == 'input_shape'})})


RandomFlip, RandomRotation, RandomZoom, RandomContrast = map(_augment, ('RandomFlip', 'RandomRotation', 'RandomZoom', 'RandomContrast'))

# ---- how wrong is it ----


def _float(y):
    return y if y._d.dtype.kind == 'f' else T(y._d.astype(np.float32))


def _same(y, p):
    y = _float(y)
    return y.reshape(*p.shape) if y._d.size == p._d.size else y


def _mse(y, p):
    return ((p - _same(y, p)) ** 2).mean()


def _mae(y, p):
    return (p - _same(y, p)).abs().mean()


def _bce(y, p, from_logits=False):
    return (F.binary_cross_entropy_with_logits if from_logits else F.binary_cross_entropy)(p, _same(y, p))


def _sce(y, p, from_logits=False):
    y = T(y._d.reshape(p._d.shape[:-1]).astype(np.int64))
    p, y = p.reshape(-1, p.shape[-1]), y.reshape(-1)
    return F.cross_entropy(p, y) if from_logits else F.nll_loss(p.clamp(1e-7, 1).log(), y)


def _cce(y, p, from_logits=False):
    if y._d.shape != p._d.shape:
        raise ValueError('Arguments `target` and `output` must have the same shape. Received: target.shape=%s, output.shape=%s' % (tuple(y.shape), tuple(p.shape)))
    return -((p.log_softmax(-1) if from_logits else p.clamp(1e-7, 1).log()) * _float(y)).sum(-1).mean()


def _hub(y, p):
    return F.smooth_l1_loss(p, _same(y, p))


_LOSS = {'mse': _mse, 'mean_squared_error': _mse, 'mae': _mae, 'mean_absolute_error': _mae, 'binary_crossentropy': _bce, 'sparse_categorical_crossentropy': _sce, 'categorical_crossentropy': _cce, 'huber': _hub}


def _loss_class(name, f):
    def call(self, y, p, **k):
        return f(_t(y), _t(p) if not isinstance(p, T) else p, **self.k)
    return type(name, (), {'__init__': lambda self, from_logits=False, **k: setattr(self, 'k', {'from_logits': from_logits} if from_logits else {}), '__call__': call, 'call': call, 'name': name})


losses = types.ModuleType('tensorflow.keras.losses')
for _n, _f in (('MeanSquaredError', _mse), ('MeanAbsoluteError', _mae), ('BinaryCrossentropy', _bce), ('SparseCategoricalCrossentropy', _sce), ('CategoricalCrossentropy', _cce), ('Huber', _hub)):
    setattr(losses, _n, _loss_class(_n, _f))
for _n, _f in _LOSS.items():
    setattr(losses, _n, (lambda f: lambda y, p, **k: f(_t(y), _t(p), **k))(_f))


def _acc(y, p):
    y, q = y._d, p._d
    if q.ndim > 1 and q.shape[-1] > 1:
        y = y.argmax(-1) if y.shape == q.shape else y.reshape(q.shape[:-1])
        return float((q.argmax(-1) == y).mean())
    return float(((q.reshape(-1) > 0.5) == (y.reshape(-1) > 0.5)).mean())


def _pr(kind):
    def f(y, p):
        a, b = y._d.reshape(-1) > 0.5, p._d.reshape(-1) > 0.5
        return float((a & b).sum() / max(1, (b if kind == 'precision' else a).sum()))
    return f


_METRIC = {'accuracy': _acc, 'acc': _acc, 'binary_accuracy': _acc, 'sparse_categorical_accuracy': _acc, 'categorical_accuracy': _acc, 'mae': lambda y, p: _mae(y, p).item(), 'mean_absolute_error': lambda y, p: _mae(y, p).item(), 'mse': lambda y, p: _mse(y, p).item(), 'mean_squared_error': lambda y, p: _mse(y, p).item(), 'precision': _pr('precision'), 'recall': _pr('recall'), 'rmse': lambda y, p: _mse(y, p).item() ** 0.5}


class _Metric:
    def __init__(self, name=None, key=None, **k):
        self.key = key or self.key
        self.name, self.s, self.n = name or self.key, 0, 0

    def __call__(self, y, p=None, **k):
        self.update_state(y, p)
        return self.result()

    def update_state(self, y, p=None, **k):
        v = float(_t(y)._d.mean()) if p is None else _METRIC[self.key](_t(y), _t(p))
        self.s, self.n = self.s + v, self.n + 1

    def result(self):
        return T(np.float32(self.s / max(1, self.n)))

    def reset_state(self):
        self.s = self.n = 0

    reset_states = reset_state


metrics = types.ModuleType('tensorflow.keras.metrics')
for _n, _k in (('Accuracy', 'accuracy'), ('BinaryAccuracy', 'accuracy'), ('SparseCategoricalAccuracy', 'accuracy'), ('CategoricalAccuracy', 'accuracy'), ('MeanAbsoluteError', 'mae'), ('MeanSquaredError', 'mse'), ('RootMeanSquaredError', 'rmse'), ('Precision', 'precision'), ('Recall', 'recall'), ('Mean', 'mean')):
    setattr(metrics, _n, type(_n, (_Metric,), {'key': _k}))

# ---- getting better ----


class Optimizer:
    def __init__(self, learning_rate=0.001, lr=None, **k):
        self.learning_rate, self.k, self.o, self.ids = lr or learning_rate, k, None, None

    def _use(self, ps):
        ps = [p for p in ps if p.requires_grad]
        if self.o is None or self.ids != [id(p) for p in ps]:
            lr = self.learning_rate(0) if callable(self.learning_rate) else float(self.learning_rate)
            self.o, self.ids = self.make(ps, lr), [id(p) for p in ps]
        return self.o

    def apply_gradients(self, pairs):
        pairs = list(pairs)
        o = self._use([v for _, v in pairs])
        if callable(self.learning_rate):
            o.param_groups[0]['lr'] = float(self.learning_rate(o.n))
        for g, v in pairs:
            v.grad = None if g is None else _t(g)
        o.step()
        o.zero_grad()


def _opt(name, f):
    return type(name, (Optimizer,), {'make': lambda self, ps, lr: f(ps, lr, self.k)})


optimizers = types.ModuleType('tensorflow.keras.optimizers')
optimizers.__dict__.update(Optimizer=Optimizer, Adam=_opt('Adam', lambda p, lr, k: torch.optim.Adam(p, lr)), AdamW=_opt('AdamW', lambda p, lr, k: torch.optim.AdamW(p, lr)), Nadam=_opt('Nadam', lambda p, lr, k: torch.optim.Adam(p, lr)), Adamax=_opt('Adamax', lambda p, lr, k: torch.optim.Adam(p, lr)), RMSprop=_opt('RMSprop', lambda p, lr, k: torch.optim.RMSprop(p, lr, 0.9)), Adagrad=_opt('Adagrad', lambda p, lr, k: torch.optim.Adagrad(p, lr)), Adadelta=_opt('Adadelta', lambda p, lr, k: torch.optim.Adadelta(p, lr)))


class SGD(Optimizer):
    def __init__(self, learning_rate=0.01, momentum=0.0, **k):
        super().__init__(learning_rate)
        self.m = momentum

    def make(self, ps, lr):
        return torch.optim.SGD(ps, lr, self.m)


optimizers.SGD = SGD
_sched = types.ModuleType('tensorflow.keras.optimizers.schedules')
_sched.ExponentialDecay = lambda initial_learning_rate, decay_steps, decay_rate, **k: lambda t: initial_learning_rate * decay_rate ** (t / decay_steps)
optimizers.schedules = _sched
_OPT = {n.lower(): getattr(optimizers, n) for n in ('Adam', 'AdamW', 'Nadam', 'Adamax', 'RMSprop', 'Adagrad', 'Adadelta', 'SGD')}


class History:
    def __init__(self):
        self.history, self.epoch = {}, []


class Callback:
    model = None

    def set_model(self, m):
        self.model = m

    def _nothing(self, *a, **k):
        pass

    on_train_begin = on_train_end = on_epoch_begin = on_epoch_end = on_batch_begin = on_batch_end = on_train_batch_end = _nothing


class EarlyStopping(Callback):
    def __init__(self, monitor='val_loss', patience=0, restore_best_weights=False, mode='auto', min_delta=0, **k):
        self.key, self.p, self.back, self.up, self.best, self.bad, self.kept = monitor, patience, restore_best_weights, mode == 'max' or mode == 'auto' and 'acc' in monitor, None, 0, None

    def on_epoch_end(self, e, logs=None):
        v = (logs or {}).get(self.key)
        if v is None:
            return
        if self.best is None or (v > self.best if self.up else v < self.best):
            self.best, self.bad, self.kept = v, 0, self.model.get_weights()
        else:
            self.bad += 1
            if self.bad >= max(1, self.p):
                self.model.stop_training = True
                if self.back:
                    self.model.set_weights(self.kept)


class LambdaCallback(Callback):
    def __init__(self, on_epoch_end=None, **k):
        if on_epoch_end:
            self.on_epoch_end = on_epoch_end


callbacks = types.ModuleType('tensorflow.keras.callbacks')
callbacks.__dict__.update(Callback=Callback, EarlyStopping=EarlyStopping, LambdaCallback=LambdaCallback, History=History, **{n: type(n, (Callback,), {'__init__': lambda self, *a, **k: None}) for n in ('ModelCheckpoint', 'ReduceLROnPlateau', 'TensorBoard', 'LearningRateScheduler', 'CSVLogger')})


def _pick(x, ids):
    return [T(i._d[ids]) for i in x] if isinstance(x, list) else T(x._d[ids])


class Model(Layer):
    def __init__(self, inputs=None, outputs=None, name=None, **k):
        super().__init__(name=name or _name('Functional' if inputs is not None else type(self).__name__), **k)
        self.stop_training, self.loss_, self.opt, self.mets = False, None, None, []
        self.ins, self.outs = inputs, outputs
        if inputs is not None:
            seen = []

            def walk(n):
                for p in n.parents:
                    walk(p)
                if n not in seen:
                    seen.append(n)
            for o in outputs if isinstance(outputs, (list, tuple)) else [outputs]:
                walk(o)
            self.nodes, self.built = seen, True
            for i, n in enumerate(seen):
                if n.layer is not None:
                    self._mods[n.layer.name] = n.layer

    @property
    def layers(self):
        return [m for m in self._mods.values()]

    def get_layer(self, name=None, index=None):
        return self._mods[name] if name else self.layers[index]

    def call(self, x):
        vals = {}
        for n, v in zip(self.ins if isinstance(self.ins, (list, tuple)) else [self.ins], x if isinstance(x, (list, tuple)) else [x]):
            vals[id(n)] = v
        for n in self.nodes:
            if id(n) not in vals:
                ps = [vals[id(p)] for p in n.parents]
                vals[id(n)] = n.layer(ps if isinstance(n.layer, _Merge) else ps[0])
        return [vals[id(o)] for o in self.outs] if isinstance(self.outs, (list, tuple)) else vals[id(self.outs)]

    def compile(self, optimizer='rmsprop', loss=None, metrics=None, **k):
        self.opt = _OPT[optimizer.lower()]() if isinstance(optimizer, str) else optimizer
        if isinstance(loss, str) and loss not in _LOSS:
            raise ValueError('Could not interpret loss identifier: %s' % loss)
        self.loss_ = _LOSS[loss] if isinstance(loss, str) else loss
        self.mets = []
        for m in metrics or []:
            m = m[0] if isinstance(m, list) else m
            if isinstance(m, str) and m.lower() not in _METRIC:
                raise ValueError('Could not interpret metric identifier: %s' % m)
            self.mets.append((m, _METRIC[m.lower()]) if isinstance(m, str) else (m.name, _METRIC[m.key]) if isinstance(m, _Metric) else (m.__name__, lambda y, p, f=m: float(f(y, p))))

    def _data(self, x, y=None):
        if hasattr(x, '_rows'):
            pairs = list(x)
            x, y = np.concatenate([p[0]._d for p in pairs]), np.concatenate([p[1]._d for p in pairs])
        x = [_t(i) for i in x] if isinstance(x, (list, tuple)) and len(x) and hasattr(x[0], 'shape') and getattr(self, 'ins', None) is not None and isinstance(self.ins, (list, tuple)) else _t(x)
        return x, None if y is None else _t(y)

    def fit(self, x=None, y=None, batch_size=32, epochs=1, verbose='auto', validation_data=None, validation_split=0.0, shuffle=True, callbacks=None, steps_per_epoch=None, **k):
        if self.opt is None:
            raise RuntimeError('You must call `compile()` before using the model.')
        x, y = self._data(x, y)
        n = (x[0] if isinstance(x, list) else x).shape[0]
        if y is not None and y.shape[0] != n:
            raise ValueError('Data cardinality is ambiguous. Make sure all arrays contain the same number of samples. x sizes: %d, y sizes: %d' % (n, y.shape[0]))
        if validation_split:
            cut = int(n * (1 - validation_split))
            validation_data = (_pick(x, slice(cut, None)), _pick(y, slice(cut, None)))
            x, y, n = _pick(x, slice(cut)), _pick(y, slice(cut)), cut
        h, cbs = History(), list(callbacks or [])
        self.history, self.stop_training, batch_size = h, False, batch_size or 32
        for c in cbs:
            c.set_model(self)
            c.on_train_begin()
        steps = -(-n // batch_size)
        for e in range(epochs):
            for c in cbs:
                c.on_epoch_begin(e)
            order = np.random.permutation(n) if shuffle else np.arange(n)
            sums, logs = np.zeros(1 + len(self.mets)), {}
            self.train(True)
            for i in range(0, n, batch_size):
                ids = order[i:i + batch_size]
                a, b = _pick(x, ids), _pick(y, ids)
                p = self(a, training=True)
                loss = self.loss_(b, p)
                o = self.opt._use(self.parameters())
                o.zero_grad()
                loss.backward()
                if callable(self.opt.learning_rate):
                    o.param_groups[0]['lr'] = float(self.opt.learning_rate(o.n))
                o.step()
                sums += np.array([loss.item(), *(f(b, p) for _, f in self.mets)]) * len(ids)
            self.train(False)
            logs = dict(zip(['loss'] + [m for m, _ in self.mets], (float(v) for v in sums / n)))
            if validation_data is not None:
                v = self.evaluate(*validation_data[:2], verbose=0, return_dict=True) if isinstance(validation_data, (tuple, list)) else self.evaluate(validation_data, verbose=0, return_dict=True)
                logs.update({'val_' + a: b for a, b in v.items()})
            for a, b in logs.items():
                h.history.setdefault(a, []).append(b)
            h.epoch.append(e)
            if verbose:
                print('Epoch %d/%d' % (e + 1, epochs))
                print('%d/%d - %s' % (steps, steps, ' - '.join('%s: %.4f' % i for i in logs.items())))
            gn_fast.tell(e + 1, epochs, {a: b for a, b in logs.items() if not a.startswith('val_')})
            for c in cbs:
                c.on_epoch_end(e, logs)
            if self.stop_training:
                break
        return h

    def evaluate(self, x=None, y=None, batch_size=32, verbose='auto', return_dict=False, **k):
        x, y = self._data(x, y)
        with torch.no_grad():
            p = self(x, training=False)
            out = [self.loss_(y, p).item(), *(f(y, p) for _, f in self.mets)]
        names = ['loss'] + [m for m, _ in self.mets]
        if verbose:
            print(' - '.join('%s: %.4f' % i for i in zip(names, out)))
        return dict(zip(names, out)) if return_dict else out if len(out) > 1 else out[0]

    def predict(self, x, batch_size=32, verbose='auto', **k):
        x, _ = self._data(x)
        with torch.no_grad():
            p = self(x, training=False)
        return [q._d for q in p] if isinstance(p, list) else p._d

    def predict_on_batch(self, x):
        return self.predict(x)

    def train_on_batch(self, x, y):
        return self.fit(x, y, batch_size=10 ** 9, verbose=0).history['loss'][0]

    def _shapes(self):
        return [(n.layer, n.shape) for n in self.nodes if n.layer is not None] if self.ins is not None else [(l, None) for l in self.layers]

    def summary(self, *a, **k):
        print('Model: "%s"' % self.name)
        rows = [('%s (%s)' % (l.name, type(l).__name__), str(s if s is not None else '?'), '{:,}'.format(l.count_params())) for l, s in self._shapes()]
        w = [max(len(r[i]) for r in rows + [('Layer (type)', 'Output Shape', 'Param #')]) + 2 for i in range(3)]
        line = lambda r: ''.join(c.ljust(n) for c, n in zip(r, w)).rstrip()
        print('_' * sum(w))
        print(line(('Layer (type)', 'Output Shape', 'Param #')))
        print('=' * sum(w))
        for r in rows:
            print(line(r))
        print('=' * sum(w))
        n, t = self.count_params(), sum(p._d.size for p in self.parameters() if p.requires_grad)
        print('Total params: {:,}\nTrainable params: {:,}\nNon-trainable params: {:,}'.format(n, t, n - t))

    def save(self, path, *a, **k):
        _kept[str(path)] = self

    def save_weights(self, path, *a, **k):
        _kept[str(path)] = self.get_weights()

    def load_weights(self, path, *a, **k):
        self.set_weights(_kept[str(path)])


_kept = {}


class Sequential(Model):
    def __init__(self, layers=None, name=None):
        super().__init__(name=name)
        self.built, self.at, self.seen = False, None, []
        for l in layers or []:
            self.add(l)

    def add(self, l):
        if isinstance(l, Node):
            self.at = l.shape[1:]
            return
        if self.at is None and getattr(l, 'first', None) is not None:
            self.at = l.first
        if isinstance(l, InputLayer):
            return
        self._mods[l.name if l.name not in self._mods else '%s_%d' % (l.name, len(self._mods))] = l
        if self.at is not None:
            l._ready(self.at)
            self.at = l.out(self.at)
            self.seen.append((None, *self.at))
            self.built = True

    def pop(self):
        self._mods.popitem()

    def call(self, x):
        for l in self._mods.values():
            x = l(x)
        return x

    def build(self, shape=None):
        if self.at is None and shape and None not in shape[1:]:
            self.at, ls = tuple(shape[1:]), list(self._mods.values())
            self.seen = []
            for l in ls:
                l._ready(self.at)
                self.at = l.out(self.at)
                self.seen.append((None, *self.at))

    def _shapes(self):
        return list(zip(self.layers, self.seen if len(self.seen) == len(self.layers) else [None] * len(self.layers)))

    @property
    def output_shape(self):
        return self.seen[-1]


def Input(shape=(), batch_size=None, name=None, dtype=None, **k):
    return Node(tuple(shape) if isinstance(shape, (tuple, list)) else (shape,))


layers = types.ModuleType('tensorflow.keras.layers')
layers.__dict__.update({k: v for k, v in list(globals().items()) if isinstance(v, type) and issubclass(v, Layer) and not issubclass(v, Model) and not k.startswith('_')}, Input=Input, concatenate=concatenate, add=add, MaxPool2D=MaxPooling2D, AvgPool2D=AveragePooling2D, MaxPool1D=MaxPooling1D, Convolution2D=Conv2D, GlobalAvgPool2D=GlobalAveragePooling2D, SpatialDropout1D=Dropout, GaussianNoise=Dropout)
models = types.ModuleType('tensorflow.keras.models')
models.__dict__.update(Model=Model, Sequential=Sequential, load_model=lambda p, *a, **k: _kept[str(p)])


def to_categorical(y, num_classes=None):
    y = np.asarray(y._d if isinstance(y, T) else y).astype(int).reshape(-1)
    return np.eye(num_classes or y.max() + 1, dtype=np.float32)[y]


def pad_sequences(rows, maxlen=None, padding='pre', truncating='pre', value=0, dtype='int32'):
    n = maxlen or max(map(len, rows))
    out = np.full((len(rows), n), value, dtype)
    for i, r in enumerate(rows):
        r = list(r)[-n:] if truncating == 'pre' else list(r)[:n]
        if r:
            out[i, (slice(-len(r), None) if padding == 'pre' else slice(len(r)))] = r
    return out


class Tokenizer:
    def __init__(self, num_words=None, oov_token=None, lower=True, filters='!"#$%&()*+,-./:;<=>?@[\\]^_`{|}~\t\n', **k):
        from collections import Counter
        self.num_words, self.oov, self.filters, self.word_index, self.index_word, self.word_counts = num_words, oov_token, filters, {}, {}, Counter()

    def _cut(self, s):
        return s.lower().translate({ord(c): ' ' for c in self.filters}).split()

    def fit_on_texts(self, texts):
        for t in texts:
            self.word_counts.update(self._cut(t))
        words = ([self.oov] if self.oov else []) + [w for w, _ in self.word_counts.most_common()]
        self.word_index = {w: i + 1 for i, w in enumerate(words)}
        self.index_word = {i: w for w, i in self.word_index.items()}

    def texts_to_sequences(self, texts):
        ok = lambda w: w in self.word_index and (not self.num_words or self.word_index[w] < self.num_words)
        return [[self.word_index[w] if ok(w) else 1 for w in self._cut(t) if ok(w) or self.oov] for t in texts]

    def sequences_to_texts(self, rows):
        return [' '.join(self.index_word.get(i, '') for i in r) for r in rows]


def _digits(name, shape):
    def load_data(*a, **k):
        from torchvision import datasets as D
        tr, te = getattr(D, name)(train=True), getattr(D, name)(train=False)
        y = lambda d: d.y.astype(np.uint8).reshape((-1, 1) if len(shape) == 3 else -1)
        return (tr.a, y(tr)), (te.a, y(te))
    return types.SimpleNamespace(load_data=load_data)


def _imdb():
    good, bad, mid = range(4, 24), range(24, 44), range(44, 300)

    def load_data(num_words=None, **k):
        print('(practice data: small made-up reviews stand in for IMDB)')
        r = np.random.RandomState(0)

        def make(n):
            y = r.randint(0, 2, n)
            x = np.empty(n, object)
            for i in range(n):
                x[i] = [1] + [int(r.choice(list(good if y[i] else bad))) if r.rand() < 0.3 else int(r.choice(list(mid))) for _ in range(r.randint(15, 60))]
            return x, y
        return make(1000), make(250)
    return types.SimpleNamespace(load_data=load_data, get_word_index=lambda: {'word%d' % i: i for i in range(1, 300)})


def _boston(**k):
    from sklearn.datasets import load_diabetes
    d = load_diabetes()
    return (d.data[:350].astype(np.float32), (d.target[:350] / 10).astype(np.float32)), (d.data[350:].astype(np.float32), (d.target[350:] / 10).astype(np.float32))


datasets = types.ModuleType('tensorflow.keras.datasets')
datasets.__dict__.update(mnist=_digits('MNIST', (28, 28)), fashion_mnist=_digits('FashionMNIST', (28, 28)), cifar10=_digits('CIFAR10', (32, 32, 3)), imdb=_imdb(), boston_housing=types.SimpleNamespace(load_data=_boston), california_housing=types.SimpleNamespace(load_data=_boston))
utils = types.ModuleType('tensorflow.keras.utils')
utils.__dict__.update(to_categorical=to_categorical, pad_sequences=pad_sequences, plot_model=lambda *a, **k: None, set_random_seed=lambda n: np.random.seed(n))
activations = types.ModuleType('tensorflow.keras.activations')
activations.__dict__.update({k: (lambda f: lambda x: f(_t(x)))(f) for k, f in _ACT.items() if k})
regularizers = types.SimpleNamespace(l1=lambda *a: None, l2=lambda *a: None, L2=lambda *a: None, l1_l2=lambda *a, **k: None)
initializers = types.SimpleNamespace(**{n: lambda *a, _n=n, **k: {'Zeros': 'zeros', 'Ones': 'ones'}.get(_n, 'normal' if 'Normal' in _n else 'uniform') for n in ('Zeros', 'Ones', 'RandomNormal', 'GlorotUniform', 'HeNormal', 'HeUniform', 'RandomUniform')})
preprocessing = types.ModuleType('tensorflow.keras.preprocessing')
preprocessing.sequence = types.ModuleType('tensorflow.keras.preprocessing.sequence')
preprocessing.sequence.pad_sequences = pad_sequences
preprocessing.text = types.ModuleType('tensorflow.keras.preprocessing.text')
preprocessing.text.Tokenizer = Tokenizer
backend = types.SimpleNamespace(clear_session=lambda: _count.clear(), epsilon=lambda: 1e-7, mean=lambda x, axis=None, **k: x.mean(axis), sum=lambda x, axis=None, **k: x.sum(axis), square=lambda x: x ** 2, sqrt=lambda x: x.sqrt())
PARTS = dict(layers=layers, models=models, losses=losses, metrics=metrics, optimizers=optimizers, callbacks=callbacks, datasets=datasets, utils=utils, activations=activations, preprocessing=preprocessing, regularizers=regularizers, initializers=initializers, backend=backend, Model=Model, Sequential=Sequential, Input=Input, Layer=Layer)


def install(root):
    """Makes `from tensorflow.keras.layers import Dense` and the like work."""
    for k, m in PARTS.items():
        if isinstance(m, types.ModuleType):
            sys.modules['%s.%s' % (root, k)] = m
    sys.modules[root + '.preprocessing.sequence'], sys.modules[root + '.preprocessing.text'], sys.modules[root + '.optimizers.schedules'] = preprocessing.sequence, preprocessing.text, _sched
    for n in ('regularizers', 'initializers', 'backend'):
        m = sys.modules['%s.%s' % (root, n)] = types.ModuleType(n)
        m.__dict__.update(vars(PARTS[n]))
    for n in ('mnist', 'fashion_mnist', 'cifar10', 'imdb', 'boston_housing'):
        m = sys.modules['%s.datasets.%s' % (root, n)] = types.ModuleType(n)
        m.__dict__.update(vars(getattr(datasets, n)))
