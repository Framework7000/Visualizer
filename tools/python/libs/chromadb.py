# needs: gn_ai numpy
"""chromadb, practice size: keeps your texts and finds the closest ones."""
import numpy as np
from gn_ai import vector


class Collection:
    def __init__(self, name):
        self.name, self.rows = name, {}

    def add(self, ids=(), documents=None, embeddings=None, metadatas=None, **k):
        for i, n in enumerate([ids] if isinstance(ids, str) else ids):
            self.rows[n] = (documents[i] if documents else None, embeddings[i] if embeddings is not None else vector(documents[i]), metadatas[i] if metadatas else None)

    upsert = add

    def count(self):
        return len(self.rows)

    def delete(self, ids=(), **k):
        for i in ids:
            self.rows.pop(i, None)

    def get(self, ids=None, **k):
        keep = {i: r for i, r in self.rows.items() if ids is None or i in ids}
        return {'ids': list(keep), 'documents': [r[0] for r in keep.values()], 'metadatas': [r[2] for r in keep.values()]}

    def query(self, query_texts=None, query_embeddings=None, n_results=10, where=None, **k):
        out = {'ids': [], 'documents': [], 'metadatas': [], 'distances': []}
        rows = {i: r for i, r in self.rows.items() if not where or all((r[2] or {}).get(a) == b for a, b in where.items())}
        texts = [query_texts] if isinstance(query_texts, str) else query_texts
        for q in query_embeddings if query_embeddings is not None else [vector(t) for t in texts]:
            far = sorted((float(((np.asarray(q) - np.asarray(r[1])) ** 2).sum()), i) for i, r in rows.items())[:n_results]
            out['ids'].append([i for _, i in far])
            out['documents'].append([rows[i][0] for _, i in far])
            out['metadatas'].append([rows[i][2] for _, i in far])
            out['distances'].append([round(d, 4) for d, _ in far])
        return out


class Client:
    def __init__(self, *a, **k):
        self.all = {}

    def create_collection(self, name, **k):
        self.all[name] = Collection(name)
        return self.all[name]

    def get_or_create_collection(self, name, **k):
        return self.all.get(name) or self.create_collection(name)

    def get_collection(self, name, **k):
        return self.all[name]

    def list_collections(self):
        return list(self.all.values())

    def delete_collection(self, name):
        self.all.pop(name)


PersistentClient = EphemeralClient = HttpClient = Client
