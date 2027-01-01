# needs: gn_ai openai
from gn_ai import Obj, answer, feeling, last_user, pieces, tell


class InferenceClient:
    _gn_hide = True

    def __init__(self, *a, **k):
        from openai import _chat
        self.chat = Obj(completions=Obj(create=_chat))

    def text_generation(self, prompt, stream=False, **k):
        tell('model')
        return pieces(answer(prompt)) if stream else answer(prompt)

    def chat_completion(self, messages, **k):
        from openai import _chat
        return _chat(messages=messages, **k)

    def text_classification(self, t, **k):
        return [Obj(label='POSITIVE' if feeling(t) >= 0 else 'NEGATIVE', score=0.9)]


login = notebook_login = lambda *a, **k: None
hf_hub_download = snapshot_download = lambda *a, **k: 'practice'
