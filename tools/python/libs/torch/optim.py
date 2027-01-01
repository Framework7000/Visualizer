"""The ways a network gets better."""
import math
import sys
import types
import numpy as np
import gn_fast


class Optimizer:
    def __init__(self, params, **k):
        params = list(params)
        if not params:
            raise ValueError('optimizer got an empty parameter list')
        self.param_groups = [{**k, **g, 'params': list(g['params'])} for g in params] if isinstance(params[0], dict) else [{**k, 'params': params}]
        self.state, self.defaults, self.n = {}, k, 0

    def zero_grad(self, set_to_none=True):
        for g in self.param_groups:
            for p in g['params']:
                p.grad = None

    def step(self, closure=None):
        loss = closure() if closure else None
        self.n += 1
        for g in self.param_groups:
            for p in g['params']:
                if p.grad is not None:
                    d = p.grad._d
                    if g.get('weight_decay') and not isinstance(self, AdamW):
                        d = d + g['weight_decay'] * p._d
                    if isinstance(self, Adam):
                        q = self.state.setdefault(id(p), {})
                        t = q.get('t', 0) + 1
                        if gn_fast.can(p._d, d) and type(self) in (Adam, AdamW) and ('m' not in q or q['m'].__class__ is np.ndarray and q['m'].dtype == np.float32):
                            if type(self) is AdamW and g['weight_decay'] and p._d.flags.writeable:
                                p._d *= 1 - g['lr'] * g['weight_decay']
                            if gn_fast.adam(p._d, d, q, *g['betas'], g['lr'], g['eps'], t):
                                q['t'] = t
                                continue
                            if type(self) is AdamW and g['weight_decay'] and p._d.flags.writeable:
                                p._d /= 1 - g['lr'] * g['weight_decay']
                    p._d = (p._d - self.move(g, self.state.setdefault(id(p), {}), d, p)).astype(p._d.dtype)
        return loss

    def add_param_group(self, g):
        self.param_groups.append({**self.defaults, **g, 'params': list(g['params'])})

    def state_dict(self):
        return {'n': self.n, 'param_groups': [{k: v for k, v in g.items() if k != 'params'} for g in self.param_groups]}

    def load_state_dict(self, d):
        self.n = d.get('n', 0)

    def __repr__(self):
        return '%s (\n%s\n)' % (type(self).__name__, '\n'.join('Parameter Group %d\n%s' % (i, '\n'.join('    %s: %s' % (k, v) for k, v in g.items() if k != 'params')) for i, g in enumerate(self.param_groups)))


class SGD(Optimizer):
    def __init__(self, params, lr=1e-3, momentum=0, dampening=0, weight_decay=0, nesterov=False, **k):
        super().__init__(params, lr=lr, momentum=momentum, weight_decay=weight_decay, nesterov=nesterov)

    def move(self, g, s, d, p):
        if g['momentum']:
            s['v'] = s['v'] * g['momentum'] + d if 'v' in s else d
            d = d + g['momentum'] * s['v'] if g['nesterov'] else s['v']
        return g['lr'] * d


class Adam(Optimizer):
    def __init__(self, params, lr=1e-3, betas=(0.9, 0.999), eps=1e-8, weight_decay=0, amsgrad=False, **k):
        super().__init__(params, lr=lr, betas=betas, eps=eps, weight_decay=weight_decay)

    def move(self, g, s, d, p):
        a, b = g['betas']
        t = s['t'] = s.get('t', 0) + 1
        s['m'] = a * s.get('m', 0) + (1 - a) * d
        s['v'] = b * s.get('v', 0) + (1 - b) * d * d
        return g['lr'] * (s['m'] / (1 - a ** t)) / (np.sqrt(s['v'] / (1 - b ** t)) + g['eps'])


class AdamW(Adam):
    def __init__(self, params, lr=1e-3, betas=(0.9, 0.999), eps=1e-8, weight_decay=0.01, **k):
        super().__init__(params, lr, betas, eps, weight_decay)

    def move(self, g, s, d, p):
        return super().move(g, s, d, p) + g['lr'] * g['weight_decay'] * p._d


