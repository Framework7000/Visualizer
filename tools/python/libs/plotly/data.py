import pandas as pd


def _table(name):
    return lambda **k: pd.read_csv('/home/pyodide/seaborn-data/%s.csv' % name)


tips, flights = _table('tips'), _table('flights')


def iris(**k):
    d = pd.read_csv('/home/pyodide/seaborn-data/iris.csv')
    d['species_id'] = d.species.factorize()[0] + 1
    return d


def gapminder(**k):
    rows = [('India', 'Asia', 64.7, 1110396331, 2452), ('China', 'Asia', 73.0, 1318683096, 4959), ('United States', 'Americas', 78.2, 301139947, 42952), ('Brazil', 'Americas', 72.4, 190010647, 9066), ('Mexico', 'Americas', 76.2, 108700891, 11978), ('Nigeria', 'Africa', 46.9, 135031164, 2014), ('Egypt', 'Africa', 71.3, 80264543, 5581), ('Germany', 'Europe', 79.4, 82400996, 32170), ('France', 'Europe', 80.7, 61083916, 30470), ('Japan', 'Asia', 82.6, 127467972, 31656), ('Australia', 'Oceania', 81.2, 20434176, 34435)]
    out = [(c, k_, 1952 + 5 * i, round(l - (11 - i) * 1.6, 1), int(p * (0.48 + i * 0.0473)), round(g * (0.3 + i * 0.0636), 1)) for c, k_, l, p, g in rows for i in range(12)]
    return pd.DataFrame(out, columns=['country', 'continent', 'year', 'lifeExp', 'pop', 'gdpPercap'])


def stocks(**k):
    import numpy as np
    r = np.random.RandomState(1)
    return pd.DataFrame({'date': pd.date_range('2018-01-01', periods=60, freq='W').strftime('%Y-%m-%d'), **{n: (1 + r.normal(0.004, 0.03, 60)).cumprod().round(3) for n in ('GOOG', 'AAPL', 'AMZN', 'NFLX', 'MSFT')}})
