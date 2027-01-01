# needs: gn_ai numpy torch
"""transformers, practice size: small rules stand in for the big models, with the same shapes of answers."""
import re
import gn_fast
import numpy as np
import torch
from gn_ai import Obj, answer, feeling, short, tell, vector

__version__ = '4.46.0'


def _rows(f):
    def g(x=None, *a, **k):
        x = k.pop('inputs', x)
        return [f(i, *a, **k) for i in x] if isinstance(x, (list, tuple)) and not (x and isinstance(x[0], dict)) else f(x, *a, **k)
    return g


def _feel(t, **k):
    s = feeling(t)
    return {'label': 'POSITIVE' if s >= 0 else 'NEGATIVE', 'score': round(0.5 + abs(s) / 2 * 0.998, 4)}


def _names(t, **k):
    places = set('Paris London India Delhi Mumbai California Texas Tokyo France Germany Japan America York Hawaii China Berlin Rome Seattle'.split())
    firms = set('Google Apple Microsoft Amazon Tesla OpenAI Anthropic Facebook Meta Netflix NASA GradeNext'.split())
    out = []
    for m in re.finditer(r'\b[A-Z][a-zA-Z]+(?: [A-Z][a-zA-Z]+)*', t):
        w = m[0].split()
        if m.start() == 0 and len(w) == 1 and w[0] not in places | firms and w[0].lower() in 'the a an my i he she it we they this that in on is are was'.split():
            continue
        out.append({'entity_group': 'LOC' if set(w) & places else 'ORG' if set(w) & firms else 'PER', 'score': 0.99, 'word': m[0], 'start': m.start(), 'end': m.end()})
    return out


def _find(q=None, question=None, context=None, **k):
    if isinstance(q, dict):
        question, context = q['question'], q['context']
    question = question or q
    ss = [s for s in re.split(r'(?<=[.!?])\s+', context) if s]
    a = set(re.findall(r'\w+', question.lower())) - set('what who where when why how is are was were the a an of in do does did to'.split())
    best = max(ss, key=lambda s: len(a & set(re.findall(r'\w+', s.lower()))))
    low = question.lower()
    pat = r'\b\d[\d,.]*\b' if re.search(r'how (many|much|old)|when|what year', low) else r'\b[A-Z]\w+(?: [A-Z]\w+)*' if re.search(r'who|where|which|name|capital', low) else None
    got = [m for m in re.finditer(pat, best) if m[0].lower() not in low and m[0].lower() not in ('the', 'my', 'it', 'he', 'she')] if pat else []
    text = got[0][0] if got else best.rstrip('.')
    i = context.find(text)
    return {'score': 0.91, 'start': i, 'end': i + len(text), 'answer': text}


def _write(t, max_length=None, max_new_tokens=None, num_return_sequences=1, **k):
    if isinstance(t, list):
        from gn_ai import last_user
        return [{'generated_text': t + [{'role': 'assistant', 'content': answer(*last_user(t))}]}]
    ends = [' and it worked on the first try.', ' because small steps make big things.', ' while the robot smiled at the screen.']
    return [{'generated_text': t + ends[i % 3]} for i in range(num_return_sequences)]


def _sort(t, candidate_labels=(), multi_label=False, **k):
    labels = [x.strip() for x in candidate_labels.split(',')] if isinstance(candidate_labels, str) else list(candidate_labels)
    about = {'sports': 'game team ball player match win score football cricket', 'technology': 'computer phone code software app robot ai internet', 'politics': 'vote government law president election', 'education': 'school learn course teacher student class study', 'business': 'money company market sell buy price', 'food': 'eat cook pizza tasty restaurant', 'travel': 'trip fly hotel visit city', 'health': 'doctor sick medicine exercise', 'science': 'planet space atom experiment energy', 'positive': ' '.join(('good', 'great', 'love', 'happy')), 'negative': 'bad hate sad awful'}
    words = set(re.findall(r'\w+', t.lower()))
    s = np.array([2.2 * len(words & set((about.get(l.lower(), '') + ' ' + l.lower()).split())) + float(np.dot(vector(t), vector(l + ' ' + about.get(l.lower(), '')))) for l in labels])
    p = np.exp(s) / np.exp(s).sum()
    o = np.argsort(-p)
    return {'sequence': t, 'labels': [labels[i] for i in o], 'scores': [round(float(p[i]), 4) for i in o]}


def _blank(t, **k):
    words = ['great', 'new', 'good', 'big', 'small']
    return [{'score': round(0.4 / (i + 1), 4), 'token': 1000 + i, 'token_str': w, 'sequence': re.sub(r'\[MASK\]|<mask>', w, t)} for i, w in enumerate(words)]


