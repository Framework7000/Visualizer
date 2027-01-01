# needs: gn_ai
"""LangChain's pieces: prompts, models, chains joined with |, memory and search. The model gives practice answers."""
import json
import re
import sys as _sys
import types as _types
from gn_ai import answer, count, pieces, tell, vector


class Runnable:
    _gn_hide = True

    def __or__(self, o):
        return Chain([*self.steps, *_run(o).steps] if isinstance(self, Chain) and isinstance(_run(o), Chain) else [*(self.steps if isinstance(self, Chain) else [self]), _run(o)])

    def __ror__(self, o):
        return Chain([_run(o), *(self.steps if isinstance(self, Chain) else [self])])

    def batch(self, xs, *a, **k):
        return [self.invoke(x) for x in xs]

    def stream(self, x, *a, **k):
        r = self.invoke(x)
        t = getattr(r, 'content', r)
        for p in pieces(t) if isinstance(t, str) else [t]:
            yield type(r)(content=p) if hasattr(r, 'content') else p

    async def ainvoke(self, x, *a, **k):
        return self.invoke(x)

    def bind(self, **k):
        return self

    with_config = bind_tools = with_retry = lambda self, *a, **k: self

    def with_structured_output(self, schema, **k):
        def make(x):
            f = getattr(schema, 'model_fields', {})
            return schema(**{n: {int: 1, float: 1.0, bool: True, list: []}.get(v.annotation, 'practice') for n, v in f.items()}) if f else {'answer': 'practice'}
        return RunnableLambda(make)


class Chain(Runnable):
    def __init__(self, steps):
        self.steps = steps

    def invoke(self, x, *a, **k):
        for s in self.steps:
            x = s.invoke(x)
        return x


class RunnableLambda(Runnable):
    def __init__(self, f):
        self.f = f

    def invoke(self, x, *a, **k):
        return self.f(x)


class RunnablePassthrough(Runnable):
    def invoke(self, x, *a, **k):
        return x

    @staticmethod
    def assign(**k):
        return RunnableLambda(lambda x: {**x, **{a: _run(b).invoke(x) for a, b in k.items()}})


class RunnableParallel(Runnable):
    def __init__(self, d=None, **k):
        self.d = {**(d or {}), **k}

    def invoke(self, x, *a, **k):
        return {a: _run(b).invoke(x) for a, b in self.d.items()}


def _run(x):
    return x if isinstance(x, Runnable) else RunnableParallel(x) if isinstance(x, dict) else RunnableLambda(x)


class BaseMessage:
    type = 'user'

    def __init__(self, content='', **k):
        self.content, self.additional_kwargs, self.response_metadata, self.tool_calls = content, {}, {}, []
        self.usage_metadata = {'total_tokens': count(content)}

    role = property(lambda s: {'human': 'user', 'ai': 'assistant'}.get(s.type, s.type))

    def pretty_print(self):
        print('%s Message\n\n%s' % (self.type.title(), self.content))

    def __repr__(self):
        return '%s(content=%r)' % (type(self).__name__, self.content)


HumanMessage, AIMessage, SystemMessage = (type(n, (BaseMessage,), {'type': t}) for n, t in (('HumanMessage', 'human'), ('AIMessage', 'ai'), ('SystemMessage', 'system')))
AIMessageChunk = AIMessage


class PromptValue(list):
    def to_string(self):
        return '\n'.join(m.content for m in self)

    def to_messages(self):
        return list(self)

    text = property(to_string)


def _vars(t):
    return sorted(set(re.findall(r'(?<!\{)\{(\w+)\}(?!\})', t)))


class PromptTemplate(Runnable):
    def __init__(self, template='', input_variables=None, partial_variables=None, **k):
        self.template, self.input_variables, self.part = template, input_variables or _vars(template), partial_variables or {}

    @classmethod
    def from_template(cls, t, **k):
        return cls(t, **k)

    def format(self, **k):
        k = {**self.part, **k}
        gone = [v for v in _vars(self.template) if v not in k]
        if gone:
            raise KeyError(gone[0])
        return self.template.format(**k)

    def invoke(self, x, *a, **k):
        x = x if isinstance(x, dict) else {self.input_variables[0]: x}
        return PromptValue([HumanMessage(self.format(**x))])


