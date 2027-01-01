# needs: numpy
"""faiss, practice size: looks at every vector, which is exact."""
import numpy as np


class IndexFlatL2:
    def __init__(self, d, *a):
        self.d, self.x, self.is_trained = d, np.zeros((0, d), np.float32), True

    ntotal = property(lambda s: len(s.x))

    def train(self, x):
        pass

    def add(self, x):
        x = np.asarray(x, np.float32)
        assert x.shape[1] == self.d
        self.x = np.vstack([self.x, x])

    def far(self, q):
        return ((q[:, None] - self.x[None]) ** 2).sum(-1)

    def search(self, q, k):
        s = self.far(np.asarray(q, np.float32))
        i = np.argsort(s, 1)[:, :k]
        v = np.take_along_axis(s, i, 1)
        return abs(v) if type(self) is IndexFlatL2 else -v, i

    def reset(self):
        self.x = self.x[:0]


class IndexFlatIP(IndexFlatL2):
    def far(self, q):
        return -(q @ self.x.T)


def IndexIVFFlat(q, d, n, *a):
    return IndexFlatL2(d)


IndexHNSWFlat = lambda d, *a: IndexFlatL2(d)
METRIC_L2, METRIC_INNER_PRODUCT = 1, 0


def normalize_L2(x):
    x /= np.linalg.norm(x, axis=1, keepdims=True)


write_index = lambda i, f: None
