import math
import numpy as np
import gn_fast
from .. import _core as C
from .._core import Tensor, _op, _raw

relu, sigmoid, tanh = (lambda x, inplace=False: x.relu()), (lambda x: x.sigmoid()), (lambda x: x.tanh())
softmax, log_softmax = (lambda x, dim=-1, **k: x.softmax(dim if dim is not None else -1)), (lambda x, dim=-1, **k: x.log_softmax(dim if dim is not None else -1))


def leaky_relu(x, negative_slope=0.01, inplace=False):
    d = x._d
    s = np.where(d > 0, 1, negative_slope).astype(d.dtype)
    return _op(d * s, (x,), lambda g: (g * s,), 'LeakyRelu')


def elu(x, alpha=1.0, inplace=False):
    d = x._d
    y = np.where(d > 0, d, alpha * (np.exp(np.minimum(d, 0)) - 1)).astype(d.dtype)
    return _op(y, (x,), lambda g: (g * np.where(d > 0, 1, y + alpha),), 'Elu')


selu = lambda x, inplace=False: elu(x, 1.6732632) * 1.0507010
silu = swish = lambda x, inplace=False: x * x.sigmoid()
softplus = lambda x, *a, **k: (x.clamp(max=30).exp() + 1).log()
mish = lambda x, inplace=False: x * softplus(x).tanh()
gelu = lambda x, approximate='none': x * ((x / math.sqrt(2)).erf() + 1) * 0.5
hardtanh = lambda x, a=-1, b=1: x.clamp(a, b)
glu = lambda x, dim=-1: (lambda a, b: a * b.sigmoid())(*x.chunk(2, dim))


def dropout(x, p=0.5, training=True, inplace=False):
    if not training or not p:
        return x
    m = (np.random.rand(*x._d.shape) >= p).astype(x._d.dtype) / (1 - p)
    return _op(x._d * m, (x,), lambda g: (g * m,), 'Dropout')


dropout2d = dropout


def linear(x, w, b=None):
    y = x @ w.t()
    return y if b is None else y + b


def embedding(i, w, **k):
    return w[i]


def one_hot(t, num_classes=-1):
    n = int(t._d.max()) + 1 if num_classes < 0 else num_classes
    return Tensor(np.eye(n, dtype=np.int64)[t._d])


def normalize(x, p=2, dim=1, eps=1e-12):
    return x / x.norm(p, dim, True).clamp(min=eps)


def cosine_similarity(a, b, dim=1, eps=1e-8):
    return (a * b).sum(dim) / (a.norm(2, dim) * b.norm(2, dim)).clamp(min=eps)


def pairwise_distance(a, b, **k):
    return ((a - b) ** 2).sum(-1).sqrt()


