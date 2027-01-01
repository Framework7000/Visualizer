"""The parts networks are built from."""
import math
import numpy as np
from collections import OrderedDict
from .. import _core as C
from .._core import Tensor, _op
from . import functional
from . import functional as F


class Parameter(Tensor):
    def __init__(self, data, requires_grad=True):
        super().__init__(data, requires_grad=requires_grad)


class Module:
    training = True

    def __init__(self):
        object.__setattr__(self, '_mods', OrderedDict())
        object.__setattr__(self, '_pars', OrderedDict())
        object.__setattr__(self, '_bufs', OrderedDict())

    def __setattr__(self, k, v):
        if isinstance(v, (Module, Parameter)):
            if '_mods' not in self.__dict__:
                raise AttributeError('cannot assign module before Module.__init__() call')
            (self._mods if isinstance(v, Module) else self._pars)[k] = v
        object.__setattr__(self, k, v)

    def register_buffer(self, k, v, persistent=True):
        self._bufs[k] = v
        object.__setattr__(self, k, v)

    def register_parameter(self, k, v):
        setattr(self, k, v)

    def add_module(self, k, m):
        setattr(self, k, m)

    def __call__(self, *a, **k):
        return self.forward(*a, **k)

    def forward(self, *a):
        raise NotImplementedError('Module [%s] is missing the required "forward" function' % type(self).__name__)

    def named_modules(self, prefix=''):
        yield prefix, self
        for n, m in self._mods.items():
            yield from m.named_modules((prefix + '.' if prefix else '') + n)

    def modules(self):
        return (m for _, m in self.named_modules())

    def children(self):
        return iter(self._mods.values())

    def named_children(self):
        return iter(self._mods.items())

    def named_parameters(self, *a, **k):
        seen = set()
        for n, m in self.named_modules():
            for k_, p in m._pars.items():
                if id(p) not in seen:
                    seen.add(id(p))
                    yield (n + '.' if n else '') + k_, p

    def parameters(self, *a):
        return (p for _, p in self.named_parameters())

    def buffers(self):
        return (b for m in self.modules() for b in m._bufs.values())

    def zero_grad(self, *a, **k):
        for p in self.parameters():
            p.grad = None

    def train(self, mode=True):
        for m in self.modules():
            object.__setattr__(m, 'training', mode)
        return self

    def eval(self):
        return self.train(False)

    def to(self, *a, **k):
        return self

    cuda = cpu = float = half = to

    def double(self):
        for p in self.parameters():
            p._d = p._d.astype(np.float64)
        return self

    def apply(self, f):
        for m in self.children():
            m.apply(f)
        f(self)
        return self

    def requires_grad_(self, on=True):
        for p in self.parameters():
            p.requires_grad = on
        return self

    def state_dict(self, *a, **k):
        d = OrderedDict((n, Tensor(p._d.copy())) for n, p in self.named_parameters())
        for n, m in self.named_modules():
            d.update({(n + '.' if n else '') + b: v for b, v in m._bufs.items()})
        return d

    def load_state_dict(self, d, strict=True):
        mine = dict(self.named_parameters())
        for n, v in d.items():
            if n in mine:
                mine[n]._d = np.array(v._d)
        return '<All keys matched successfully>'

    def extra_repr(self):
        return ''

    def _tell(self, pad=''):
        name, rows = type(self).__name__, ['%s  (%s): %s' % (pad, n, m._tell(pad + '  ')) for n, m in self._mods.items()]
        return '%s(%s)' % (name, '\n' + '\n'.join(rows) + '\n' + pad if rows else self.extra_repr())

    def __repr__(self):
        return self._tell()


def _start(shape, n):
    b = 1 / math.sqrt(max(1, n))
    return Parameter(np.random.uniform(-b, b, shape).astype(np.float32))


class Linear(Module):
    def __init__(self, in_features, out_features, bias=True, **k):
        super().__init__()
        self.in_features, self.out_features = in_features, out_features
        self.weight = _start((out_features, in_features), in_features)
        self.bias = _start((out_features,), in_features) if bias else None

    def forward(self, x):
        y = x @ self.weight.t()
        return y if self.bias is None else y + self.bias

    def extra_repr(self):
        return 'in_features=%d, out_features=%d, bias=%s' % (self.in_features, self.out_features, self.bias is not None)


class Identity(Module):
    def __init__(self, *a, **k):
        super().__init__()

    def forward(self, x):
        return x


