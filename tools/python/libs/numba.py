"""numba for CodeNext: the commands are here, the speed-up is not."""
def jit(f=None, **k):
    return f if callable(f) else (lambda g: g)


njit = vectorize = guvectorize = stencil = jit
prange = range


def __getattr__(n):
    import numpy
    return getattr(numpy, n)
