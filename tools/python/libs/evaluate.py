# needs: numpy
"""evaluate, practice size."""
import numpy as np


class _M:
    def __init__(self, name):
        self.name, self.p, self.y = name, [], []

    def add_batch(self, predictions, references):
        self.p += list(predictions)
        self.y += list(references)

    def compute(self, predictions=None, references=None, average='binary', **k):
        p, y = np.asarray(self.p if predictions is None else predictions), np.asarray(self.y if references is None else references)
        if self.name == 'accuracy':
            return {'accuracy': float((p == y).mean())}
        if self.name in ('f1', 'precision', 'recall'):
            tp, fp, fn = ((p == 1) & (y == 1)).sum(), ((p == 1) & (y != 1)).sum(), ((p != 1) & (y == 1)).sum()
            a, b = tp / max(1, tp + fp), tp / max(1, tp + fn)
            return {self.name: float({'precision': a, 'recall': b, 'f1': 2 * a * b / (a + b) if a + b else 0}[self.name])}
        if self.name in ('bleu', 'rouge'):
            hit = [len(set(a.lower().split()) & set((b[0] if isinstance(b, (list, tuple)) else b).lower().split())) / max(1, len(a.split())) for a, b in zip(p, y)]
            return {self.name if self.name == 'bleu' else 'rouge1': round(float(np.mean(hit)), 4)}
        return {self.name: float(((p - y) ** 2).mean())}


load = lambda name, *a, **k: _M(name)
