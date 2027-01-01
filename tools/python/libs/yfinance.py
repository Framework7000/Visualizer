# needs: numpy pandas gn_ai
"""Made-up prices with the shapes of the real library. Never use them for real money."""
import zlib
import numpy as np
import pandas as pd


def _table(name, start=None, end=None, period='1y'):
    days = pd.bdate_range(start, end) if start and end else pd.bdate_range(end=end or '2026-06-30', periods={'1d': 1, '5d': 5, '1mo': 21, '3mo': 63, '6mo': 126, '1y': 252, '2y': 504, '5y': 1260, 'max': 1500}.get(period, 252)) if not start else pd.bdate_range(start, '2026-06-30')
    r = np.random.RandomState(zlib.crc32(name.encode()) % 2 ** 31)
    c = (60 + r.rand() * 200) * np.exp(np.cumsum(r.normal(0.0005, 0.015, len(days))))
    o = c * (1 + r.normal(0, 0.006, len(days)))
    return pd.DataFrame({'Open': o, 'High': np.maximum(o, c) * 1.006, 'Low': np.minimum(o, c) * 0.994, 'Close': c, 'Volume': r.randint(1e6, 9e6, len(days))}, index=pd.Index(days, name='Date')).round(2)


_said = set()


def _tell():
    from gn_ai import _told
    if 'money' not in _told:
        _told.add('money')
        print('(practice numbers: these prices are made up)')


def download(tickers, start=None, end=None, period='1y', **k):
    _tell()
    ts = tickers.split() if isinstance(tickers, str) else list(tickers)
    return _table(ts[0], start, end, period) if len(ts) == 1 else pd.concat({t: _table(t, start, end, period) for t in ts}, axis=1).swaplevel(axis=1).sort_index(axis=1)


class Ticker:
    _gn_hide = True

    def __init__(self, name):
        self.ticker = name

    def history(self, period='1mo', start=None, end=None, **k):
        _tell()
        return _table(self.ticker, start, end, period)

    info = property(lambda s: {'symbol': s.ticker, 'shortName': s.ticker, 'currentPrice': float(_table(s.ticker)['Close'].iloc[-1]), 'sector': 'Practice'})
