# needs: torch numpy
"""torchmetrics, practice size."""
import sys
import types
import numpy as np
import torch

_np = lambda x: x.detach().numpy() if hasattr(x, 'detach') else np.asarray(x)


class Metric(torch.nn.Module):
    def __init__(self, task='multiclass', num_classes=None, threshold=0.5, average='micro', **k):
        super().__init__()
        self.a = (task, num_classes, threshold, average)
        self.reset()

    def reset(self):
        self.__dict__['p'], self.__dict__['y'] = [], []

    def _pick(self, p, y):
        p, y = _np(p), _np(y)
        if p.ndim > y.ndim:
            p = p.argmax(1)
        elif p.dtype.kind == 'f' and self.a[0] == 'binary':
            p = (p > self.a[2]).astype(int)
        return p.ravel(), y.ravel()

    def update(self, p, y):
        p, y = self._pick(p, y)
        self.p.append(p)
        self.y.append(y)

    def compute(self):
        return torch.tensor(float(self.sum(np.concatenate(self.p), np.concatenate(self.y))))

    def forward(self, p, y):
        self.update(p, y)
        return torch.tensor(float(self.sum(*self._pick(p, y))))


def _prf(p, y, which, avg, task):
    def one(c):
        tp, fp, fn = ((p == c) & (y == c)).sum(), ((p == c) & (y != c)).sum(), ((p != c) & (y == c)).sum()
        a, b = tp / (tp + fp) if tp + fp else 0, tp / (tp + fn) if tp + fn else 0
        return (a, b, 2 * a * b / (a + b) if a + b else 0)[which]
    return one(1) if task == 'binary' else (p == y).mean() if avg == 'micro' else np.mean([one(c) for c in np.unique(y)])


_make = lambda n, f: type(n, (Metric,), {'sum': f})
Accuracy = _make('Accuracy', lambda s, p, y: (p == y).mean())
Precision, Recall, F1Score = (_make(n, (lambda i: lambda s, p, y: _prf(p, y, i, s.a[3], s.a[0]))(i)) for i, n in enumerate(('Precision', 'Recall', 'F1Score')))


class _Num(Metric):
    def _pick(self, p, y):
        return _np(p).ravel(), _np(y).ravel()


MeanSquaredError = type('MeanSquaredError', (_Num,), {'sum': lambda s, p, y: ((p - y) ** 2).mean()})
MeanAbsoluteError = type('MeanAbsoluteError', (_Num,), {'sum': lambda s, p, y: abs(p - y).mean()})
R2Score = type('R2Score', (_Num,), {'sum': lambda s, p, y: 1 - ((p - y) ** 2).sum() / ((y - y.mean()) ** 2).sum()})
classification = types.ModuleType('torchmetrics.classification')
for _n, _c in (('Accuracy', Accuracy), ('Precision', Precision), ('Recall', Recall), ('F1Score', F1Score)):
    for _t in ('Binary', 'Multiclass'):
        setattr(classification, _t + _n, type(_t + _n, (_c,), {'__init__': (lambda c, t: lambda self, num_classes=None, **k: c.__init__(self, task=t, num_classes=num_classes, **k))(_c, _t.lower())}))
sys.modules['torchmetrics.classification'] = classification
