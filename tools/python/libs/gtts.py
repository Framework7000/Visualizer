"""gTTS for CodeNext: shows what would be said out loud."""
class gTTS:
    def __init__(self, text='', lang='en', slow=False, **k):
        self.text, self.lang = text, lang

    def save(self, f):
        print('(says) %s' % self.text)
        open(f, 'wb').write(b'')

    write_to_fp = lambda self, f: print('(says) %s' % self.text)
