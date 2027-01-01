# needs: gn_ai
"""anthropic, practice answers."""
from gn_ai import Obj, answer, count, last_user, pieces, tell

__version__ = '0.40.0'
HUMAN_PROMPT, AI_PROMPT = '\n\nHuman:', '\n\nAssistant:'


class APIError(Exception):
    pass


APIConnectionError = RateLimitError = AuthenticationError = BadRequestError = APIError


class _Stream:
    def __init__(self, text, message):
        self.text_stream, self.m = iter(pieces(text)), message

    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False

    def get_final_message(self):
        return self.m


class _Messages:
    _gn_hide = True

    def create(self, model='claude', messages=(), max_tokens=None, system='', stream=False, **k):
        if max_tokens is None:
            raise TypeError("Missing required arguments; Expected 'max_tokens', 'messages' and 'model' arguments to be given")
        tell('Claude')
        q, _ = last_user(messages)
        a = answer(q, system)
        if stream:
            return (Obj(type='content_block_delta', index=0, delta=Obj(type='text_delta', text=p)) for p in pieces(a))
        return Obj(id='msg_practice', type='message', role='assistant', model=model, content=[Obj(type='text', text=a)], stop_reason='end_turn', usage=Obj(input_tokens=count(q), output_tokens=count(a)))

    def stream(self, **k):
        m = self.create(**k)
        return _Stream(m.content[0].text, m)

    def count_tokens(self, messages=(), **k):
        return Obj(input_tokens=sum(count(m['content']) for m in messages))


class Anthropic:
    _gn_hide = True

    def __init__(self, api_key=None, **k):
        self.messages = _Messages()


Client = Anthropic


class AsyncAnthropic:
    _gn_hide = True

    def __init__(self, **k):
        class M:
            async def create(self, **k):
                return _Messages().create(**k)
        self.messages = M()