_TASKS = {'sentiment-analysis': lambda t, **k: [_feel(t)], 'text-classification': lambda t, **k: [_feel(t)], 'ner': _names, 'token-classification': _names, 'question-answering': _find, 'summarization': lambda t, **k: [{'summary_text': short(t)}], 'text-generation': _write, 'text2text-generation': lambda t, **k: [{'generated_text': answer(t)}], 'zero-shot-classification': _sort, 'fill-mask': _blank, 'feature-extraction': lambda t, **k: [[vector(w) for w in str(t).split()]], 'image-classification': lambda t, **k: [{'label': 'practice picture', 'score': 0.9}], 'image-to-text': lambda t, **k: [{'generated_text': 'a practice picture'}], 'automatic-speech-recognition': lambda t, **k: {'text': 'this is practice speech'}}


def pipeline(task=None, model=None, **k):
    task = task or 'text-classification'
    f = next((f for n, f in _TASKS.items() if task == n), None)
    if task.startswith('translation'):
        f = lambda t, **k: [{'translation_text': 'The real model writes the translation here.'}]
    if f is None:
        raise KeyError("Unknown task %s, available tasks are %s" % (task, sorted(_TASKS)))
    tell('model')
    if task in ('sentiment-analysis', 'text-classification'):
        return lambda x, **k: [_feel(i) for i in x] if isinstance(x, (list, tuple)) else [_feel(x)]
    return f if task == 'question-answering' or task == 'text-generation' else _rows(f)


class _Batch(Obj):
    def to(self, *a):
        return self


class AutoTokenizer:
    _gn_hide = True
    words = {'[PAD]': 0, '[UNK]': 100, '[CLS]': 101, '[SEP]': 102, '[MASK]': 103}
    pad_token_id, eos_token_id, pad_token, eos_token, vocab_size, model_max_length = 0, 102, '[PAD]', '[SEP]', 30522, 512

    @classmethod
    def from_pretrained(cls, name, **k):
        t = cls()
        t.name_or_path = name
        return t

    def tokenize(self, text):
        out = []
        for w in re.findall(r"\w+|[^\w\s]", text.lower()):
            out += [w] if len(w) < 9 else [w[:6]] + ['##' + w[i:i + 5] for i in range(6, len(w), 5)]
        return out

    def convert_tokens_to_ids(self, ts):
        one = isinstance(ts, str)
        ids = [self.words.setdefault(t, 2000 + len(self.words)) for t in ([ts] if one else ts)]
        return ids[0] if one else ids

    def convert_ids_to_tokens(self, ids):
        back = {v: k for k, v in self.words.items()}
        return [back.get(int(i), '[UNK]') for i in ids]

    def encode(self, text, add_special_tokens=True, return_tensors=None, **k):
        ids = self.convert_tokens_to_ids(self.tokenize(text))
        ids = [101] + ids + [102] if add_special_tokens else ids
        return torch.tensor([ids]) if return_tensors else ids

    def decode(self, ids, skip_special_tokens=False, **k):
        ids = ids.tolist() if hasattr(ids, 'tolist') else ids
        ts = [t for t in self.convert_ids_to_tokens(ids) if not (skip_special_tokens and t.startswith('['))]
        return re.sub(r' ([.,!?;:])', r'\1', ' '.join(ts).replace(' ##', ''))

    def batch_decode(self, rows, **k):
        return [self.decode(r, **k) for r in rows]

    def __call__(self, text, pair=None, padding=False, truncation=False, max_length=None, return_tensors=None, **k):
        one = isinstance(text, str)
        rows = [self.encode(t)[:max_length if truncation else None] for t in ([text] if one else text)]
        n = max_length if padding == 'max_length' else max(map(len, rows))
        mask = [[1] * len(r) + [0] * (n - len(r)) if padding or len(rows) == 1 else [1] * len(r) for r in rows]
        rows = [r + [0] * (n - len(r)) for r in rows] if padding else rows
        b = _Batch(input_ids=rows, token_type_ids=[[0] * len(r) for r in rows], attention_mask=mask)
        if return_tensors:
            return _Batch({k: torch.tensor(v) for k, v in b.items()})
        return _Batch({k: v[0] for k, v in b.items()}) if one else b

    def apply_chat_template(self, messages, tokenize=True, **k):
        s = '\n'.join('<|%s|> %s' % (m['role'], m['content']) for m in messages)
        return self.encode(s, return_tensors=k.get('return_tensors')) if tokenize else s

    def save_pretrained(self, *a):
        pass


PreTrainedTokenizerFast = BertTokenizer = BertTokenizerFast = GPT2Tokenizer = DistilBertTokenizer = RobertaTokenizer = T5Tokenizer = AutoTokenizer


