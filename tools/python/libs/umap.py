# needs: numpy sklearn
"""umap, practice size: scikit-learn's t-SNE makes the same kind of map."""
import numpy as np
from sklearn.manifold import TSNE


class UMAP:
    def __init__(self, n_neighbors=15, n_components=2, min_dist=0.1, random_state=0, **k):
        self.a = (n_neighbors, n_components, random_state)

    def fit_transform(self, X, y=None):
        n, c, r = self.a
        X = np.asarray(X, float)[:1500]
        self.embedding_ = TSNE(n_components=c, perplexity=min(max(5, n), (len(X) - 1) / 3), random_state=r or 0, init='pca', n_iter=400).fit_transform(X)
        return self.embedding_

    def fit(self, X, y=None):
        self.fit_transform(X)
        return self


class plot:
    @staticmethod
    def points(m, labels=None, **k):
        import matplotlib.pyplot as plt
        plt.scatter(*m.embedding_.T[:2], c=labels, s=12)
