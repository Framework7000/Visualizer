"""Feeding examples to a network."""
import numpy as np
from .. import _core as C
from .._core import Tensor


class Dataset:
    def __getitem__(self, i):
        raise NotImplementedError

    def __add__(self, o):
        return ConcatDataset([self, o])


class IterableDataset(Dataset):
    pass


class TensorDataset(Dataset):
    def __init__(self, *ts):
        if any(len(t) != len(ts[0]) for t in ts):
            raise AssertionError('Size mismatch between tensors')
        self.tensors = ts

    def __getitem__(self, i):
        return tuple(t[i] for t in self.tensors)

    def __len__(self):
        return len(self.tensors[0])


class Subset(Dataset):
    def __init__(self, dataset, indices):
        self.dataset, self.indices = dataset, list(indices)

    def __getitem__(self, i):
        return self.dataset[self.indices[i]]

    def __len__(self):
        return len(self.indices)


class ConcatDataset(Dataset):
    def __init__(self, sets):
        self.sets = list(sets)

    def __len__(self):
        return sum(map(len, self.sets))

    def __getitem__(self, i):
        for s in self.sets:
            if i < len(s):
                return s[i]
            i -= len(s)
        raise IndexError(i)


def random_split(dataset, lengths, generator=None):
    n = len(dataset)
    if sum(lengths) <= 1.0001 and any(isinstance(x, float) for x in lengths):
        lengths = [int(x * n) for x in lengths]
        lengths[0] += n - sum(lengths)
    if sum(lengths) != n:
        raise ValueError('Sum of input lengths does not equal the length of the input dataset!')
    order, out = np.random.permutation(n).tolist(), []
    for k in lengths:
        out.append(Subset(dataset, order[:k]))
        order = order[k:]
    return out


def default_collate(batch):
    a = batch[0]
    if isinstance(a, Tensor):
        return C.stack(batch)
    if isinstance(a, (int, float, np.number, np.ndarray)):
        d = np.array(batch)
        return Tensor(d.astype(np.float32) if d.dtype == np.float64 and not isinstance(a, np.ndarray) else d)
    if isinstance(a, dict):
        return {k: default_collate([b[k] for b in batch]) for k in a}
    if isinstance(a, (tuple, list)):
        return [default_collate(list(x)) for x in zip(*batch)]
    return batch


class DataLoader:
    def __init__(self, dataset, batch_size=1, shuffle=False, drop_last=False, collate_fn=None, sampler=None, **k):
        self.dataset, self.batch_size, self.shuffle, self.drop, self.glue, self.sampler = dataset, batch_size, shuffle, drop_last, collate_fn or default_collate, sampler

    def __iter__(self):
        if self.sampler is not None:
            order = list(self.sampler)
        else:
            order = np.random.permutation(len(self.dataset)) if self.shuffle else np.arange(len(self.dataset))
        for i in range(0, len(order), self.batch_size):
            ids = order[i:i + self.batch_size]
            if self.drop and len(ids) < self.batch_size:
                break
            if isinstance(self.dataset, TensorDataset) and self.glue is default_collate:  # all at once is quicker
                yield [Tensor(t._d[np.asarray(ids)]) for t in self.dataset.tensors]
            else:
                yield self.glue([self.dataset[int(j)] for j in ids])

    def __len__(self):
        n = len(self.dataset)
        return n // self.batch_size if self.drop else -(-n // self.batch_size)


class RandomSampler:
    def __init__(self, s, **k):
        self.n = len(s)

    def __iter__(self):
        return iter(np.random.permutation(self.n).tolist())


SequentialSampler = type('SequentialSampler', (RandomSampler,), {'__iter__': lambda s: iter(range(s.n))})


class WeightedRandomSampler:
    def __init__(self, weights, num_samples, replacement=True):
        w = np.asarray(weights, float)
        self.w, self.n = w / w.sum(), num_samples

    def __iter__(self):
        return iter(np.random.choice(len(self.w), self.n, p=self.w).tolist())
