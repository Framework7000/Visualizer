# needs: numpy
"""gymnasium, practice size: small worlds where a program learns by trying."""
import math
import numpy as np

__version__ = '0.29.1'


class Discrete:
    def __init__(self, n):
        self.n, self.shape = n, ()

    def sample(self):
        return int(np.random.randint(self.n))

    def contains(self, x):
        return 0 <= x < self.n

    def __repr__(self):
        return 'Discrete(%d)' % self.n


class Box:
    def __init__(self, low, high, shape=None, dtype=np.float32):
        self.low, self.high, self.shape = low, high, shape or np.shape(low)

    def sample(self):
        return np.random.uniform(-1, 1, self.shape).astype(np.float32)

    def __repr__(self):
        return 'Box(%s, %s, %s, float32)' % (self.low, self.high, self.shape)


class spaces:
    Discrete, Box = Discrete, Box


class Env:
    metadata, render_mode, spec = {}, None, None

    def reset(self, seed=None, options=None):
        if seed is not None:
            np.random.seed(seed)

    def render(self):
        return None

    def close(self):
        pass

    unwrapped = property(lambda s: s)


class CartPole(Env):
    most = 500

    def __init__(self):
        self.action_space, self.observation_space = Discrete(2), Box(np.full(4, -4.8), np.full(4, 4.8))

    def reset(self, seed=None, options=None):
        super().reset(seed)
        self.s, self.t = np.random.uniform(-0.05, 0.05, 4), 0
        return self.s.astype(np.float32), {}

    def step(self, a):
        x, v, th, w = self.s
        f, c, s = 10 if a == 1 else -10, math.cos(th), math.sin(th)
        q = (f + 0.05 * w * w * s) / 1.1
        al = (9.8 * s - c * q) / (0.5 * (4 / 3 - 0.1 * c * c / 1.1))
        ac = q - 0.05 * al * c / 1.1
        self.s = np.array([x + 0.02 * v, v + 0.02 * ac, th + 0.02 * w, w + 0.02 * al])
        self.t += 1
        return self.s.astype(np.float32), 1.0, bool(abs(self.s[0]) > 2.4 or abs(self.s[2]) > 0.2095), self.t >= self.most, {}


class FrozenLake(Env):
    def __init__(self, map_name='4x4', is_slippery=True, desc=None, **k):
        self.m = desc or (['SFFF', 'FHFH', 'FFFH', 'HFFG'] if map_name == '4x4' else ['SFFFFFFF', 'FFFFFFFF', 'FFFHFFFF', 'FFFFFHFF', 'FFFHFFFF', 'FHHFFFHF', 'FHFFHFHF', 'FFFHFFFG'])
        self.n, self.slip = len(self.m), is_slippery
        self.action_space, self.observation_space = Discrete(4), Discrete(self.n ** 2)

    def reset(self, seed=None, options=None):
        super().reset(seed)
        self.p, self.t = [0, 0], 0
        return 0, {'prob': 1}

    def step(self, a):
        a = int(a)
        if self.slip:
            a = (a + int(np.random.randint(-1, 2))) % 4
        dy, dx = ((0, -1), (1, 0), (0, 1), (-1, 0))[a]
        self.p = [min(self.n - 1, max(0, self.p[0] + dy)), min(self.n - 1, max(0, self.p[1] + dx))]
        c = self.m[self.p[0]][self.p[1]]
        self.t += 1
        return self.p[0] * self.n + self.p[1], float(c == 'G'), c in 'GH', self.t >= 100, {'prob': 1}

    def render(self):
        s = '\n'.join(''.join('[%s]' % c if [y, x] == self.p else ' %s ' % c for x, c in enumerate(r)) for y, r in enumerate(self.m))
        print(s)
        return s


class MountainCar(Env):
    def __init__(self):
        self.action_space, self.observation_space = Discrete(3), Box(np.array([-1.2, -0.07]), np.array([0.6, 0.07]))

    def reset(self, seed=None, options=None):
        super().reset(seed)
        self.s, self.t = np.array([np.random.uniform(-0.6, -0.4), 0.0]), 0
        return self.s.astype(np.float32), {}

    def step(self, a):
        x, v = self.s
        v = float(np.clip(v + (a - 1) * 0.001 - math.cos(3 * x) * 0.0025, -0.07, 0.07))
        x = float(np.clip(x + v, -1.2, 0.6))
        self.s = np.array([x, 0 if x == -1.2 and v < 0 else v])
        self.t += 1
        return self.s.astype(np.float32), -1.0, x >= 0.5, self.t >= 200, {}


_ALL = {'CartPole': CartPole, 'FrozenLake': FrozenLake, 'FrozenLake8x8': lambda **k: FrozenLake('8x8', **k), 'MountainCar': MountainCar}


def make(name, render_mode=None, **k):
    key = name.split('-')[0]
    if key not in _ALL:
        raise ValueError('The world %s is not here. Try CartPole-v1, FrozenLake-v1 or MountainCar-v0.' % name)
    k.pop('max_episode_steps', None)
    return _ALL[key](**k)


def register(id, entry_point=None, **k):
    _ALL[id.split('-')[0]] = entry_point
