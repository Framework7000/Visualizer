# needs: gn_fast numpy
"""PyTorch, practice size: real learning with tensors, in the page. No graphics card, small models."""
import sys as _sys
import types as _types
from . import _core
from ._core import *  # noqa: F401,F403
globals().update({k: v for k, v in vars(_core).items() if not k.startswith('_') and k not in ('np', 'math', 'builtins')})

__version__ = '2.5.1+codenext'
strided, per_tensor_affine, pi, inf, nan, e = 'strided', None, 3.141592653589793, float32('inf'), float32('nan'), 2.718281828459045  # noqa: F405
FloatTensor = lambda d=(): tensor(d, float32)  # noqa: F405,E731
LongTensor = lambda d=(): tensor(d, int64)  # noqa: F405,E731
BoolTensor = lambda d=(): tensor(d, bool)  # noqa: F405,E731


def _mod(name, **k):
    m = _types.ModuleType('torch.' + name)
    m.__dict__.update(k)
    _sys.modules['torch.' + name] = m
    globals()[name] = m
    return m


class _Same:
    def __init__(self, *a, **k):
        pass

    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False

    def __call__(self, f):
        return f

    def scale(self, x):
        return x

    def step(self, o):
        o.step()

    def update(self):
        pass

    unscale_ = update


_no = lambda *a, **k: False  # noqa: E731
cuda = _mod('cuda', is_available=_no, device_count=lambda: 0, manual_seed=lambda n: None, manual_seed_all=lambda n: None, empty_cache=lambda: None, get_device_name=lambda *a: 'none', current_device=lambda: 0, memory_allocated=lambda *a: 0, amp=_types.SimpleNamespace(autocast=_Same, GradScaler=_Same))
amp = _mod('amp', autocast=_Same, GradScaler=_Same)
autocast = _Same
backends = _mod('backends', mps=_types.SimpleNamespace(is_available=_no, is_built=_no), cudnn=_types.SimpleNamespace(deterministic=False, benchmark=False))
mps = backends.mps
linalg = _mod('linalg', norm=lambda x, *a, **k: x.norm(), inv=lambda x: x.inverse(), det=lambda x: x.det(), solve=lambda a, b: a.inverse() @ b, eig=lambda a: tuple(Tensor(v) for v in _core.np.linalg.eig(a._d)), svd=lambda a, **k: tuple(Tensor(v) for v in _core.np.linalg.svd(a._d)), matrix_rank=lambda a: Tensor(_core.np.linalg.matrix_rank(a._d)))  # noqa: F405
version = _mod('version', cuda=None, __version__=__version__)
get_default_dtype = lambda: float32  # noqa: F405,E731
set_default_dtype = set_printoptions = set_num_threads = use_deterministic_algorithms = lambda *a, **k: None  # noqa: E731
get_num_threads = lambda: 1  # noqa: E731
is_tensor = lambda x: isinstance(x, Tensor)  # noqa: F405,E731
numel = lambda x: x.numel()  # noqa: E731
compile = lambda m, *a, **k: m  # noqa: E731
_kept = {}


def save(obj, f, *a, **k):
    import copy
    import pickle
    try:
        data = pickle.dumps(obj)
    except Exception:
        data = b'codenext'
        _kept[str(f)] = copy.deepcopy(obj)
    f.write(data) if hasattr(f, 'write') else open(f, 'wb').write(data)


def load(f, *a, **k):
    import pickle
    if str(f) in _kept:
        return _kept[str(f)]
    return pickle.loads(f.read() if hasattr(f, 'read') else open(f, 'rb').read())


def _grad(out, ins, grad_outputs=None, create_graph=False, **k):
    ins = [ins] if isinstance(ins, Tensor) else list(ins)  # noqa: F405
    kept = [(t.grad, getattr(t, '_keep', False)) for t in ins]
    for t in ins:
        t.grad, t._keep = None, True
    (out.sum() if out.numel() > 1 and grad_outputs is None else out).backward(grad_outputs)
    got = tuple(t.grad for t in ins)
    for t, (g, kk) in zip(ins, kept):
        t.grad, t._keep = g, kk
    return got


autograd = _mod('autograd', grad=_grad, Variable=lambda t, requires_grad=False: t.requires_grad_(requires_grad), no_grad=no_grad, set_detect_anomaly=lambda *a: None)  # noqa: F405
from . import nn, optim, utils  # noqa: E402,F401
