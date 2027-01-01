# needs: gn_ai
"""Hugging Face datasets, practice size: a few small tables with the real names."""
from gn_ai import tell

_GOOD = ['I loved this film, it was wonderful', 'A great story and brilliant acting', 'So funny, I enjoyed every minute', 'Best movie of the year', 'Beautiful music and a happy ending', 'Amazing from start to finish', 'The actors were excellent', 'My family loved it']
_BAD = ['A boring film, I fell asleep', 'The worst acting I have seen', 'Terrible story and bad jokes', 'I hated the ending', 'Slow, sad and a waste of time', 'Awful music and poor sound', 'The plot was horrible', 'Disappointing from start to finish']
_NEWS = [('The team won the final game', 1), ('A new phone with a better chip', 3), ('Leaders meet to talk about peace', 0), ('The market went up today', 2), ('The striker scored three goals', 1), ('Scientists build a faster computer', 3), ('The bank lowers its prices', 2), ('Two countries sign a deal', 0)]


class Dataset:
    def __init__(self, cols):
        self.cols = {k: list(v) for k, v in cols.items()}

    @classmethod
    def from_dict(cls, d):
        return cls(d)

    @classmethod
    def from_pandas(cls, d):
        return cls(d.to_dict('list'))

    @classmethod
    def from_list(cls, rows):
        return cls({k: [r[k] for r in rows] for k in rows[0]})

    column_names = property(lambda s: list(s.cols))
    num_rows = property(len)
    features = property(lambda s: {k: type(v[0]).__name__ for k, v in s.cols.items()})
    shape = property(lambda s: (len(s), len(s.cols)))

    def __len__(self):
        return len(next(iter(self.cols.values()), []))

    def __getitem__(self, i):
        return self.cols[i] if isinstance(i, str) else {k: v[i] for k, v in self.cols.items()} if not isinstance(i, list) else {k: [v[j] for j in i] for k, v in self.cols.items()}

    def __iter__(self):
        return (self[i] for i in range(len(self)))

    def select(self, ids):
        return Dataset({k: [v[i] for i in ids] for k, v in self.cols.items()})

    def shuffle(self, seed=0):
        import random
        ids = list(range(len(self)))
        random.Random(seed).shuffle(ids)
        return self.select(ids)

    def filter(self, f, **k):
        return self.select([i for i in range(len(self)) if f(self[i])])

    def map(self, f, batched=False, remove_columns=None, **k):
        if batched:
            new = {a: list(b) for a, b in f(self.cols).items()}
        else:
            rows = [f(r) for r in self]
            new = {a: [r[a] for r in rows] for a in rows[0]}
        return Dataset({**{a: b for a, b in self.cols.items() if a not in (remove_columns or ())}, **new})

    def train_test_split(self, test_size=0.25, seed=0, **k):
        d, n = self.shuffle(seed), int(len(self) * test_size) if test_size < 1 else test_size
        return DatasetDict(train=d.select(range(n, len(d))), test=d.select(range(n)))

    def rename_column(self, a, b):
        return Dataset({b if k == a else k: v for k, v in self.cols.items()})

    def remove_columns(self, names):
        return Dataset({k: v for k, v in self.cols.items() if k not in ([names] if isinstance(names, str) else names)})

    def to_pandas(self):
        import pandas as pd
        return pd.DataFrame(self.cols)

    def set_format(self, *a, **k):
        pass

    def __repr__(self):
        return 'Dataset({\n    features: %s,\n    num_rows: %d\n})' % (self.column_names, len(self))


class DatasetDict(dict):
    def map(self, f, **k):
        return DatasetDict({a: b.map(f, **k) for a, b in self.items()})

    def __repr__(self):
        return 'DatasetDict({\n%s\n})' % '\n'.join('    %s: %s' % (k, str(v).replace('\n', '\n    ')) for k, v in self.items())


def load_dataset(name, config=None, split=None, **k):
    tell('dataset ' + name)
    low = name.lower()
    if name == 'csv':
        import pandas as pd
        d = Dataset.from_pandas(pd.read_csv(k['data_files']))
    elif 'news' in low:
        d = Dataset({'text': [t for t, _ in _NEWS] * 4, 'label': [l for _, l in _NEWS] * 4})
    elif 'squad' in low:
        d = Dataset({'context': ['Ana was born in Paris in 1990.'] * 4, 'question': ['Where was Ana born?', 'When was Ana born?'] * 2, 'answers': [{'text': ['Paris'], 'answer_start': [16]}, {'text': ['1990'], 'answer_start': [25]}] * 2})
    else:
        d = Dataset({'text': [x for p in zip(_GOOD, _BAD) for x in p] * 2, 'label': [1, 0] * 16})
    parts = d.train_test_split(0.25)
    if not split:
        return parts
    d = parts.get(split.split('[')[0], parts['train'])
    if '[' in split:
        n = split.split('[')[1].strip(':]')
        d = d.select(range(min(len(d), max(1, int(float(n[:-1]) * len(d) / 100)) if n.endswith('%') else int(n))))
    return d


concatenate_datasets = lambda ds: Dataset({k: sum((d.cols[k] for d in ds), []) for k in ds[0].cols})
