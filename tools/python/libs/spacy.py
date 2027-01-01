# needs: nltk gn_ai
"""spaCy, practice size: cuts text into words and names their kind, with nltk's small English model."""
import re
from gn_ai import vector

__version__ = '3.7.5'
STOP = set("a about above after again all am an and any are as at be because been before being below between both but by can did do does doing down during each few for from further had has have having he her here hers him his how i if in into is it its just me more most my no nor not now of off on once only or other our out over own same she so some such than that the their them then there these they this those through to too under until up very was we were what when where which while who whom why will with you your".split())
_POS = {'NN': 'NOUN', 'NNS': 'NOUN', 'NNP': 'PROPN', 'NNPS': 'PROPN', 'JJ': 'ADJ', 'JJR': 'ADJ', 'JJS': 'ADJ', 'RB': 'ADV', 'RBR': 'ADV', 'RBS': 'ADV', 'PRP': 'PRON', 'PRP$': 'PRON', 'WP': 'PRON', 'DT': 'DET', 'IN': 'ADP', 'TO': 'PART', 'CC': 'CCONJ', 'CD': 'NUM', 'MD': 'AUX', 'UH': 'INTJ', '.': 'PUNCT', ',': 'PUNCT', ':': 'PUNCT'}


class Token:
    def __init__(self, doc, i, text, space, tag, at):
        self.doc, self.i, self.text, self.whitespace_, self.tag_, self.idx = doc, i, text, space, tag, at
        low = text.lower()
        self.is_alpha, self.is_digit, self.is_punct, self.is_stop, self.is_space, self.lower_, self.like_num = text.isalpha(), text.isdigit(), not re.search(r'\w', text), low in STOP, text.isspace(), low, bool(re.fullmatch(r'\d[\d.,]*', text))
        self.pos_ = 'PUNCT' if self.is_punct else 'AUX' if low in ('is', 'are', 'was', 'were', 'be', 'been', 'am', 'has', 'have', 'had', 'do', 'does', 'did') else 'VERB' if tag.startswith('V') else _POS.get(tag, 'X')
        self.lemma_ = self._base(low)
        self.dep_ = 'punct' if self.is_punct else 'ROOT' if self.pos_ == 'VERB' and not any(t.dep_ == 'ROOT' for t in doc.ts) else 'nsubj' if self.pos_ in ('NOUN', 'PROPN', 'PRON') and not any(t.dep_ == 'ROOT' for t in doc.ts) else {'DET': 'det', 'ADJ': 'amod', 'ADP': 'prep', 'ADV': 'advmod', 'AUX': 'aux'}.get(self.pos_, 'dobj')
        self.ent_type_, self.shape_ = '', re.sub(r'\d', 'd', re.sub(r'[a-z]', 'x', re.sub(r'[A-Z]', 'X', text)))[:5]

    def _base(self, w):
        from nltk.stem import WordNetLemmatizer
        if self.pos_ == 'PROPN':
            return self.text
        try:
            return {'is': 'be', 'are': 'be', 'was': 'be', 'were': 'be', 'am': 'be'}.get(w) or WordNetLemmatizer().lemmatize(w, {'VERB': 'v', 'ADJ': 'a', 'ADV': 'r', 'AUX': 'v'}.get(self.pos_, 'n'))
        except LookupError:
            return w

    vector = property(lambda s: vector(s.text, 96))
    has_vector = True

    def similarity(self, o):
        return sum(a * b for a, b in zip(vector(self.text), vector(o.text)))

    def __repr__(self):
        return self.text

    __str__ = __repr__

    def __len__(self):
        return len(self.text)


class Span:
    def __init__(self, doc, a, b, label=''):
        self.doc, self.start, self.end, self.label_ = doc, a, b, label
        self.ts = doc.ts[a:b]
        self.text = ''.join(t.text + t.whitespace_ for t in self.ts).strip()
        self.start_char, self.end_char = self.ts[0].idx, self.ts[-1].idx + len(self.ts[-1].text)
        self.root = self.ts[-1]

    def __iter__(self):
        return iter(self.ts)

    def __len__(self):
        return len(self.ts)

    def __repr__(self):
        return self.text

    __str__ = __repr__
    similarity = Token.similarity


