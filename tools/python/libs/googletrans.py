# needs: deep_translator
import types
from deep_translator import words

LANGUAGES = {'es': 'spanish', 'fr': 'french', 'de': 'german', 'hi': 'hindi', 'en': 'english'}


class Translator:
    def __init__(self, *a, **k):
        pass

    def translate(self, text, dest='en', src='auto'):
        return types.SimpleNamespace(text=words(text, dest), origin=text, src='en', dest=dest, pronunciation=None)

    detect = lambda self, t: types.SimpleNamespace(lang='en', confidence=1.0)
