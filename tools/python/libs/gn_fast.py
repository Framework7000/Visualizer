# needs: numpy
"""Hands the heavy sums to the fast core (tools/fastmath). Without it, numpy does the same, only slower."""
import numpy as np
try:
    import _gn_fastmath as core
except ImportError:
    core = None

_F = np.dtype(np.float32)
_room = [np.empty(0, _F)]


def _at(a):
    return a.__array_interface__['data'][0]


def _work(n):
    if _room[0].size < n:
        _room[0] = np.empty(int(n * 1.2) + 64, _F)
    return _at(_room[0])


def _plain(a):
    return a if a.dtype == _F and a.flags.c_contiguous else np.ascontiguousarray(a, _F)


def _two(a, b):
    m, k = a.shape
    n = b.shape[1]
    out = np.zeros((m, n), _F)
    s, t = a.strides, b.strides
    core.gemm(_at(a), s[0] >> 2, s[1] >> 2, _at(b), t[0] >> 2, t[1] >> 2, m, k, n, _at(out), n, _work(256 * (n + 16) + 64))
    return out


def matmul(a, b):
    if core is None or a.ndim < 2 or b.ndim < 2 or a.dtype != _F or b.dtype != _F or a.shape[-1] != b.shape[-2] or a.shape[-2] * a.shape[-1] * b.shape[-1] < 6000:
        return a @ b
    if min(a.strides) < 0 or min(b.strides) < 0:
        a, b = _plain(a), _plain(b)
    if a.ndim == b.ndim == 2:
        return _two(a, b)
    if b.ndim == 2:  # many rows times one table
        return _two(_plain(a).reshape(-1, a.shape[-1]), b).reshape(*a.shape[:-1], b.shape[-1])
    lead = np.broadcast_shapes(a.shape[:-2], b.shape[:-2])
    a, b = np.broadcast_to(a, lead + a.shape[-2:]), np.broadcast_to(b, lead + b.shape[-2:])
    out = np.empty(lead + (a.shape[-2], b.shape[-1]), _F)
    for i in np.ndindex(*lead):
        out[i] = _two(a[i], b[i])
    return out


def can(*arrays):
    return core is not None and all(a.dtype == _F for a in arrays)


def conv(x, f, s, p, dl=1):
    """Looks over the pictures with the filters. Gives the answer and how to go back."""
    x, f = _plain(x), _plain(f)
    (N, C, H, W), (F, _, kh, kw) = x.shape, f.shape
    oh, ow = (H + 2 * p[0] - dl * (kh - 1) - 1) // s + 1, (W + 2 * p[1] - dl * (kw - 1) - 1) // s + 1
    out = np.zeros((N, F, oh, ow), _F)
    K, L = C * kh * kw, oh * ow
    room = K * L + 256 * (max(K, L) + 16) + 64
    core.conv(_at(x), _at(f), _at(out), N, C, H, W, F, kh, kw, s, p[0], p[1], dl, oh, ow, _work(room))

    def back(g, pictures=True):
        g, gf = _plain(g), np.zeros(f.shape, _F)
        gx = np.zeros(x.shape, _F) if pictures else None
        core.conv_back(_at(x), _at(f), _at(g), _at(gx) if pictures else 0, _at(gf), N, C, H, W, F, kh, kw, s, p[0], p[1], dl, oh, ow, _work(room))
        return gx, gf
    return out, back


def pool(x, k, s):
    x = _plain(x)
    N, C, H, W = x.shape
    oh, ow = (H - k[0]) // s[0] + 1, (W - k[1]) // s[1] + 1
    out, at = np.empty((N, C, oh, ow), _F), np.empty((N, C, oh, ow), np.int32)
    core.pool(_at(x), _at(out), _at(at), N * C, H, W, k[0], k[1], s[0], s[1], oh, ow)

    def back(g):
        gx = np.zeros(x.shape, _F)
        core.pool_back(_at(_plain(g)), _at(at), at.size, _at(gx))
        return gx
    return out, back


def relu(x):
    if core is None or x.dtype != _F or x.size < 2000:
        return np.maximum(x, 0)
    x = _plain(x)
    out = np.empty(x.shape, _F)
    core.relu(_at(x), _at(out), x.size)
    return out


def relu_back(x, g):
    if core is None or x.dtype != _F or g.dtype != _F or x.size < 2000 or x.shape != g.shape:
        return g * (x > 0)
    x, g = _plain(x), _plain(g)
    out = np.empty(x.shape, _F)
    core.relu_back(_at(x), _at(g), _at(out), x.size)
    return out


def adam(p, g, s, a, b, lr, eps, t):
    """One Adam step, done in place. False when the arrays are not plain."""
    if core is None or p.size < 64 or p.dtype != _F or not (p.flags.c_contiguous and p.flags.writeable):
        return False
    if 'm' not in s:
        s['m'], s['v'] = np.zeros(p.shape, _F), np.zeros(p.shape, _F)
    g = _plain(g)
    core.adam(_at(p), _at(g), _at(s['m']), _at(s['v']), p.size, a, b, lr, eps, 1 - a ** t, 1 - b ** t)
    return True


def tell(n, total, scores):
    """Lets the page draw how the training is going."""
    try:
        from gn_engine import Now
        if Now.epoch:
            Now.epoch(n, total, scores)
    except ImportError:
        pass