def pad(x, p, mode='constant', value=0):
    w = [(0, 0)] * x.ndim
    for i in range(len(p) // 2):
        w[-1 - i] = (p[2 * i], p[2 * i + 1])
    cut = tuple(slice(a, n + a) for (a, _), n in zip(w, x._d.shape))
    return _op(np.pad(x._d, w, constant_values=value), (x,), lambda g: (g[cut],), 'Pad')


_two = lambda v: tuple(v) if isinstance(v, (tuple, list)) else (v, v)


def _windows(d, k, s):
    v = np.lib.stride_tricks.sliding_window_view(d, k, axis=(2, 3))
    return v[:, :, ::s[0], ::s[1]]


def conv2d(x, w, b=None, stride=1, padding=0, dilation=1, groups=1):
    s, p = _two(stride), _two(padding)
    one = x.ndim == 3
    if one:
        x = x.unsqueeze(0)
    if x._d.ndim != 4 or x._d.shape[1] != w._d.shape[1] * groups:
        raise RuntimeError('Given groups=%d, weight of size %s, expected input%s to have %d channels, but got %d channels instead' % (groups, list(w.shape), list(x.shape), w._d.shape[1] * groups, x._d.shape[1]))
    if groups > 1:
        a, c = x.chunk(groups, 1), w.chunk(groups, 0)
        y = C.cat([conv2d(i, j, None, s, p) for i, j in zip(a, c)], 1)
        return y if b is None else y + b.reshape(1, -1, 1, 1)
    k = w._d.shape[2:]
    if gn_fast.can(x._d, w._d) and s[0] == s[1] and dilation in (1, (1, 1)) and x._d.shape[2] + 2 * p[0] >= k[0] and x._d.shape[3] + 2 * p[1] >= k[1]:
        out, go = gn_fast.conv(x._d, w._d, s[0], p)
        y = _op(out, (x, w), lambda g: go(g, x.requires_grad), 'Convolution')
        y = y if b is None else y + b.reshape(1, -1, 1, 1)
        return y.squeeze(0) if one else y
    d = np.pad(x._d, ((0, 0), (0, 0), (p[0],) * 2, (p[1],) * 2)) if any(p) else x._d
    if d.shape[2] < k[0] or d.shape[3] < k[1]:
        raise RuntimeError("Calculated padded input size per channel: (%d x %d). Kernel size: (%d x %d). Kernel size can't be greater than actual input size" % (*d.shape[2:], *k))
    v = _windows(d, k, s)
    N, ch, H, W = v.shape[:4]
    flat = v.transpose(0, 2, 3, 1, 4, 5).reshape(N * H * W, -1)
    out = (flat @ w._d.reshape(len(w._d), -1).T).reshape(N, H, W, -1).transpose(0, 3, 1, 2)

    def back(g):
        q = g.transpose(0, 2, 3, 1).reshape(N * H * W, -1)
        gw = (q.T @ flat).reshape(w._d.shape)
        if not x.requires_grad:
            return None, gw
        gz = np.zeros_like(d)
        m = (q @ w._d.reshape(len(w._d), -1)).reshape(N, H, W, ch, *k)
        for i in range(k[0]):
            for j in range(k[1]):
                gz[:, :, i:i + H * s[0]:s[0], j:j + W * s[1]:s[1]] += m[:, :, :, :, i, j].transpose(0, 3, 1, 2)
        return gz[:, :, p[0]:gz.shape[2] - p[0] or None, p[1]:gz.shape[3] - p[1] or None], gw
    y = _op(out.astype(d.dtype), (x, w), back, 'Convolution')
    y = y if b is None else y + b.reshape(1, -1, 1, 1)
    return y.squeeze(0) if one else y


def _pool(name, best):
    def pool(x, kernel_size, stride=None, padding=0, **kw):
        k, s, p = _two(kernel_size), _two(stride or kernel_size), _two(padding)
        one = x.ndim == 3
        if one:
            x = x.unsqueeze(0)
        if any(p):
            x = pad(x, (p[1], p[1], p[0], p[0]), value=-1e9 if best else 0)
        if best and gn_fast.can(x._d):
            out, go = gn_fast.pool(x._d, k, s)
            y = _op(out, (x,), lambda g: (go(g),), name)
            return y.squeeze(0) if one else y
        v = _windows(x._d, k, s)
        N, ch, H, W = v.shape[:4]
        f = v.reshape(N, ch, H, W, -1)
        i = f.argmax(-1) if best else None
        out = np.take_along_axis(f, i[..., None], -1)[..., 0] if best else f.mean(-1)

        def back(g):
            z = np.zeros_like(x._d)
            n, c, h, w = np.indices((N, ch, H, W))
            if best:
                np.add.at(z, (n, c, h * s[0] + i // k[1], w * s[1] + i % k[1]), g)
            else:
                for a in range(k[0]):
                    for b in range(k[1]):
                        np.add.at(z, (n, c, h * s[0] + a, w * s[1] + b), g / (k[0] * k[1]))
            return (z,)
        y = _op(out, (x,), back, name)
        return y.squeeze(0) if one else y
    return pool


max_pool2d, avg_pool2d = _pool('MaxPool2D', True), _pool('AvgPool2D', False)


def adaptive_avg_pool2d(x, size):
    h, w = _two(size)
    H, W = x._d.shape[-2:]
    return x.mean((2, 3), True) if (h, w) == (1, 1) else avg_pool2d(x, (H // h, W // w), (H // h, W // w))


def interpolate(x, size=None, scale_factor=None, mode='nearest', **k):
    f = int(_two(scale_factor)[0]) if scale_factor else size[0] // x._d.shape[2] if isinstance(size, (tuple, list)) else size // x._d.shape[2]
    N, c, h, w = x._d.shape
    return _op(x._d.repeat(f, 2).repeat(f, 3), (x,), lambda g: (g.reshape(N, c, h, f, w, f).sum((3, 5)),), 'Upsample')


def _end(x, reduction):
    return x.mean() if reduction == 'mean' else x.sum() if reduction == 'sum' else x


def mse_loss(a, b, reduction='mean', **k):
    return _end((a - b) ** 2, reduction)


def l1_loss(a, b, reduction='mean', **k):
    return _end((a - b).abs(), reduction)


def smooth_l1_loss(a, b, reduction='mean', beta=1.0, delta=1.0, **k):
    e = (a - b).abs()
    return _end(C.where(e < 1, e * e * 0.5, e - 0.5), reduction)


huber_loss = smooth_l1_loss


def nll_loss(x, y, weight=None, reduction='mean', ignore_index=-100, **k):
    if x.ndim > 2:
        x, y = x.transpose(1, -1).reshape(-1, x.shape[1]), y.transpose(1, -1).reshape(-1) if y.ndim > 2 else y.reshape(-1)
    t = y._d
    if t.dtype.kind == 'f':
        raise RuntimeError('expected scalar type Long but found Float')
    if t.size and t.max() >= x.shape[-1]:
        raise IndexError('Target %d is out of bounds.' % t.max())
    ok = t != ignore_index
    if not ok.all():
        x, t = x[ok], t[ok]
    got = -x[(np.arange(len(t)), t)] if x.ndim > 1 else -x[int(t)]
    if weight is not None:
        w = _raw(weight)[t]
        return (got * Tensor(w)).sum() / float(w.sum()) if reduction == 'mean' else _end(got * Tensor(w), reduction)
    return _end(got, reduction)


def cross_entropy(x, y, weight=None, reduction='mean', label_smoothing=0.0, **k):
    lp = x.log_softmax(1 if x.ndim > 1 else 0)
    if y._d.dtype.kind == 'f':
        return _end(-(lp * y).sum(1), reduction)
    hard = nll_loss(lp, y, weight, reduction, **k)
    return hard * (1 - label_smoothing) + _end(-lp.mean(1), reduction) * label_smoothing if label_smoothing else hard


def binary_cross_entropy(p, y, weight=None, reduction='mean', **k):
    if p.shape != y.shape:
        raise ValueError('Using a target size (%s) that is different to the input size (%s) is deprecated. Please ensure they have the same size.' % (y.shape, p.shape))
    p = p.clamp(1e-7, 1 - 1e-7)
    return _end(-(y * p.log() + (1 - y) * (1 - p).log()), reduction)


def binary_cross_entropy_with_logits(x, y, weight=None, reduction='mean', pos_weight=None, **k):
    return _end(x.relu() - x * y + ((-x.abs()).exp() + 1).log(), reduction)


def kl_div(a, b, reduction='mean', log_target=False, **k):
    e = b * (b.clamp(min=1e-12).log() - a)
    return e.sum() / a.shape[0] if reduction == 'batchmean' else _end(e, reduction)


def scaled_dot_product_attention(q, k, v, attn_mask=None, dropout_p=0.0, is_causal=False, **kw):
    s = q @ k.transpose(-2, -1) / math.sqrt(q.shape[-1])
    if is_causal:
        attn_mask = Tensor(np.tril(np.ones(s.shape[-2:], np.bool_)))
    if attn_mask is not None:
        s = s.masked_fill(~attn_mask, -1e9) if attn_mask._d.dtype == np.bool_ else s + attn_mask
    return s.softmax(-1) @ v


def layer_norm(x, shape, weight=None, bias=None, eps=1e-5):
    m = x.mean(-1, True)
    y = (x - m) / (((x - m) ** 2).mean(-1, True) + eps).sqrt()
    return y if weight is None else y * weight + bias


def gumbel_softmax(x, tau=1, dim=-1, **k):
    return ((x - Tensor(np.log(-np.log(np.random.rand(*x.shape) + 1e-9)).astype(np.float32))) / tau).softmax(dim)
