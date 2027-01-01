"""Reads a .env file when there is one."""
import os


def dotenv_values(path='.env', **k):
    try:
        rows = open(path or '.env').read().splitlines()
    except OSError:
        return {}
    return {a.strip(): b.strip().strip('"\'') for a, _, b in (r.partition('=') for r in rows if '=' in r and not r.startswith('#'))}


def load_dotenv(path='.env', **k):
    d = dotenv_values(path)
    for a, b in d.items():
        os.environ.setdefault(a, b)
    return bool(d)


find_dotenv = lambda *a, **k: '.env'