class MessagesPlaceholder:
    def __init__(self, variable_name, **k):
        self.name = variable_name


_KIND = {'system': SystemMessage, 'human': HumanMessage, 'user': HumanMessage, 'ai': AIMessage, 'assistant': AIMessage}


class ChatPromptTemplate(Runnable):
    def __init__(self, messages):
        self.messages = messages
        self.input_variables = sorted({v for m in messages if isinstance(m, tuple) for v in _vars(m[1])})

    @classmethod
    def from_messages(cls, ms):
        return cls(list(ms))

    @classmethod
    def from_template(cls, t):
        return cls([('human', t)])

    def format_messages(self, **k):
        out = PromptValue()
        for m in self.messages:
            if isinstance(m, tuple) and m[0] == 'placeholder':
                out += k.get(m[1].strip('{}'), [])
            elif isinstance(m, tuple):
                out.append(_KIND[m[0]](PromptTemplate(m[1]).format(**k)))
            elif isinstance(m, MessagesPlaceholder):
                out += k.get(m.name, [])
            elif isinstance(m, str):
                out.append(HumanMessage(PromptTemplate(m).format(**k)))
            else:
                out.append(m)
        return out

    def invoke(self, x, *a, **k):
        return self.format_messages(**(x if isinstance(x, dict) else {self.input_variables[0]: x}))


class FewShotPromptTemplate(Runnable):
    def __init__(self, examples=(), example_prompt=None, prefix='', suffix='', input_variables=(), example_separator='\n\n', **k):
        self.a = (examples, example_prompt, prefix, suffix, example_separator)

    def format(self, **k):
        e, p, a, b, sep = self.a
        return sep.join([a.format(**k), *(p.format(**x) for x in e), b.format(**k)])

    def invoke(self, x, *a, **k):
        return PromptValue([HumanMessage(self.format(**x))])


class ChatOpenAI(Runnable):
    def __init__(self, model='gpt-4o-mini', temperature=0.7, **k):
        self.model_name, self.temperature = k.get('model_name', model), temperature

    def invoke(self, x, *a, **k):
        tell('AI model')
        if isinstance(x, str):
            return AIMessage(answer(x))
        ms = [_KIND[m[0]](m[1]) if isinstance(m, tuple) else _KIND[m['role']](m['content']) if isinstance(m, dict) else m for m in (x if isinstance(x, list) else [x])]
        return AIMessage(answer(next((m.content for m in reversed(ms) if m.type == 'human'), ms[-1].content), next((m.content for m in ms if m.type == 'system'), '')))

    __call__ = invoke

    def predict(self, t):
        return self.invoke(t).content


class OpenAI(ChatOpenAI):
    def invoke(self, x, *a, **k):
        return super().invoke(x).content

    __call__ = invoke


ChatAnthropic = ChatGoogleGenerativeAI = ChatOllama = ChatGroq = ChatHuggingFace = ChatMistralAI = ChatOpenAI
Ollama = OllamaLLM = HuggingFaceEndpoint = HuggingFacePipeline = HuggingFaceHub = GoogleGenerativeAI = OpenAI
init_chat_model = lambda model='', **k: ChatOpenAI(model)


class StrOutputParser(Runnable):
    def invoke(self, x, *a, **k):
        return getattr(x, 'content', x)

    parse = invoke


class JsonOutputParser(StrOutputParser):
    def invoke(self, x, *a, **k):
        t = getattr(x, 'content', x)
        try:
            return json.loads(t)
        except ValueError:
            return {'answer': t}

    parse = invoke

    def get_format_instructions(self):
        return 'Answer as JSON.'


class CommaSeparatedListOutputParser(StrOutputParser):
    def invoke(self, x, *a, **k):
        return [s.strip(' .') for s in re.split(r',|\n', getattr(x, 'content', x)) if s.strip()]

    parse = invoke

    def get_format_instructions(self):
        return 'Answer as a list with commas.'


PydanticOutputParser = JsonOutputParser


