# needs: gn_web
"""uvicorn for CodeNext."""
import sys


def run(app, host='127.0.0.1', port=8000, **k):
    from gn_web import asgi
    if isinstance(app, str):
        app = getattr(sys.modules['__main__'], app.split(':')[-1])
    asgi(app, port)
