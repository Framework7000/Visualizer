"""The newer Gemini library, practice answers."""
import sys
import types as _t
from gn_ai import Obj, vector
from .generativeai import ChatSession, reply

types = _t.ModuleType('google.genai.types')
for _n in ('GenerateContentConfig', 'Content', 'Tool', 'ThinkingConfig', 'GoogleSearch'):
    setattr(types, _n, Obj)
types.Part = type('Part', (), {'from_text': staticmethod(lambda text: {'text': text}), 'from_bytes': staticmethod(lambda **k: {'text': '[picture]'})})
sys.modules['google.genai.types'] = types
_sys = lambda c: (c.get('system_instruction') if isinstance(c, dict) else '') or ''


class _Models:
    _gn_hide = True

    def generate_content(self, model='', contents='', config=None, **k):
        return reply(contents, _sys(config))

    def generate_content_stream(self, model='', contents='', config=None, **k):
        return reply(contents, _sys(config), True)

    def embed_content(self, model='', contents='', **k):
        rows = [contents] if isinstance(contents, str) else contents
        return Obj(embeddings=[Obj(values=vector(r, 768)) for r in rows])


class Client:
    _gn_hide = True

    def __init__(self, api_key=None, **k):
        self.models = _Models()
        self.chats = Obj(create=lambda model='', config=None, history=None, **k: ChatSession(_sys(config), history))
