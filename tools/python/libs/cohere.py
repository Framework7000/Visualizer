# needs: gn_ai
from gn_ai import Obj, answer, tell, vector


class Client:
    _gn_hide = True

    def __init__(self, *a, **k):
        pass

    def chat(self, message='', messages=None, **k):
        tell('Cohere')
        return Obj(text=answer(message or messages[-1]['content']))

    def generate(self, prompt='', **k):
        tell('Cohere')
        return Obj(generations=[Obj(text=answer(prompt))])

    def embed(self, texts=(), **k):
        return Obj(embeddings=[vector(t) for t in texts])


ClientV2 = Client