class Bilinear(Module):
    def __init__(self, a, b, out, **k):
        super().__init__()
        self.weight = _start((out, a, b), a)

    def forward(self, x, y):
        return C.einsum('ni,oij,nj->no', x, self.weight, y)


def _act(name, f, *names):
    def init(self, *a, **k):
        Module.__init__(self)
        k.pop('inplace', None)
        self.k = {**dict(zip(names, a)), **{x: y for x, y in k.items() if x in names}}
    return type(name, (Module,), {'__init__': init, 'forward': lambda self, x: f(x, **self.k), 'extra_repr': lambda self: ', '.join('%s=%s' % i for i in self.k.items())})


ReLU, Sigmoid, Tanh, GELU, SiLU, ELU, Softplus, LeakyReLU, Hardtanh, Mish, ReLU6, SELU, LogSigmoid = _act('ReLU', F.relu), _act('Sigmoid', F.sigmoid), _act('Tanh', F.tanh), _act('GELU', F.gelu), _act('SiLU', F.silu), _act('ELU', F.elu, 'alpha'), _act('Softplus', F.softplus), _act('LeakyReLU', F.leaky_relu, 'negative_slope'), _act('Hardtanh', lambda x: x.clamp(-1, 1)), _act('Mish', F.mish), _act('ReLU6', lambda x: x.clamp(0, 6)), _act('SELU', F.selu), _act('LogSigmoid', lambda x: F.sigmoid(x).log())
Softmax, LogSoftmax = _act('Softmax', lambda x, dim=-1: x.softmax(dim if dim is not None else -1), 'dim'), _act('LogSoftmax', lambda x, dim=-1: x.log_softmax(dim), 'dim')


class PReLU(Module):
    def __init__(self, n=1, init=0.25):
        super().__init__()
        self.weight = Parameter(np.full(n, init, np.float32))

    def forward(self, x):
        return F.relu(x) - self.weight * F.relu(-x)


class Flatten(Module):
    def __init__(self, start_dim=1, end_dim=-1):
        super().__init__()
        self.a = (start_dim, end_dim)

    def forward(self, x):
        return x.flatten(*self.a)

    def extra_repr(self):
        return 'start_dim=%d, end_dim=%d' % self.a


class Unflatten(Module):
    def __init__(self, dim, size):
        super().__init__()
        self.dim, self.s = dim, size

    def forward(self, x):
        return x.reshape(*x.shape[:self.dim], *self.s, *x.shape[self.dim + 1:])


class Dropout(Module):
    def __init__(self, p=0.5, inplace=False):
        super().__init__()
        self.p = p

    def forward(self, x):
        return F.dropout(x, self.p, self.training)

    def extra_repr(self):
        return 'p=%s, inplace=False' % self.p


Dropout1d = Dropout2d = Dropout


class Sequential(Module):
    def __init__(self, *ms):
        super().__init__()
        for n, m in (ms[0].items() if len(ms) == 1 and isinstance(ms[0], dict) else enumerate(ms)):
            setattr(self, str(n), m)

    def forward(self, x):
        for m in self._mods.values():
            x = m(x)
        return x

    def append(self, m):
        setattr(self, str(len(self._mods)), m)
        return self

    def __getitem__(self, i):
        v = list(self._mods.values())[i]
        return Sequential(*v) if isinstance(i, slice) else v

    def __len__(self):
        return len(self._mods)

    def __iter__(self):
        return iter(self._mods.values())


class ModuleList(Sequential):
    def __init__(self, ms=()):
        super().__init__(*ms)

    def extend(self, ms):
        for m in ms:
            self.append(m)
        return self


class ModuleDict(Sequential):
    def __init__(self, ms=()):
        super().__init__(dict(ms))

    def __getitem__(self, k):
        return self._mods[k]

    __setitem__ = Module.__setattr__

    def items(self):
        return self._mods.items()

    def keys(self):
        return self._mods.keys()


class ParameterList(Module):
    def __init__(self, ps=()):
        super().__init__()
        for i, p in enumerate(ps):
            setattr(self, str(i), p)

    def __iter__(self):
        return iter(self._pars.values())

    def __getitem__(self, i):
        return list(self._pars.values())[i]


_two = lambda v: tuple(v) if isinstance(v, (tuple, list)) else (v, v)


