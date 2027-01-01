"""Shows what a Flask or FastAPI program answers, like a browser that is open beside the code."""
import html as _html
import json as _json
from urllib.parse import urlencode, urljoin
from gn_engine import Ui


class Site:
    ask = None  # (method, path, form) -> status, type, text, where it sends us next
    url, page, name = '/', '', 'App'


def _draw():
    return {'kind': 'html', 'title': Site.name, 'url': 'http://127.0.0.1:%s%s' % (Site.port, Site.url), 'html': Site.page}


def _go(method, path, form=None):
    for _ in range(6):
        if method == 'GET' and form:
            path, form = path.split('?')[0] + '?' + urlencode(form), None
        status, kind, text, nxt = Site.ask(method, path, form)
        print('127.0.0.1 - "%s %s HTTP/1.1" %d -' % (method, path, status))
        Site.url = path
        if not nxt:
            break
        method, path, form = 'GET', urljoin(path, nxt), None
    if 'json' in kind:
        try:
            text = _json.dumps(_json.loads(text), indent=2)
        except ValueError:
            pass
        text = '<pre style="font:15px/1.5 monospace">%s</pre>' % _html.escape(text)
    elif 'html' not in kind:
        text = '<pre style="font:15px/1.5 monospace;white-space:pre-wrap">%s</pre>' % _html.escape(text)
    Site.page = text
    Ui.dirty = True


def _on(p):
    v = p.get('value') or {}
    path = v.get('path') or Site.url
    if path.startswith(('http://', 'https://')) and '127.0.0.1' not in path and 'localhost' not in path:
        return
    path = '/' + path.split('/', 3)[3] if path.startswith('http') else urljoin(Site.url, path)
    _go(v.get('method', 'GET'), path, v.get('form'))


def serve(ask, name, port, first='/'):
    Site.ask, Site.name, Site.port, Site.url = ask, name, port, first
    Ui.show(_draw, _on)
    _go('GET', first)


def flask_ready():
    import flask

    def run(self, host=None, port=None, debug=None, **k):
        who = self.test_client()
        rules = [r.rule for r in self.url_map.iter_rules() if 'GET' in r.methods and not r.arguments and r.endpoint != 'static']

        def ask(method, path, form):
            r = who.open(path, method=method, data=form)
            return r.status_code, r.content_type or '', r.get_data(as_text=True), r.headers.get('Location') if 300 <= r.status_code < 400 else None
        print(' * Serving Flask app %r' % self.name)
        print(' * Running on http://127.0.0.1:%s' % (port or 5000))
        serve(ask, 'Flask', port or 5000, '/' if '/' in rules or not rules else rules[0])
    flask.Flask.run = run


def bottle_ready():
    import io
    import bottle

    def run(app=None, server='wsgiref', host='127.0.0.1', port=8080, **k):
        app = app or bottle.default_app()

        def ask(method, path, form):
            path, _, query = path.partition('?')
            body, got = urlencode(form).encode() if form else b'', {}
            out = b''.join(app({'REQUEST_METHOD': method, 'PATH_INFO': path, 'QUERY_STRING': query, 'CONTENT_LENGTH': str(len(body)), 'CONTENT_TYPE': 'application/x-www-form-urlencoded', 'SERVER_NAME': host, 'SERVER_PORT': str(port), 'SERVER_PROTOCOL': 'HTTP/1.1', 'HTTP_HOST': '127.0.0.1', 'wsgi.input': io.BytesIO(body), 'wsgi.errors': io.StringIO(), 'wsgi.url_scheme': 'http'}, lambda status, heads, *a: got.update(status=int(status.split()[0]), h=dict(heads))))
            return got['status'], got['h'].get('Content-Type', ''), out.decode('utf-8', 'replace'), got['h'].get('Location') if 300 <= got['status'] < 400 else None
        print('Listening on http://127.0.0.1:%s/' % port)
        rules = [r.rule for r in app.routes if r.method == 'GET' and '<' not in r.rule]
        serve(ask, 'Bottle', port, '/' if '/' in rules or not rules else rules[0])
    bottle.run = run


def _drive(job):
    """Runs async code that never really waits."""
    try:
        while True:
            job.send(None)
    except StopIteration as e:
        return e.value


def asgi(app, port=8000):
    try:
        import starlette.concurrency as sc

        async def now(f, *a, **k):
            return f(*a, **k)
        sc.run_in_threadpool = now
        for m in ('fastapi.routing', 'fastapi.dependencies.utils', 'starlette.routing', 'fastapi.concurrency', 'starlette.background', 'starlette._utils'):
            import sys
            if m in sys.modules and hasattr(sys.modules[m], 'run_in_threadpool'):
                sys.modules[m].run_in_threadpool = now
    except ImportError:
        pass

    def ask(method, path, form):
        path, _, query = path.partition('?')
        body = urlencode(form).encode() if form else b''
        heads = [(b'host', b'127.0.0.1'), (b'content-type', b'application/x-www-form-urlencoded'), (b'content-length', str(len(body)).encode())]
        out = {'body': b'', 'status': 500, 'headers': []}

        async def receive():
            return {'type': 'http.request', 'body': body, 'more_body': False}

        async def send(m):
            if m['type'] == 'http.response.start':
                out.update(status=m['status'], headers=m['headers'])
            else:
                out['body'] += m.get('body', b'')
        _drive(app({'type': 'http', 'asgi': {'version': '3.0'}, 'http_version': '1.1', 'method': method, 'path': path, 'raw_path': path.encode(), 'query_string': query.encode(), 'headers': heads, 'scheme': 'http', 'server': ('127.0.0.1', port), 'client': ('127.0.0.1', 1), 'root_path': '', 'state': {}}, receive, send))
        h = {k.decode().lower(): v.decode() for k, v in out['headers']}
        return out['status'], h.get('content-type', ''), out['body'].decode('utf-8', 'replace'), h.get('location') if 300 <= out['status'] < 400 else None
    print('INFO:     Uvicorn running on http://127.0.0.1:%d' % port)
    paths = [r.path for r in getattr(app, 'routes', []) if 'GET' in (getattr(r, 'methods', None) or ()) and '{' not in r.path and not r.path.startswith(('/docs', '/openapi', '/redoc'))]
    serve(ask, 'FastAPI', port, '/' if '/' in paths or not paths else paths[0])
