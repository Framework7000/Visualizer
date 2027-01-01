# needs: requests
"""wikipedia for CodeNext: asks the real Wikipedia when the page may use the internet."""
import requests


class exceptions:
    class PageError(Exception):
        pass

    class DisambiguationError(Exception):
        pass


def _ask(**k):
    return requests.get('https://en.wikipedia.org/w/api.php', params={'format': 'json', 'origin': '*', 'action': 'query', **k}).json()


def summary(title, sentences=0, **k):
    p = next(iter(_ask(prop='extracts', explaintext=1, exintro=1, redirects=1, titles=title, **({'exsentences': sentences} if sentences else {}))['query']['pages'].values()))
    if 'extract' not in p:
        raise exceptions.PageError('Page id "%s" does not match any pages.' % title)
    return p['extract']


def search(q, results=10, **k):
    return [r['title'] for r in _ask(list='search', srsearch=q, srlimit=results)['query']['search']]


set_lang = lambda *a: None
