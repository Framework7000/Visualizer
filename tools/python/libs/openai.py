# needs: gn_ai
"""openai, practice answers."""
from gn_ai import Obj, answer, count, last_user, pieces, tell, vector

__version__ = '1.58.0'
api_key = None


class OpenAIError(Exception):
    pass


APIError = RateLimitError = AuthenticationError = APIConnectionError = BadRequestError = OpenAIError


def _chat(model='gpt-4o-mini', messages=(), stream=False, n=1, tools=None, **k):
    tell('OpenAI')
    if not messages:
        raise BadRequestError('messages must not be empty')
    q, s = last_user(messages)
    a = answer(q, s or ('json' if k.get('response_format') else ''))
    if stream:
        return (Obj(id='chatcmpl-practice', model=model, object='chat.completion.chunk', choices=[Obj(index=0, delta=Obj(content=p, role=None), finish_reason=None)]) for p in pieces(a))
    i, o = sum(count(m['content'] if isinstance(m, dict) else m.content) for m in messages), count(a)
    return Obj(id='chatcmpl-practice', object='chat.completion', created=0, model=model, choices=[Obj(index=j, message=Obj(role='assistant', content=a, tool_calls=None, refusal=None), finish_reason='stop') for j in range(n)], usage=Obj(prompt_tokens=i, completion_tokens=o, total_tokens=i + o))


def _answer(model='gpt-4o-mini', input='', instructions='', stream=False, **k):
    tell('OpenAI')
    q, s = last_user(input) if isinstance(input, (list, tuple)) else (input, instructions)
    a = answer(q, s)
    return Obj(id='resp_practice', model=model, output_text=a, output=[Obj(type='message', role='assistant', content=[Obj(type='output_text', text=a)])])


def _embed(model='text-embedding-3-small', input='', **k):
    tell('OpenAI')
    rows = [input] if isinstance(input, str) else list(input)
    return Obj(object='list', model=model, data=[Obj(index=i, embedding=vector(r, k.get('dimensions') or 1536)) for i, r in enumerate(rows)], usage=Obj(prompt_tokens=sum(map(count, rows)), total_tokens=sum(map(count, rows))))


class _Place:
    _gn_hide = True

    def __init__(self, **k):
        self.__dict__.update(k)


class OpenAI:
    _gn_hide = True

    def __init__(self, api_key=None, base_url=None, **k):
        self.chat = _Place(completions=_Place(create=_chat, parse=_chat))
        self.completions = _Place(create=lambda model='', prompt='', **k: Obj(choices=[Obj(text=answer(prompt), index=0)]))
        self.responses, self.embeddings = _Place(create=_answer), _Place(create=_embed)
        self.images = _Place(generate=lambda **k: (tell('OpenAI'), Obj(data=[Obj(url='https://example.com/practice-picture.png', b64_json=None, revised_prompt=k.get('prompt'))]))[1])
        self.models = _Place(list=lambda: Obj(data=[Obj(id='gpt-4o-mini'), Obj(id='gpt-4o')]))
        self.moderations = _Place(create=lambda input='', **k: Obj(results=[Obj(flagged=False)]))


Client = AzureOpenAI = OpenAI


class AsyncOpenAI(OpenAI):
    def __init__(self, **k):
        super().__init__(**k)

        async def create(**k):
            return _chat(**k)
        self.chat = _Place(completions=_Place(create=create))


class ChatCompletion:
    create = staticmethod(_chat)


chat, embeddings, responses = OpenAI().chat, OpenAI().embeddings, OpenAI().responses