NAdam = RAdam = Adamax = Adam


class RMSprop(Optimizer):
    def __init__(self, params, lr=0.01, alpha=0.99, eps=1e-8, weight_decay=0, momentum=0, **k):
        super().__init__(params, lr=lr, alpha=alpha, eps=eps, weight_decay=weight_decay)

    def move(self, g, s, d, p):
        s['v'] = g['alpha'] * s.get('v', 0) + (1 - g['alpha']) * d * d
        return g['lr'] * d / (np.sqrt(s['v']) + g['eps'])


class Adagrad(Optimizer):
    def __init__(self, params, lr=0.01, eps=1e-10, weight_decay=0, **k):
        super().__init__(params, lr=lr, eps=eps, weight_decay=weight_decay)

    def move(self, g, s, d, p):
        s['v'] = s.get('v', 0) + d * d
        return g['lr'] * d / (np.sqrt(s['v']) + g['eps'])


class Adadelta(RMSprop):
    def __init__(self, params, lr=1.0, rho=0.9, eps=1e-6, **k):
        super().__init__(params, lr * 0.01, rho, eps)


class LBFGS(SGD):
    def __init__(self, params, lr=1, **k):
        super().__init__(params, lr * 0.1)


lr_scheduler = types.ModuleType('torch.optim.lr_scheduler')
sys.modules['torch.optim.lr_scheduler'] = lr_scheduler


class _Plan:
    def __init__(self, opt, *a, last_epoch=-1, verbose=False, **k):
        self.opt, self.a, self.k, self.t, self.first = opt, a, k, 0, [g['lr'] for g in opt.param_groups]

    def step(self, *a):
        self.t += 1
        for g, lr in zip(self.opt.param_groups, self.first):
            g['lr'] = lr * self.rate(self.t, *self.a, **self.k)

    def get_last_lr(self):
        return [g['lr'] for g in self.opt.param_groups]

    def state_dict(self):
        return {'t': self.t}


def _plan(name, f):
    setattr(lr_scheduler, name, type(name, (_Plan,), {'rate': staticmethod(f)}))


_plan('StepLR', lambda t, step_size, gamma=0.1: gamma ** (t // step_size))
_plan('ExponentialLR', lambda t, gamma: gamma ** t)
_plan('MultiStepLR', lambda t, milestones, gamma=0.1: gamma ** sum(t >= m for m in milestones))
_plan('LambdaLR', lambda t, lr_lambda: lr_lambda(t))
_plan('CosineAnnealingLR', lambda t, T_max, eta_min=0: (1 + math.cos(math.pi * t / T_max)) / 2)
_plan('LinearLR', lambda t, start_factor=1 / 3, end_factor=1.0, total_iters=5: start_factor + (end_factor - start_factor) * min(1, t / total_iters))
_plan('ConstantLR', lambda t, factor=1 / 3, total_iters=5: factor if t < total_iters else 1)
_plan('OneCycleLR', lambda t, max_lr=None, **k: 1)
_plan('CosineAnnealingWarmRestarts', lambda t, T_0, **k: (1 + math.cos(math.pi * (t % T_0) / T_0)) / 2)


class ReduceLROnPlateau(_Plan):
    def __init__(self, opt, mode='min', factor=0.1, patience=10, **k):
        super().__init__(opt)
        self.mode, self.f, self.p, self.best, self.bad = mode, factor, patience, None, 0

    def step(self, v):
        v = float(v)
        if self.best is None or (v < self.best if self.mode == 'min' else v > self.best):
            self.best, self.bad = v, 0
        else:
            self.bad += 1
            if self.bad > self.p:
                self.bad = 0
                for g in self.opt.param_groups:
                    g['lr'] *= self.f


lr_scheduler.ReduceLROnPlateau = ReduceLROnPlateau
