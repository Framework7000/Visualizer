"""requests for CodeNext: asks the internet from inside the page. Only sites that allow it will answer."""
import json as _json
from urllib.parse import urlencode, urljoin

__version__ = '2.32.3'


class RequestException(IOError):
    pass


class ConnectionError(RequestException):
    pass


class HTTPError(RequestException):
    def __init__(self, text='', response=None):
        super().__init__(text)
        self.response = response


class Timeout(RequestException):
    pass


class JSONDecodeError(RequestException, ValueError):
    pass


class TooManyRedirects(RequestException):
    pass


class exceptions:
    RequestException, ConnectionError, HTTPError, Timeout, JSONDecodeError, TooManyRedirects, ReadTimeout, ConnectTimeout, InvalidURL, MissingSchema = RequestException, ConnectionError, HTTPError, Timeout, JSONDecodeError, TooManyRedirects, Timeout, Timeout, RequestException, RequestException


class _Headers(dict):
    def __getitem__(self, k):
        return super().__getitem__(k.lower())

    def get(self, k, d=None):
        return super().get(k.lower(), d)


class Response:
    def __init__(self, url, status, body, headers, reason=''):
        self.url, self.status_code, self.content, self.headers, self.reason = url, status, body, _Headers(headers), reason
        self.ok, self.encoding, self.history, self.cookies = status < 400, 'utf-8', [], {}

    @property
    def text(self):
        return self.content.decode(self.encoding or 'utf-8', 'replace')

    def json(self, **k):
        try:
            return _json.loads(self.text)
        except ValueError as e:
            raise JSONDecodeError(str(e))

    def raise_for_status(self):
        if not self.ok:
            raise HTTPError('%d %s for url: %s' % (self.status_code, self.reason or 'Error', self.url), self)

    def iter_lines(self):
        return iter(self.content.splitlines())

    def iter_content(self, n=1024):
        return (self.content[i:i + n] for i in range(0, len(self.content), n))

    def __bool__(self):
        return self.ok

    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False

    def __repr__(self):
        return '<Response [%d]>' % self.status_code


def request(method, url, params=None, data=None, json=None, headers=None, timeout=None, auth=None, **k):
    if not url.startswith(('http://', 'https://')):
        raise RequestException("Invalid URL '%s': No scheme supplied. Perhaps you meant https://%s?" % (url, url))
    if params:
        url += ('&' if '?' in url else '?') + urlencode(params, doseq=True)
    from js import XMLHttpRequest
    x = XMLHttpRequest.new()
    try:
        x.open(method.upper(), url.replace('http://', 'https://'), False)
        x.responseType = 'arraybuffer'
        for a, b in (headers or {}).items():
            if a.lower() not in ('user-agent', 'host', 'cookie', 'accept-encoding', 'referer', 'origin', 'connection'):
                x.setRequestHeader(a, str(b))
        body = data
        if json is not None:
            x.setRequestHeader('Content-Type', 'application/json')
            body = _json.dumps(json)
        elif isinstance(data, dict):
            x.setRequestHeader('Content-Type', 'application/x-www-form-urlencoded')
            body = urlencode(data)
        x.send(body) if body is not None else x.send()
    except Exception:
        raise ConnectionError('This web page is not allowed to open %s. On your own computer this line works.' % url.split('?')[0]) from None
    if not x.status:
        raise ConnectionError('%s did not answer a web page. On your own computer this line works.' % url.split('?')[0])
    head = dict(h.split(': ', 1) for h in (x.getAllResponseHeaders() or '').strip().split('\r\n') if ': ' in h)
    return Response(url, x.status, x.response.to_py().tobytes() if x.response else b'', {a.lower(): b for a, b in head.items()}, x.statusText)


def _way(name):
    def f(url, *a, **k):
        if a:
            k['params' if name == 'get' else 'data'] = a[0]
        return request(name, url, **k)
    f.__name__ = name
    return f


get, post, put, delete, patch, head, options = map(_way, ('get', 'post', 'put', 'delete', 'patch', 'head', 'options'))


class Session:
    def __init__(self):
        self.headers, self.params, self.auth, self.cookies = {}, {}, None, {}

    def request(self, method, url, headers=None, params=None, **k):
        return request(method, url, headers={**self.headers, **(headers or {})}, params={**self.params, **(params or {})}, **k)

    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False

    def close(self):
        pass

    def mount(self, *a):
        pass


for _n in ('get', 'post', 'put', 'delete', 'patch', 'head', 'options'):
    setattr(Session, _n, (lambda n: lambda self, url, **k: self.request(n, url, **k))(_n))
session = Session


class codes:
    ok, created, not_found, bad_request, unauthorized, forbidden, server_error = 200, 201, 404, 400, 401, 403, 500