class Doc:
    def __init__(self, text, tag=True):
        self.text, self.ts = text, []
        found = [(m[0], m.start(), m.end()) for m in re.finditer(r"\d[\d,.]*\d|\w+(?=n't)|n't|'\w+|\w+|[^\w\s]", text)]
        if tag:
            import nltk
            tags = [t for _, t in nltk.pos_tag([w for w, _, _ in found])] if found else []
        else:
            tags = [''] * len(found)
        for i, ((w, a, b), t) in enumerate(zip(found, tags)):
            self.ts.append(Token(self, i, w, ' ' if b < len(text) and text[b] == ' ' else '', t, a))

    def __iter__(self):
        return iter(self.ts)

    def __len__(self):
        return len(self.ts)

    def __getitem__(self, i):
        return Span(self, i.start or 0, len(self.ts) if i.stop is None else i.stop) if isinstance(i, slice) else self.ts[i]

    def __repr__(self):
        return self.text

    similarity = Token.similarity

    @property
    def sents(self):
        a = 0
        for i, t in enumerate(self.ts):
            if t.text in '.!?' or i == len(self.ts) - 1:
                yield Span(self, a, i + 1)
                a = i + 1

    @property
    def noun_chunks(self):
        a = None
        for i, t in enumerate(self.ts + [None]):
            ok = t is not None and t.pos_ in ('DET', 'ADJ', 'NOUN', 'PROPN', 'PRON', 'NUM')
            if ok and a is None:
                a = i
            elif not ok and a is not None:
                if any(x.pos_ in ('NOUN', 'PROPN', 'PRON') for x in self.ts[a:i]):
                    yield Span(self, a, i)
                a = None

    @property
    def ents(self):
        places = set('Paris London India Delhi Mumbai California Texas Tokyo France Germany Japan America York Hawaii China Berlin Rome Seattle U.K. UK USA'.split())
        firms = set('Google Apple Microsoft Amazon Tesla OpenAI Anthropic Facebook Meta Netflix NASA GradeNext'.split())
        out, i, ts = [], 0, self.ts
        while i < len(ts):
            j = i
            if ts[i].text == '$' and i + 1 < len(ts) and ts[i + 1].like_num:
                j = i + 2 + (i + 2 < len(ts) and ts[i + 2].lower_ in ('million', 'billion', 'thousand'))
                out.append(Span(self, i, j, 'MONEY'))
            elif ts[i].like_num:
                j = i + 1
                out.append(Span(self, i, j, 'DATE' if re.fullmatch(r'(19|20)\d\d', ts[i].text) else 'CARDINAL'))
            elif ts[i].text in 'Monday Tuesday Wednesday Thursday Friday Saturday Sunday January February March April June July August September October November December'.split():
                j = i + 1
                out.append(Span(self, i, j, 'DATE'))
            elif ts[i].pos_ == 'PROPN' or ts[i].text in places | firms:
                while j < len(ts) and (ts[j].pos_ == 'PROPN' or ts[j].text in places | firms):
                    j += 1
                w = {t.text for t in ts[i:j]}
                out.append(Span(self, i, j, 'GPE' if w & places else 'ORG' if w & firms else 'PERSON'))
            i = max(j, i + 1)
        return out


class Language:
    _gn_hide = True

    def __init__(self, tag=True):
        self.tag, self.pipe_names = tag, ['tok2vec', 'tagger', 'parser', 'ner'] if tag else []
        self.vocab, self.Defaults = {}, type('D', (), {'stop_words': STOP})

    def __call__(self, text):
        return Doc(text, self.tag)

    def pipe(self, texts, **k):
        return (self(t) for t in texts)

    def add_pipe(self, name, **k):
        self.pipe_names.append(name)


def load(name='en_core_web_sm', **k):
    print('(practice size: small rules stand in for %s)' % name)
    return Language()


def blank(lang='en'):
    return Language(False)


def explain(t):
    return {'GPE': 'Countries, cities, states', 'ORG': 'Companies, agencies, institutions, etc.', 'PERSON': 'People, including fictional', 'DATE': 'Absolute or relative dates or periods', 'MONEY': 'Monetary values, including unit', 'CARDINAL': 'Numerals that do not fall under another type', 'NOUN': 'noun', 'PROPN': 'proper noun', 'VERB': 'verb', 'ADJ': 'adjective', 'DET': 'determiner'}.get(t)


class displacy:
    render = serve = staticmethod(lambda doc, style='ent', **k: print('\n'.join('%s  %s' % (e.text, e.label_) for e in doc.ents)))
