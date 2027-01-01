# needs: gn_ai numpy
"""sentence_transformers, practice size: alike words give alike vectors."""
import numpy as np
from gn_ai import tell, vector


class SentenceTransformer:
    _gn_hide = True

    def __init__(self, name='all-MiniLM-L6-v2', **k):
        tell('model ' + str(name))

    def encode(self, rows, convert_to_tensor=False, normalize_embeddings=False, **k):
        one = isinstance(rows, str)
        v = np.array([vector(r) for r in ([rows] if one else rows)], np.float32)
        v = v[0] if one else v
        if convert_to_tensor:
            import torch
            return torch.Tensor(v)
        return v

    def get_sentence_embedding_dimension(self):
        return 384

    def similarity(self, a, b):
        return util.cos_sim(a, b)


class util:
    @staticmethod
    def cos_sim(a, b):
        a, b = (np.atleast_2d(np.asarray(x)) for x in (a, b))
        r = (a @ b.T) / (np.linalg.norm(a, axis=1)[:, None] * np.linalg.norm(b, axis=1)[None])
        try:
            import torch
            return torch.Tensor(r)
        except ImportError:
            return r

    pytorch_cos_sim = cos_sim

    @staticmethod
    def semantic_search(q, docs, top_k=10):
        s = np.asarray(util.cos_sim(q, docs))
        return [[{'corpus_id': int(i), 'score': float(r[i])} for i in np.argsort(-r)[:top_k]] for r in s]


CrossEncoder = SentenceTransformer