class _Model(torch.nn.Module):
    def __init__(self, labels=2, size=32):
        super().__init__()
        self.embed, self.out, self.labels, self.size = torch.nn.Embedding(4096, size), torch.nn.Linear(size, labels), labels, size
        self.config = Obj(num_labels=labels, hidden_size=size, id2label={0: 'NEGATIVE', 1: 'POSITIVE'} if labels == 2 else {i: 'LABEL_%d' % i for i in range(labels)})

    @classmethod
    def from_pretrained(cls, name='', num_labels=2, **k):
        tell('model ' + str(name))
        return cls(num_labels)

    def save_pretrained(self, *a):
        pass

    def forward(self, input_ids=None, attention_mask=None, labels=None, **k):
        h = self.embed(torch.Tensor(input_ids._d % 4096))
        pooled = h.mean(1)
        logits = self.out(pooled)
        if labels is None and self.labels == 2 and not self.training or self.labels == 2 and not any(p.grad is not None for p in self.parameters()) and labels is None:
            s = [feeling(AutoTokenizer().decode(r)) for r in input_ids._d]
            logits = torch.tensor([[-3.0 * v, 3.0 * v] for v in s])
        return Obj(loss=None if labels is None else torch.nn.functional.cross_entropy(logits, labels), logits=logits, last_hidden_state=h, pooler_output=pooled)

    def generate(self, input_ids=None, max_length=None, max_new_tokens=20, **k):
        t = AutoTokenizer()
        ids = input_ids._d[0].tolist()
        return torch.tensor([ids + t.encode(answer(t.decode(ids, skip_special_tokens=True)), add_special_tokens=False)[:max_new_tokens]])


AutoModel = AutoModelForSequenceClassification = AutoModelForCausalLM = AutoModelForSeq2SeqLM = AutoModelForQuestionAnswering = AutoModelForTokenClassification = AutoModelForMaskedLM = BertModel = BertForSequenceClassification = GPT2LMHeadModel = DistilBertForSequenceClassification = T5ForConditionalGeneration = _Model


class TrainingArguments(Obj):
    def __init__(self, output_dir='out', **k):
        super().__init__(output_dir=output_dir, **k)


class Trainer:
    _gn_hide = True

    def __init__(self, model=None, args=None, train_dataset=None, eval_dataset=None, compute_metrics=None, **k):
        self.model, self.args, self.data, self.test, self.score = model, args or TrainingArguments(), train_dataset, eval_dataset, compute_metrics

    def _batch(self, rows):
        pick = lambda r, *ns: next(r[n] for n in ns if n in r)
        ids = [list(pick(r, 'input_ids')) for r in rows]
        n = max(map(len, ids))
        return torch.tensor([i + [0] * (n - len(i)) for i in ids]), torch.tensor([int(pick(r, 'labels', 'label')) for r in rows])

    def train(self, *a, **k):
        opt, loss, step = torch.optim.AdamW(self.model.parameters(), lr=max(0.01, self.args.get('learning_rate', 5e-5))), None, 0
        size = self.args.get('per_device_train_batch_size', 8)
        for e in range(int(self.args.get('num_train_epochs', 3))):
            for i in range(0, len(self.data), size):
                x, y = self._batch([self.data[j] for j in range(i, min(len(self.data), i + size))])
                loss = self.model(input_ids=x, labels=y).loss
                opt.zero_grad()
                loss.backward()
                opt.step()
                step += 1
            print({'loss': round(loss.item(), 4), 'epoch': e + 1.0})
            gn_fast.tell(e + 1, int(self.args.get('num_train_epochs', 3)), {'loss': loss.item()})
        return Obj(global_step=step, training_loss=loss.item())

    def evaluate(self, *a, **k):
        x, y = self._batch([self.test[j] for j in range(len(self.test))])
        with torch.no_grad():
            o = self.model(input_ids=x, labels=y)
        return {'eval_loss': o.loss.item(), **(self.score((o.logits.numpy(), y.numpy())) if self.score else {})}

    def predict(self, data):
        x, y = self._batch([data[j] for j in range(len(data))])
        with torch.no_grad():
            return Obj(predictions=self.model(input_ids=x, labels=y).logits.numpy(), label_ids=y.numpy())

    def save_model(self, *a):
        pass


DataCollatorWithPadding = EarlyStoppingCallback = lambda *a, **k: None
get_linear_schedule_with_warmup = lambda opt, *a, **k: torch.optim.lr_scheduler.LambdaLR(opt, lambda t: 1)
set_seed = lambda n: torch.manual_seed(n)


class logging:
    set_verbosity_error = set_verbosity_info = set_verbosity_warning = staticmethod(lambda: None)
