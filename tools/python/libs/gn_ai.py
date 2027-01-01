"""Practice answers for programs that talk to an AI. Nothing here calls a real AI or needs a key, and it says so."""
import hashlib
import json
import math
import re


class Obj(dict):
    """Data that can be read as a.b and a['b'], like the answers of the real libraries."""
    _gn_hide = True

    def __getattr__(self, k):
        if k.startswith('__'):
            raise AttributeError(k)
        try:
            return self[k]
        except KeyError:
            raise AttributeError(k)

    def __setattr__(self, k, v):
        self[k] = v

    def model_dump(self, **k):
        return json.loads(json.dumps(self, default=str))

    to_dict = model_dump

    def model_dump_json(self, indent=None, **k):
        return json.dumps(self, default=str, indent=indent)


_told = set()


def tell(name='AI'):
    if 'x' not in _told:
        _told.add('x')
        print('(practice answers: this page does not call the real %s)' % name)


def _gn_reset():
    _told.clear()


GOOD = set('good great love loved loves amazing excellent happy wonderful best awesome fantastic nice enjoy enjoyed enjoying beautiful brilliant perfect fun delightful thanks thank glad cool superb recommend helpful easy fast friendly excited tasty incredible favorite like liked pleased smooth win works'.split())
BAD = set('bad terrible hate hated hates awful worst sad boring horrible poor angry disappointing disappointed slow broken waste annoying ugly hard difficult pain sick wrong useless never fail failed bug bugs dirty rude cold expensive dislike tired worse problem upset crash crashes'.split())


def feeling(text):
    """-1 (bad) to 1 (good)."""
    words, s, flip = re.findall(r"[a-z']+", text.lower()), 0, 1
    for w in words:
        if w in ('not', 'no', "don't", "isn't", "wasn't", "didn't", 'hardly', "can't"):
            flip = -1
            continue
        v = (w in GOOD) - (w in BAD)
        s += v * flip
        if v:
            flip = 1
    return math.tanh(s * 0.9)


def sentences(text):
    return [s.strip() for s in re.split(r'(?<=[.!?])\s+', text.strip()) if s.strip()]


def short(text, most=2):
    ss = sentences(text)
    words = [w for w in re.findall(r'[a-z]{4,}', text.lower())]
    score = lambda s: sum(words.count(w) for w in re.findall(r'[a-z]{4,}', s.lower())) / (len(s.split()) + 4)
    keep = sorted(sorted(range(len(ss)), key=lambda i: -score(ss[i]))[:most])
    return ' '.join(ss[i] for i in keep)


def vector(text, n=384):
    """Words that are alike point the same way: made from the words and their pieces."""
    v = [0.0] * n
    for w in re.findall(r'\w+', str(text).lower()):
        for p, k in [(w, 3.0)] + [(w[i:i + 4], 1.0) for i in range(max(1, len(w) - 3))]:
            h = int(hashlib.md5(p.encode()).hexdigest()[:12], 16)
            v[h % n] += k * (1 if h >> 20 & 1 else -1)
    size = math.sqrt(sum(x * x for x in v)) or 1
    return [x / size for x in v]


FACTS = {r'capital of france': 'The capital of France is Paris.', r'capital of india': 'The capital of India is New Delhi.', r'capital of (the )?(usa|united states|america)': 'The capital of the United States is Washington, D.C.', r'capital of japan': 'The capital of Japan is Tokyo.', r'who (made|created|invented) python': 'Guido van Rossum created Python. It came out in 1991.', r'what is python': 'Python is a programming language that is easy to read. People use it for websites, games, data and AI.', r'machine learning': 'Machine learning means a computer finds patterns in examples instead of being told every rule.', r'neural network': 'A neural network is many small sums joined together. It learns by changing its weights a little after every mistake.', r'(gravity)': 'Gravity is the pull between things that have mass. It keeps us on the ground and the Moon near the Earth.', r'photosynthesis': 'Photosynthesis is how plants turn light, water and carbon dioxide into sugar and oxygen.', r'joke': 'Why did the programmer quit? Because she did not get arrays.', r'(haiku|poem)': 'Small lines of code glow\nA loop turns, a light comes on\nThe screen says hello', r'(story)': 'A small robot found a seed. It gave the seed water every day. One morning a tree waved back.'}


def answer(prompt, system=''):
    p = str(prompt).strip()
    low = p.lower()
    m = re.search(r'(-?\d+(?:\.\d+)?)\s*([-+*/x×]|plus|minus|times|divided by)\s*(-?\d+(?:\.\d+)?)', low)
    if m:
        a, b = float(m[1]), float(m[3])
        r = {'+': a + b, 'plus': a + b, '-': a - b, 'minus': a - b, '*': a * b, 'x': a * b, '×': a * b, 'times': a * b}.get(m[2], a / b if b else float('inf'))
        return '%s is %g.' % (m[0], r)
    for k, v in FACTS.items():
        if re.search(k, low):
            return v
    if re.search(r'\b(summari[sz]e|summary|tl;?dr)\b', low):
        body = p.split(':', 1)[-1] if ':' in p else p
        return short(body) or 'There is not enough text to make shorter.'
    if re.search(r'\bsentiment|positive or negative\b', low):
        s = feeling(p.split(':', 1)[-1])
        return 'Positive' if s > 0.1 else 'Negative' if s < -0.1 else 'Neutral'
    if re.search(r'\btranslate\b', low):
        return 'The real AI would write the translation here.'
    if 'json' in low or 'json' in str(system).lower():
        return json.dumps({'answer': 'This is a practice answer.', 'question': p[:80]})
    if re.match(r'(hi|hello|hey|good morning|good evening)\b', low):
        return 'Hello! How can I help you today?'
    if re.search(r'\b(list|ideas|give me \d+|tips)\b', low):
        n = int((re.search(r'\b(\d)\b', low) or [0, 3])[1])
        return '\n'.join('%d. %s' % (i + 1, s) for i, s in enumerate(['Start small and make it work.', 'Try it with different inputs.', 'Show it to a friend.', 'Make one part better every day.', 'Write down what you learned.', 'Read code that others wrote.', 'Draw it on paper first.', 'Give every name a clear meaning.', 'Take a break when stuck.'][:max(1, n)]))
    return 'You asked: "%s". This is a practice answer. With your own key on your own computer, the real AI answers here.' % (p[:120] + ('...' if len(p) > 120 else ''))


def count(text):
    return max(1, round(len(re.findall(r'\w+|[^\w\s]', str(text))) * 1.2))


def pieces(text):
    return re.findall(r'\S+\s*|\s+', text)


def last_user(messages):
    def words(c):
        return c if isinstance(c, str) else ' '.join(words(x.get('text', x.get('content', '')) if isinstance(x, dict) else getattr(x, 'text', str(x))) for x in c) if isinstance(c, (list, tuple)) else str(c)
    get = lambda m, k: m.get(k) if isinstance(m, dict) else getattr(m, k, None)
    user = [words(get(m, 'content')) for m in messages if get(m, 'role') in ('user', 'human')]
    system = [words(get(m, 'content')) for m in messages if get(m, 'role') in ('system', 'developer')]
    return (user or [''])[-1], (system or [''])[0]
