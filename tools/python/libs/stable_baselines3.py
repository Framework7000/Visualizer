# needs: numpy gymnasium
"""stable_baselines3, practice size: many small brains try the world and the best ones have children."""
import sys
import types
import numpy as np


class BaseAlgorithm:
    _gn_hide = True

    def __init__(self, policy='MlpPolicy', env=None, verbose=0, **k):
        import gymnasium
        self.env, self.verbose = gymnasium.make(env) if isinstance(env, str) else env, verbose
        o, self.n = self.env.observation_space, getattr(self.env.action_space, 'n', None)
        self.d = int(np.prod(o.shape)) if getattr(o, 'shape', ()) else o.n
        self.one = not getattr(o, 'shape', ())
        self.w = np.zeros((self.d + 1, self.n or int(np.prod(self.env.action_space.shape))))

    def _in(self, o):
        return np.append(np.eye(self.d)[int(o)] if self.one else np.ravel(o), 1)

    def predict(self, o, deterministic=True, **k):
        s = self._in(o) @ self.w
        return (int(s.argmax()) if self.n else np.tanh(s)), None

    def _play(self, w, most=300):
        self.w, total, n = w, 0, 0
        o, _ = self.env.reset()
        for _ in range(most):
            o, r, a, b, _ = self.env.step(self.predict(o)[0])
            total, n = total + r, n + 1
            if a or b:
                break
        return total, n

    def learn(self, total_timesteps=10000, **k):
        r, m, s, done, turn, left = np.random.RandomState(1), self.w * 0, 1.0, 0, 0, min(total_timesteps, 30000)
        best = (-1e9, m)
        while done < left:
            ws = [m + s * r.randn(*m.shape) for _ in range(16)]
            got = []
            for w in ws:
                v, n = self._play(w)
                got.append(v)
                done += n
            top = np.argsort(got)[-4:]
            m, s, turn = np.mean([ws[i] for i in top], 0), max(0.15, s * 0.9), turn + 1
            best = max(best, (got[top[-1]], ws[top[-1]]), key=lambda x: x[0])
            if self.verbose:
                print('turn %d: best reward %g' % (turn, got[top[-1]]))
        self.w = m if self._play(m)[0] >= best[0] * 0.9 else best[1]
        return self

    save = lambda self, *a: None
    get_env = lambda self: self.env


PPO = A2C = DQN = SAC = TD3 = BaseAlgorithm


def evaluate_policy(model, env, n_eval_episodes=10, **k):
    r = [model._play(model.w, 500)[0] for _ in range(n_eval_episodes)]
    return float(np.mean(r)), float(np.std(r))


for _n, _v in {'common': {}, 'common.evaluation': {'evaluate_policy': evaluate_policy}, 'common.env_util': {'make_vec_env': lambda e, *a, **k: __import__('gymnasium').make(e) if isinstance(e, str) else e}}.items():
    _m = types.ModuleType('stable_baselines3.' + _n)
    _m.__path__ = []
    _m.__dict__.update(_v)
    sys.modules['stable_baselines3.' + _n] = _m
