# needs: gn_ai langchain_core
"""LlamaIndex, practice size: finds the closest pieces of your texts and answers with them."""
import os
import sys
import types
from gn_ai import answer, tell
from langchain_core import FAISS, RecursiveCharacterTextSplitter, Document as _D

__path__ = []


class Document:
    def __init__(self, text='', metadata=None, **k):
        self.text, self.metadata = text, metadata or {}

    get_content = lambda self: self.text


class SimpleDirectoryReader:
    def __init__(self, folder=None, input_files=None, **k):
        self.files = input_files or [os.path.join(folder, f) for f in sorted(os.listdir(folder))]

    def load_data(self):
        return [Document(open(f).read(), {'file_name': os.path.basename(f)}) for f in self.files]


class Response:
    def __init__(self, text, nodes=()):
        self.response, self.source_nodes = text, [types.SimpleNamespace(text=d.page_content, score=s, metadata=d.metadata, node=d) for d, s in nodes]
        self.response_gen = iter(text.split(' '))

    __str__ = lambda self: self.response


class VectorStoreIndex:
    _gn_hide = True

    def __init__(self, docs=(), **k):
        tell('AI')
        self.s = FAISS.from_documents(RecursiveCharacterTextSplitter(300, 0).split_documents([_D(d.text, d.metadata) for d in docs]))

    @classmethod
    def from_documents(cls, docs, **k):
        return cls(docs)

    def insert(self, d):
        self.s.add_documents([_D(d.text, d.metadata)])

    def as_query_engine(self, similarity_top_k=2, **k):
        def query(q):
            got = self.s.similarity_search_with_score(q, similarity_top_k)
            return Response('From your texts: ' + got[0][0].page_content if got else 'Empty Response', got)
        return types.SimpleNamespace(query=query, chat=query)

    as_chat_engine = as_query_engine

    def as_retriever(self, similarity_top_k=2, **k):
        return types.SimpleNamespace(retrieve=lambda q: Response('', self.s.similarity_search_with_score(q, similarity_top_k)).source_nodes)


GPTVectorStoreIndex = SummaryIndex = VectorStoreIndex


class _LLM:
    def __init__(self, *a, **k):
        pass

    complete = lambda self, p, **k: (tell('AI'), Response(answer(p)))[1]
    chat = lambda self, ms, **k: self.complete(ms[-1].content)


class Settings:
    llm = embed_model = chunk_size = None


ChatMessage = lambda role='user', content='', **k: types.SimpleNamespace(role=role, content=content)
for _n in ('core', 'core.llms', 'llms', 'llms.openai', 'embeddings', 'embeddings.openai', 'embeddings.huggingface', 'core.node_parser'):
    _m = types.ModuleType('llama_index.' + _n)
    _m.__path__ = []
    _m.__dict__.update(VectorStoreIndex=VectorStoreIndex, SummaryIndex=VectorStoreIndex, SimpleDirectoryReader=SimpleDirectoryReader, Document=Document, Settings=Settings, ChatMessage=ChatMessage, OpenAI=_LLM, OpenAIEmbedding=_LLM, HuggingFaceEmbedding=_LLM, SentenceSplitter=_LLM)
    sys.modules['llama_index.' + _n] = _m
