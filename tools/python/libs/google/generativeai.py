"""Gemini, practice answers."""
from gn_ai import Obj, answer, count, pieces, tell, vector


def configure(api_key=None, **k):
    pass


def _text(c):
    return c if isinstance(c, str) else ' '.join(_text(x) for x in c) if isinstance(c, (list, tuple)) else _text(c.get('parts', c.get('text', ''))) if isinstance(c, dict) else '[picture]'


def reply(contents, system='', stream=False):
    tell('Gemini')
    a = answer(_text(contents), system)
    made = lambda t: Obj(text=t, parts=[Obj(text=t)], candidates=[Obj(content=Obj(role='model', parts=[Obj(text=t)]), finish_reason='STOP')], usage_metadata=Obj(prompt_token_count=count(_text(contents)), candidates_token_count=count(t), total_token_count=count(_text(contents)) + count(t)))
    return (made(p) for p in pieces(a)) if stream else made(a)


class ChatSession:
    def __init__(self, system='', history=None):
        self.system, self.history = system, list(history or [])

    def send_message(self, message, stream=False, **k):
        r = reply(message, self.system, stream)
        self.history += [Obj(role='user', parts=[Obj(text=_text(message))]), Obj(role='model', parts=[Obj(text=r.text if not stream else '')])]
        return r

    def send_message_stream(self, message, **k):
        return self.send_message(message, True)

    def get_history(self):
        return self.history


class GenerativeModel:
    _gn_hide = True

    def __init__(self, model_name='gemini-1.5-flash', system_instruction='', generation_config=None, **k):
        self.model_name, self.system = model_name, system_instruction or ''

    def generate_content(self, contents, stream=False, **k):
        return reply(contents, self.system, stream)

    def start_chat(self, history=None, **k):
        return ChatSession(self.system, history)

    def count_tokens(self, c):
        return Obj(total_tokens=count(_text(c)))


def embed_content(model='', content='', **k):
    return Obj(embedding=vector(content, 768) if isinstance(content, str) else [vector(c, 768) for c in content])


def list_models():
    return [Obj(name='models/gemini-1.5-flash', supported_generation_methods=['generateContent'])]


GenerationConfig = Obj


class types:
    GenerationConfig = HarmCategory = HarmBlockThreshold = Obj