class ConversationBufferMemory:
    def __init__(self, memory_key='history', return_messages=False, **k):
        self.memory_key, self.rows = memory_key, []
        self.chat_memory = InMemoryChatMessageHistory()

    def save_context(self, a, b):
        self.rows.append((next(iter(a.values())), next(iter(b.values()))))
        self.chat_memory.messages += [HumanMessage(self.rows[-1][0]), AIMessage(self.rows[-1][1])]

    @property
    def buffer(self):
        return '\n'.join('Human: %s\nAI: %s' % r for r in self.rows)

    def load_memory_variables(self, x):
        return {self.memory_key: self.buffer}

    def clear(self):
        self.rows = []


class InMemoryChatMessageHistory:
    def __init__(self):
        self.messages = []

    def add_user_message(self, t):
        self.messages.append(HumanMessage(t))

    def add_ai_message(self, t):
        self.messages.append(AIMessage(t))


ChatMessageHistory = InMemoryChatMessageHistory


class RunnableWithMessageHistory(Runnable):
    def __init__(self, runnable, get_session_history, input_messages_key=None, history_messages_key=None, **k):
        self.r, self.get, self.i, self.h = runnable, get_session_history, input_messages_key, history_messages_key

    def invoke(self, x, config=None, **k):
        h = self.get((config or {}).get('configurable', {}).get('session_id', 'x'))
        r = self.r.invoke({**x, self.h: h.messages} if self.h else x)
        h.add_user_message(x[self.i] if self.i else str(x))
        h.add_ai_message(getattr(r, 'content', r))
        return r


class LLMChain(Runnable):
    def __init__(self, llm=None, prompt=None, memory=None, output_key='text', verbose=False, **k):
        self.llm, self.prompt, self.memory, self.output_key = llm, prompt, memory, output_key

    def run(self, *a, **k):
        r = self.llm.invoke(self.prompt.invoke(a[0] if a else k))
        return getattr(r, 'content', r)

    predict = run

    def invoke(self, x, *a, **k):
        return {**(x if isinstance(x, dict) else {}), self.output_key: self.run(x)}

    __call__ = invoke


class SimpleSequentialChain(Runnable):
    def __init__(self, chains, **k):
        self.chains = chains

    def run(self, x):
        for c in self.chains:
            x = c.run(x)
        return x

    def invoke(self, x, *a, **k):
        x = x['input'] if isinstance(x, dict) else x
        return {'input': x, 'output': self.run(x)}


SequentialChain = SimpleSequentialChain


class ConversationChain(Runnable):
    def __init__(self, llm=None, memory=None, verbose=False, **k):
        self.llm, self.memory = llm, memory or ConversationBufferMemory()

    def predict(self, input=''):
        r = self.llm.invoke(input)
        r = getattr(r, 'content', r)
        self.memory.save_context({'i': input}, {'o': r})
        return r

    run = predict

    def invoke(self, x, *a, **k):
        x = x['input'] if isinstance(x, dict) else x
        return {'input': x, 'history': self.memory.buffer, 'response': self.predict(x)}


class Document:
    def __init__(self, page_content='', metadata=None, **k):
        self.page_content, self.metadata = page_content, metadata or {}

    def __repr__(self):
        return 'Document(metadata=%r, page_content=%r)' % (self.metadata, self.page_content)


class RecursiveCharacterTextSplitter:
    def __init__(self, chunk_size=1000, chunk_overlap=200, separators=None, separator=None, **k):
        self.n, self.o = chunk_size, chunk_overlap

    def split_text(self, t):
        out, now = [], ''
        for w in re.findall(r'\S+\s*', t):
            if now and len(now) + len(w.rstrip()) > self.n:
                out.append(now.strip())
                keep = now[-self.o:] if self.o else ''
                now = keep[keep.find(' ') + 1:] if ' ' in keep else ''
            now += w
        return out + ([now.strip()] if now.strip() else [])

    def split_documents(self, ds):
        return [Document(t, dict(d.metadata)) for d in ds for t in self.split_text(d.page_content)]

    def create_documents(self, ts, *a):
        return [Document(x) for t in ts for x in self.split_text(t)]


CharacterTextSplitter = TokenTextSplitter = RecursiveCharacterTextSplitter


class OpenAIEmbeddings:
    _gn_hide = True

    def __init__(self, *a, **k):
        pass

    def embed_query(self, t):
        return vector(t)

    def embed_documents(self, ts):
        return [vector(t) for t in ts]


HuggingFaceEmbeddings = OllamaEmbeddings = GoogleGenerativeAIEmbeddings = SentenceTransformerEmbeddings = OpenAIEmbeddings


