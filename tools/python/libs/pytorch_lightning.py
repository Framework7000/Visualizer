# needs: torch
"""Lightning, practice size: you write the steps, the Trainer runs them on our small torch."""
import gn_fast
import torch
from torch import nn


class LightningModule(nn.Module):
    def __init__(self, *a, **k):
        super().__init__()
        self.__dict__['logged'] = {}

    def log(self, name, value, **k):
        self.logged.setdefault(name, []).append(float(value))

    def log_dict(self, d, **k):
        for a, b in d.items():
            self.log(a, b)

    def save_hyperparameters(self, *a, **k):
        pass

    device = 'cpu'


class LightningDataModule:
    def prepare_data(self):
        pass

    def setup(self, stage=None):
        pass


class Trainer:
    _gn_hide = True

    def __init__(self, max_epochs=3, fast_dev_run=False, limit_train_batches=None, **k):
        self.n, self.few, self.callback_metrics = 1 if fast_dev_run else max_epochs or 3, 1 if fast_dev_run else limit_train_batches, {}

    def _say(self, m):
        out = {k: round(sum(v) / len(v), 4) for k, v in m.logged.items()}
        self.callback_metrics.update(out)
        m.logged.clear()
        return out

    def _data(self, d, what):
        if hasattr(d, what):
            d.prepare_data()
            d.setup()
            return getattr(d, what)()
        return d

    def fit(self, m, train=None, val=None, train_dataloaders=None, val_dataloaders=None, datamodule=None):
        d = datamodule or train or train_dataloaders
        train, val = self._data(d, 'train_dataloader'), self._data(d, 'val_dataloader') if hasattr(d, 'val_dataloader') else val or val_dataloaders
        o = m.configure_optimizers()
        o = o['optimizer'] if isinstance(o, dict) else o[0] if isinstance(o, (list, tuple)) else o
        o = o[0] if isinstance(o, (list, tuple)) else o
        for e in range(self.n):
            m.train()
            self.current_epoch = e
            for i, b in enumerate(train):
                if self.few and i >= self.few:
                    break
                r = m.training_step(b, i)
                r = r['loss'] if isinstance(r, dict) else r
                o.zero_grad()
                r.backward()
                o.step()
            if val is not None and hasattr(m, 'validation_step'):
                m.eval()
                with torch.no_grad():
                    for i, b in enumerate(val):
                        m.validation_step(b, i)
            if hasattr(m, 'on_train_epoch_end'):
                m.on_train_epoch_end()
            now = self._say(m) or {'loss': round(r.item(), 4)}
            print('Epoch %d:' % e, now)
            gn_fast.tell(e + 1, self.n, now)

    def _check(self, m, d, step):
        m.eval()
        with torch.no_grad():
            for i, b in enumerate(d):
                getattr(m, step)(b, i)
        r = self._say(m)
        print(r)
        return [r]

    def test(self, m=None, dataloaders=None, datamodule=None, **k):
        return self._check(m, self._data(datamodule or dataloaders, 'test_dataloader'), 'test_step')

    def validate(self, m=None, dataloaders=None, datamodule=None, **k):
        return self._check(m, self._data(datamodule or dataloaders, 'val_dataloader'), 'validation_step')

    def predict(self, m, d):
        with torch.no_grad():
            return [m(b[0] if isinstance(b, (list, tuple)) else b) for b in d]


def seed_everything(n=0, **k):
    torch.manual_seed(n)
    return n
