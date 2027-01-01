# needs: gn_ai
"""A small word list stands in for the real translator."""
from gn_ai import tell

_W = {'hello': ('hola', 'bonjour', 'hallo', 'namaste'), 'good morning': ('buenos días', 'bonjour', 'guten Morgen', 'suprabhat'), 'thank you': ('gracias', 'merci', 'danke', 'dhanyavaad'), 'goodbye': ('adiós', 'au revoir', 'auf Wiedersehen', 'alvida'), 'yes': ('sí', 'oui', 'ja', 'haan'), 'no': ('no', 'non', 'nein', 'nahin'), 'friend': ('amigo', 'ami', 'Freund', 'dost'), 'water': ('agua', 'eau', 'Wasser', 'paani'), 'world': ('mundo', 'monde', 'Welt', 'duniya'), 'cat': ('gato', 'chat', 'Katze', 'billi'), 'dog': ('perro', 'chien', 'Hund', 'kutta'), 'school': ('escuela', 'école', 'Schule', 'school'), 'book': ('libro', 'livre', 'Buch', 'kitaab'), 'love': ('amor', 'amour', 'Liebe', 'pyaar'), 'how are you': ('cómo estás', 'comment ça va', 'wie geht es dir', 'aap kaise hain'), 'my name is': ('me llamo', "je m'appelle", 'ich heiße', 'mera naam hai')}
_L = {'es': 0, 'spanish': 0, 'fr': 1, 'french': 1, 'de': 2, 'german': 2, 'hi': 3, 'hindi': 3}


def words(text, target):
    import re
    tell('translator')
    i = _L.get(str(target).lower())
    if i is None:
        return '[%s] %s' % (target, text)
    return re.sub('|'.join(sorted(_W, key=len, reverse=True)), lambda m: _W[m[0].lower()][i] if m[0].islower() else _W[m[0].lower()][i].capitalize(), text, flags=re.I)


class GoogleTranslator:
    def __init__(self, source='auto', target='en', **k):
        self.source, self.target = source, target

    def translate(self, text, **k):
        return words(text, self.target)

    def translate_batch(self, rows):
        return [self.translate(r) for r in rows]

    get_supported_languages = lambda self, **k: ['spanish', 'french', 'german', 'hindi']


MyMemoryTranslator = DeeplTranslator = GoogleTranslator