class FAISS:
    _gn_hide = True

    def __init__(self, embedding=None, **k):
        self.ds = []

    @classmethod
    def from_documents(cls, ds, *a, **k):
        s = cls()
        s.ds = list(ds)
        return s

    @classmethod
    def from_texts(cls, ts, *a, metadatas=None, **k):
        return cls.from_documents([Document(t, (metadatas or [{}] * len(ts))[i]) for i, t in enumerate(ts)])

    def add_documents(self, ds, **k):
        self.ds += ds

    def add_texts(self, ts, **k):
        self.ds += [Document(t) for t in ts]

    def similarity_search_with_score(self, q, k=4, **kw):
        v = vector(q)
        return sorted(((d, round(sum(a * b for a, b in zip(v, vector(d.page_content))), 4)) for d in self.ds), key=lambda x: -x[1])[:k]

    def similarity_search(self, q, k=4, **kw):
        return [d for d, _ in self.similarity_search_with_score(q, k)]

    def as_retriever(self, search_kwargs=None, **k):
        r = RunnableLambda(lambda q: self.similarity_search(q, **(search_kwargs or {})))
        r.get_relevant_documents = r.f
        return r

    save_local = persist = lambda self, *a: None


Chroma = InMemoryVectorStore = Pinecone = FAISS


class RetrievalQA(Runnable):
    def __init__(self, llm, retriever):
        self.llm, self.r = llm, retriever

    @classmethod
    def from_chain_type(cls, llm=None, retriever=None, **k):
        return cls(llm, retriever)

    def invoke(self, x, *a, **k):
        q = x.get('query', x.get('question')) if isinstance(x, dict) else x
        ds = self.r.invoke(q)
        return {'query': q, 'result': 'From your texts: ' + ds[0].page_content if ds else 'Nothing was found.', 'source_documents': ds}

    __call__ = invoke

    def run(self, q):
        return self.invoke(q)['result']


class Tool:
    def __init__(self, name='', func=None, description='', **k):
        self.name, self.func, self.description = name, func, description

    def invoke(self, x, *a, **k):
        return self.func(**x) if isinstance(x, dict) else self.func(x)

    run = __call__ = invoke


def tool(f=None, **k):
    return Tool(f.__name__, f, (f.__doc__ or '').strip()) if callable(f) else (lambda g: tool(g))


class AgentType:
    ZERO_SHOT_REACT_DESCRIPTION = OPENAI_FUNCTIONS = CONVERSATIONAL_REACT_DESCRIPTION = 'practice'


class _Agent(Runnable):
    def __init__(self, tools, llm):
        self.tools, self.llm = tools, llm

    def run(self, q):
        words = set(re.findall(r'\w+', str(q).lower()))
        t = max(self.tools, key=lambda t: len(words & set(re.findall(r'\w+', (t.name + ' ' + t.description).lower().replace('_', ' ')))), default=None)
        if t is None:
            return answer(q)
        nums = [float(n) if '.' in n else int(n) for n in re.findall(r'-?\d+\.?\d*', str(q))]
        print('Using the tool: %s' % t.name)
        import inspect
        n = len(inspect.signature(t.func).parameters)
        try:
            return str(t.func(*(nums[:n] if len(nums) >= n and nums else [q] * n)))
        except Exception:
            return str(t.func(q))

    def invoke(self, x, *a, **k):
        q = x['input'] if isinstance(x, dict) else x
        return {'input': q, 'output': self.run(q)}


def initialize_agent(tools, llm, **k):
    return _Agent(tools, llm)


class TextLoader:
    def __init__(self, path, **k):
        self.path = path

    def load(self):
        return [Document(open(self.path).read(), {'source': self.path})]


PyPDFLoader = WebBaseLoader = TextLoader
__path__ = []
for _n in 'prompts messages output_parsers runnables documents tools embeddings vectorstores chat_history language_models example_selectors'.split():
    _m = _types.ModuleType('langchain_core.' + _n)
    _m.__dict__.update({k: v for k, v in globals().items() if not k.startswith('_')})
    _sys.modules['langchain_core.' + _n] = _m
_sys.modules['langchain_core.runnables.history'] = _sys.modules['langchain_core.runnables']