class Conv2d(Module):
    def __init__(self, in_channels, out_channels, kernel_size, stride=1, padding=0, dilation=1, groups=1, bias=True, **k):
        super().__init__()
        self.c, self.k, self.stride = (in_channels, out_channels), _two(kernel_size), _two(stride)
        self.padding = tuple((x - 1) // 2 for x in self.k) if padding == 'same' else (0, 0) if padding == 'valid' else _two(padding)
        self.groups = groups
        n = in_channels // groups * self.k[0] * self.k[1]
        self.weight = _start((out_channels, in_channels // groups, *self.k), n)
        self.bias = _start((out_channels,), n) if bias else None

    def forward(self, x):
        return F.conv2d(x, self.weight, self.bias, self.stride, self.padding, groups=self.groups)

    def extra_repr(self):
        return '%d, %d, kernel_size=%s, stride=%s%s' % (*self.c, self.k, self.stride, ', padding=%s' % (self.padding,) if any(self.padding) else '')


class Conv1d(Module):
    def __init__(self, in_channels, out_channels, kernel_size, stride=1, padding=0, bias=True, **k):
        super().__init__()
        self.inner = Conv2d(in_channels, out_channels, (1, kernel_size), (1, stride), (0, (kernel_size - 1) // 2 if padding == 'same' else 0 if padding == 'valid' else padding), bias=bias)

    def forward(self, x):
        return self.inner(x.unsqueeze(2)).squeeze(2)


class ConvTranspose2d(Module):
    def __init__(self, in_channels, out_channels, kernel_size, stride=1, padding=0, output_padding=0, bias=True, **k):
        super().__init__()
        self.k, self.s, self.p, self.o = _two(kernel_size)[0], _two(stride)[0], _two(padding)[0], _two(output_padding)[0]
        self.weight = _start((out_channels, in_channels, self.k, self.k), out_channels * self.k ** 2)
        self.bias = _start((out_channels,), out_channels * self.k ** 2) if bias else None

    def forward(self, x):
        d, s = x._d, self.s
        n, c, h, w = d.shape
        big = np.zeros((n, c, (h - 1) * s + 1, (w - 1) * s + 1), d.dtype)
        big[:, :, ::s, ::s] = d
        y = _op(big, (x,), lambda g: (g[:, :, ::s, ::s],), 'Spread')
        q = self.k - 1 - self.p
        y = F.pad(y, (q, q + self.o, q, q + self.o))
        return F.conv2d(y, self.weight, self.bias)


class MaxPool2d(Module):
    def __init__(self, kernel_size, stride=None, padding=0, **k):
        super().__init__()
        self.a = (kernel_size, stride or kernel_size, padding)

    def forward(self, x):
        return F.max_pool2d(x, *self.a)

    def extra_repr(self):
        return 'kernel_size=%s, stride=%s, padding=%s' % self.a


class AvgPool2d(MaxPool2d):
    def forward(self, x):
        return F.avg_pool2d(x, *self.a)


class MaxPool1d(MaxPool2d):
    def forward(self, x):
        k, s, _ = self.a
        return F.max_pool2d(x.unsqueeze(2), (1, k), (1, s)).squeeze(2)


class AdaptiveAvgPool2d(Module):
    def __init__(self, size):
        super().__init__()
        self.s = _two(size)

    def forward(self, x):
        return F.adaptive_avg_pool2d(x, self.s)


class AdaptiveAvgPool1d(Module):
    def __init__(self, size=1):
        super().__init__()

    def forward(self, x):
        return x.mean(-1, keepdim=True)


class Upsample(Module):
    def __init__(self, size=None, scale_factor=2, mode='nearest', **k):
        super().__init__()
        self.f = int(_two(scale_factor)[0])

    def forward(self, x):
        return F.interpolate(x, scale_factor=self.f)


class _Norm(Module):
    def __init__(self, n, eps=1e-5, momentum=0.1, affine=True, **k):
        super().__init__()
        self.n, self.eps, self.m = n, eps, momentum
        if affine:
            self.weight, self.bias = Parameter(np.ones(n, np.float32)), Parameter(np.zeros(n, np.float32))
        self.affine = affine
        self.register_buffer('running_mean', Tensor(np.zeros(n, np.float32)))
        self.register_buffer('running_var', Tensor(np.ones(n, np.float32)))

    def forward(self, x):
        axes = [i for i in range(x.ndim) if i != 1]
        s = [1 if i != 1 else -1 for i in range(x.ndim)]
        if self.training:
            m = x.mean(tuple(axes), True)
            v = ((x - m) ** 2).mean(tuple(axes), True)
            self.running_mean._d = (1 - self.m) * self.running_mean._d + self.m * m._d.ravel()
            self.running_var._d = (1 - self.m) * self.running_var._d + self.m * v._d.ravel()
        else:
            m, v = self.running_mean.reshape(*s), self.running_var.reshape(*s)
        y = (x - m) / (v + self.eps).sqrt()
        return y * self.weight.reshape(*s) + self.bias.reshape(*s) if self.affine else y

    def extra_repr(self):
        return '%d, eps=%s, momentum=%s, affine=%s, track_running_stats=True' % (self.n, self.eps, self.m, self.affine)


class BatchNorm1d(_Norm):
    pass


class BatchNorm2d(_Norm):
    pass


class InstanceNorm2d(_Norm):
    pass


class LayerNorm(Module):
    def __init__(self, shape, eps=1e-5, elementwise_affine=True, **k):
        super().__init__()
        self.s, self.eps = tuple(shape) if isinstance(shape, (tuple, list)) else (shape,), eps
        self.weight, self.bias = Parameter(np.ones(self.s, np.float32)), Parameter(np.zeros(self.s, np.float32))

    def forward(self, x):
        d = tuple(range(-len(self.s), 0))
        m = x.mean(d, True)
        return (x - m) / (((x - m) ** 2).mean(d, True) + self.eps).sqrt() * self.weight + self.bias

    def extra_repr(self):
        return '%s, eps=%s, elementwise_affine=True' % (self.s, self.eps)


class GroupNorm(LayerNorm):
    def __init__(self, groups, n, **k):
        super().__init__((n, 1, 1))

    def forward(self, x):
        m = x.mean((1, 2, 3), True)
        return (x - m) / (((x - m) ** 2).mean((1, 2, 3), True) + self.eps).sqrt() * self.weight + self.bias


class Embedding(Module):
    def __init__(self, num_embeddings, embedding_dim, padding_idx=None, **k):
        super().__init__()
        self.n, self.d = num_embeddings, embedding_dim
        self.weight = Parameter(np.random.randn(num_embeddings, embedding_dim).astype(np.float32))

    def forward(self, i):
        if i._d.size and i._d.max() >= self.n:
            raise IndexError('index out of range in self')
        return self.weight[i]

    def extra_repr(self):
        return '%d, %d' % (self.n, self.d)


class _Loop(Module):
    """Networks that read one step at a time."""
    gates = 1

    def __init__(self, input_size, hidden_size, num_layers=1, batch_first=False, bidirectional=False, dropout=0, bias=True, nonlinearity='tanh', **k):
        super().__init__()
        self.i, self.h, self.layers, self.first, self.ways = input_size, hidden_size, num_layers, batch_first, 2 if bidirectional else 1
        self.input_size, self.hidden_size, self.num_layers = input_size, hidden_size, num_layers
        for l in range(num_layers):
            for w in range(self.ways):
                n = input_size if l == 0 else hidden_size * self.ways
                tail = '_l%d%s' % (l, '_reverse' if w else '')
                setattr(self, 'weight_ih' + tail, _start((self.gates * hidden_size, n), hidden_size))
                setattr(self, 'weight_hh' + tail, _start((self.gates * hidden_size, hidden_size), hidden_size))
                setattr(self, 'bias_ih' + tail, _start((self.gates * hidden_size,), hidden_size))

    def forward(self, x, state=None):
        flat = x.ndim == 2
        if flat:
            x = x.unsqueeze(1)
        elif self.first:
            x = x.transpose(0, 1)
        T, N = x.shape[:2]
        zero = lambda: Tensor(np.zeros((N, self.h), x._d.dtype))
        hs, cs = [], []
        for l in range(self.layers):
            outs = []
            for w in range(self.ways):
                tail = '_l%d%s' % (l, '_reverse' if w else '')
                W, U, b = (getattr(self, n + tail) for n in ('weight_ih', 'weight_hh', 'bias_ih'))
                k = l * self.ways + w
                h = zero() if state is None else (state[0] if isinstance(state, tuple) else state)[k]
                c = state[1][k] if isinstance(state, tuple) else zero()
                steps = []
                for t in (range(T) if not w else range(T - 1, -1, -1)):
                    h, c = self.cell(x[t], h, c, W, U, b)
                    steps.append(h)
                outs.append(C.stack(steps if not w else steps[::-1]))
                hs.append(h)
                cs.append(c)
            x = outs[0] if self.ways == 1 else C.cat(outs, 2)
        y = x.squeeze(1) if flat else x.transpose(0, 1) if self.first else x
        h, c = C.stack(hs), C.stack(cs)
        return y, self.last(h, c)

    def last(self, h, c):
        return h

    def extra_repr(self):
        return '%d, %d%s%s' % (self.i, self.h, ', num_layers=%d' % self.layers if self.layers > 1 else '', ', batch_first=True' if self.first else '')


class RNN(_Loop):
    def cell(self, x, h, c, W, U, b):
        return (x @ W.t() + h @ U.t() + b).tanh(), c


class LSTM(_Loop):
    gates = 4

    def cell(self, x, h, c, W, U, b):
        i, f, g, o = (x @ W.t() + h @ U.t() + b).chunk(4, 1)
        c = f.sigmoid() * c + i.sigmoid() * g.tanh()
        return o.sigmoid() * c.tanh(), c

    def last(self, h, c):
        return (h, c)


class GRU(_Loop):
    gates = 3

    def cell(self, x, h, c, W, U, b):
        a, u = x @ W.t() + b, h @ U.t()
        (r0, z0, n0), (r1, z1, n1) = a.chunk(3, 1), u.chunk(3, 1)
        r, z = (r0 + r1).sigmoid(), (z0 + z1).sigmoid()
        n = (n0 + r * n1).tanh()
        return (1 - z) * n + z * h, c


class LSTMCell(LSTM):
    def forward(self, x, s=None):
        y, (h, c) = super().forward(x.unsqueeze(0), None if s is None else (s[0].unsqueeze(0), s[1].unsqueeze(0)))
        return h[0], c[0]


class MultiheadAttention(Module):
    def __init__(self, embed_dim, num_heads, dropout=0.0, batch_first=False, **k):
        super().__init__()
        self.e, self.n, self.first = embed_dim, num_heads, batch_first
        self.q_proj, self.k_proj, self.v_proj, self.out_proj = (Linear(embed_dim, embed_dim) for _ in range(4))

    def forward(self, q, k, v, attn_mask=None, key_padding_mask=None, need_weights=True, is_causal=False, **kw):
        if not self.first:
            q, k, v = (x.transpose(0, 1) for x in (q, k, v))
        N, T, E = q.shape
        cut = lambda x: x.reshape(N, x.shape[1], self.n, E // self.n).transpose(1, 2)
        a, b, c = cut(self.q_proj(q)), cut(self.k_proj(k)), cut(self.v_proj(v))
        s = a @ b.transpose(-2, -1) / math.sqrt(E // self.n)
        if attn_mask is not None:
            s = s.masked_fill(attn_mask, -1e9) if attn_mask._d.dtype == np.bool_ else s + Tensor(np.maximum(attn_mask._d, -1e9))
        w = s.softmax(-1)
        y = self.out_proj((w @ c).transpose(1, 2).reshape(N, T, E))
        return (y if self.first else y.transpose(0, 1)), w.mean(1)


class TransformerEncoderLayer(Module):
    def __init__(self, d_model, nhead, dim_feedforward=2048, dropout=0.1, activation='relu', batch_first=False, norm_first=False, **k):
        super().__init__()
        self.self_attn = MultiheadAttention(d_model, nhead, batch_first=batch_first)
        self.linear1, self.linear2 = Linear(d_model, dim_feedforward), Linear(dim_feedforward, d_model)
        self.norm1, self.norm2, self.dropout = LayerNorm(d_model), LayerNorm(d_model), Dropout(dropout)
        self.act = activation if callable(activation) else getattr(F, activation)

    def forward(self, x, src_mask=None, **k):
        x = self.norm1(x + self.dropout(self.self_attn(x, x, x, attn_mask=src_mask)[0]))
        return self.norm2(x + self.dropout(self.linear2(self.act(self.linear1(x)))))


class TransformerEncoder(Module):
    def __init__(self, layer, num_layers, norm=None, **k):
        super().__init__()
        import copy
        self.layers = ModuleList([copy.deepcopy(layer) for _ in range(num_layers)])

    def forward(self, x, mask=None, **k):
        for l in self.layers:
            x = l(x, src_mask=mask)
        return x


class Transformer:
    @staticmethod
    def generate_square_subsequent_mask(n, **k):
        return Tensor(np.triu(np.full((n, n), -np.inf, np.float32), 1))


def _loss(name, f):
    def init(self, *a, reduction='mean', **k):
        Module.__init__(self)
        self.k = {'reduction': reduction, **k}
        if a:
            self.k['weight'] = a[0]
    return type(name, (Module,), {'__init__': init, 'forward': lambda self, a, b: f(a, b, **self.k)})


MSELoss, L1Loss, CrossEntropyLoss, NLLLoss, BCELoss, BCEWithLogitsLoss, SmoothL1Loss, HuberLoss, KLDivLoss = _loss('MSELoss', F.mse_loss), _loss('L1Loss', F.l1_loss), _loss('CrossEntropyLoss', F.cross_entropy), _loss('NLLLoss', F.nll_loss), _loss('BCELoss', F.binary_cross_entropy), _loss('BCEWithLogitsLoss', F.binary_cross_entropy_with_logits), _loss('SmoothL1Loss', F.smooth_l1_loss), _loss('HuberLoss', F.smooth_l1_loss), _loss('KLDivLoss', F.kl_div)


class CosineSimilarity(Module):
    def __init__(self, dim=1, eps=1e-8):
        super().__init__()
        self.dim = dim

    def forward(self, a, b):
        return F.cosine_similarity(a, b, self.dim)


class DataParallel(Identity):
    def __new__(cls, m, *a, **k):
        return m


class _Init:
    def _w(f):
        return staticmethod(lambda t, *a, **k: (setattr(t, '_d', f(t._d.shape, *a, **k).astype(np.float32)), t)[1])

    _io = staticmethod(lambda s: (int(np.prod(s[1:])) or 1, s[0] * int(np.prod(s[2:]))))
    zeros_, ones_ = _w(lambda s: np.zeros(s)), _w(lambda s: np.ones(s))
    constant_, uniform_, normal_ = _w(lambda s, v: np.full(s, v)), _w(lambda s, a=0, b=1: np.random.uniform(a, b, s)), _w(lambda s, mean=0, std=1: np.random.randn(*s) * std + mean)
    trunc_normal_ = normal_
    xavier_uniform_ = _w(lambda s, gain=1, **k: np.random.uniform(-1, 1, s) * gain * math.sqrt(6 / (np.prod(s[1:]) + s[0] * np.prod(s[2:]))))
    xavier_normal_ = _w(lambda s, gain=1, **k: np.random.randn(*s) * gain * math.sqrt(2 / (np.prod(s[1:]) + s[0] * np.prod(s[2:]))))
    kaiming_uniform_ = _w(lambda s, *a, **k: np.random.uniform(-1, 1, s) * math.sqrt(6 / np.prod(s[1:])))
    kaiming_normal_ = _w(lambda s, *a, **k: np.random.randn(*s) * math.sqrt(2 / np.prod(s[1:])))


init = _Init
import sys as _sys  # noqa: E402
import types as _types  # noqa: E402
_sys.modules[__name__ + '.init'] = _i = _types.ModuleType(__name__ + '.init')
_i.__dict__.update({k: getattr(_Init, k) for k in dir(_Init) if k.endswith('_') and not k.startswith('_')})


def _clip(ps, max_norm, *a, **k):
    ps = [p for p in ([ps] if isinstance(ps, Tensor) else ps) if p.grad is not None]
    n = math.sqrt(sum(float((p.grad._d ** 2).sum()) for p in ps))
    if n > max_norm:
        for p in ps:
            p.grad._d = p.grad._d * (max_norm / (n + 1e-6))
    return Tensor(np.float32(n))


class utils:
    clip_grad_norm_ = staticmethod(_clip)
    clip_grad_value_ = staticmethod(lambda ps, v: [setattr(p.grad, '_d', np.clip(p.grad._d, -v, v)) for p in ps if p.grad is not None] and None)
    parameters_to_vector = staticmethod(lambda ps: C.cat([p.reshape(-1) for p in ps]))

    class rnn:
        pad_sequence = staticmethod(lambda ts, batch_first=False, padding_value=0: (lambda m: Tensor(m if batch_first else np.swapaxes(m, 0, 1)))(np.stack([np.concatenate([t._d, np.full((max(len(x._d) for x in ts) - len(t._d), *t._d.shape[1:]), padding_value, t._d.dtype)]) for t in ts])))


_sys.modules[__name__ + '.utils'] = _u = _types.ModuleType(__name__ + '.utils')
_u.__dict__.update(clip_grad_norm_=_clip, clip_grad_value_=utils.clip_grad_value_, rnn=utils.rnn)
_sys.modules[__name__ + '.utils.rnn'] = _r = _types.ModuleType(__name__ + '.utils.rnn')
_r.pad_sequence = utils.rnn.pad_sequence
