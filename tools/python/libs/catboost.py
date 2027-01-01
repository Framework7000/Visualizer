# needs: numpy sklearn
"""catboost, practice size: scikit-learn's boosted trees with catboost's names."""
import numpy as np
from sklearn.ensemble import HistGradientBoostingClassifier, HistGradientBoostingRegressor
from sklearn.preprocessing import OrdinalEncoder


class _Base:
    def __init__(self, iterations=100, learning_rate=None, depth=6, verbose=True, random_seed=0, cat_features=None, **k):
        self.a, self.verbose = dict(max_iter=k.get('n_estimators', iterations) or 100, learning_rate=learning_rate or 0.1, max_depth=depth, random_state=k.get('random_state', random_seed), early_stopping=False), verbose
        self.m = self.Real(**self.a)

    def get_params(self, deep=True):
        return {'iterations': self.a['max_iter'], 'learning_rate': self.a['learning_rate'], 'depth': self.a['max_depth']}

    def set_params(self, **k):
        self.__init__(**{**self.get_params(), **k})
        return self

    classes_ = property(lambda s: s.m.classes_)

    def _num(self, X, learn=False):
        if hasattr(X, 'columns'):
            X, words = X.copy(), [c for c in X.columns if X[c].dtype.kind not in 'bif']
            if words:
                if learn:
                    self.enc = OrdinalEncoder(handle_unknown='use_encoded_value', unknown_value=-1).fit(X[words].astype(str))
                X[words] = self.enc.transform(X[words].astype(str))
            return X.to_numpy(float)
        return X

    def fit(self, X, y=None, eval_set=None, verbose=None, cat_features=None, **k):
        if isinstance(X, Pool):
            X, y = X.data, X.label
        self.names = list(getattr(X, 'columns', range(np.shape(X)[1])))
        self.m.fit(self._num(X, True), np.ravel(y))
        self._xy = (self._num(X), np.ravel(y))
        return self

    def predict(self, X, **k):
        return self.m.predict(self._num(X.data if isinstance(X, Pool) else X))

    def score(self, X, y, **k):
        return self.m.score(self._num(X), y)

    def get_feature_importance(self, *a, **k):
        base, x = self.score(*self._xy), self._xy[0]
        out = []
        for i in range(x.shape[1]):
            z = np.array(x)
            np.random.RandomState(0).shuffle(z[:, i])
            out.append(max(0, base - self.score(z, self._xy[1])))
        return np.round(100 * np.array(out) / (sum(out) or 1), 2)

    feature_importances_ = property(get_feature_importance)


class CatBoostClassifier(_Base):
    Real, _estimator_type = HistGradientBoostingClassifier, 'classifier'

    def predict_proba(self, X, **k):
        return self.m.predict_proba(self._num(X))


class CatBoostRegressor(_Base):
    Real, _estimator_type = HistGradientBoostingRegressor, 'regressor'


class Pool:
    def __init__(self, data, label=None, cat_features=None, **k):
        self.data, self.label = data, label


CatBoost = CatBoostRegressor
