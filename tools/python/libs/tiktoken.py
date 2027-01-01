"""tiktoken, practice pieces: words are cut in a similar way, the numbers are our own."""
import re


class Encoding:
    def __init__(self, name):
        self.name, self._w, self._n = name, {}, {}
        self.n_vocab = 100277

    def encode(self, text, **k):
        out = []
        for w in re.findall(r" ?[A-Za-z]+| ?\d{1,3}| ?[^\sA-Za-z\d]+|\s+", text):
            for p in ([w] if len(w) <= 8 else [w[i:i + 6] for i in range(0, len(w), 6)]):
                i = self._w.setdefault(p, 1000 + len(self._w))
                self._n[i] = p
                out.append(i)
        return out

    def decode(self, ids):
        return ''.join(self._n.get(i, '') for i in ids)

    def decode_single_token_bytes(self, i):
        return self._n.get(i, '').encode()


def get_encoding(name):
    return Encoding(name)


encoding_for_model = get_encoding
