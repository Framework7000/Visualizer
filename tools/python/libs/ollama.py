# needs: gn_ai
"""ollama, practice answers."""
from gn_ai import Obj, answer, last_user, pieces, tell, vector


def chat(model='', messages=(), stream=False, **k):
    tell('Ollama')
    a = answer(*last_user(messages))
    return (Obj(message=Obj(role='assistant', content=p), done=False) for p in pieces(a)) if stream else Obj(model=model, message=Obj(role='assistant', content=a), done=True)


def generate(model='', prompt='', stream=False, system='', **k):
    tell('Ollama')
    a = answer(prompt, system)
    return (Obj(response=p) for p in pieces(a)) if stream else Obj(model=model, response=a, done=True)


embeddings = lambda model='', prompt='', **k: Obj(embedding=vector(prompt, 768))
embed = lambda model='', input='', **k: Obj(embeddings=[vector(i, 768) for i in ([input] if isinstance(input, str) else input)])
list = lambda: Obj(models=[Obj(model='llama3.2')])
pull = lambda *a, **k: None


class Client:
    def __init__(self, *a, **k):
        self.chat, self.generate, self.embeddings = chat, generate, embeddings
