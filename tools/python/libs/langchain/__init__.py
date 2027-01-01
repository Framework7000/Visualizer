# needs: langchain_core
"""LangChain, practice size."""
import sys as _s
import types as _t
import langchain_core as _c
from langchain_core import *  # noqa: F401,F403

__version__ = '0.3.10'
__path__ = []
for _n, _names in {'prompts': ('PromptTemplate', 'ChatPromptTemplate', 'MessagesPlaceholder', 'FewShotPromptTemplate'), 'chains': ('LLMChain', 'ConversationChain', 'RetrievalQA', 'SequentialChain', 'SimpleSequentialChain'), 'memory': ('ConversationBufferMemory',), 'schema': ('HumanMessage', 'SystemMessage', 'AIMessage', 'Document', 'StrOutputParser'), 'text_splitter': ('RecursiveCharacterTextSplitter', 'CharacterTextSplitter'), 'llms': ('OpenAI',), 'chat_models': ('ChatOpenAI', 'init_chat_model'), 'agents': ('initialize_agent', 'Tool', 'AgentType', 'tool'), 'tools': ('Tool', 'tool'), 'embeddings': ('OpenAIEmbeddings', 'HuggingFaceEmbeddings'), 'vectorstores': ('FAISS', 'Chroma'), 'output_parsers': ('StrOutputParser', 'JsonOutputParser', 'CommaSeparatedListOutputParser'), 'document_loaders': ('TextLoader',), 'docstore.document': ('Document',)}.items():
    _m = _t.ModuleType('langchain.' + _n)
    _m.__dict__.update({k: getattr(_c, k) for k in _names})
    _s.modules['langchain.' + _n] = _m
_s.modules['langchain.docstore'] = _t.ModuleType('langchain.docstore')
_s.modules['langchain.docstore'].__path__ = []
_s.modules['langchain.schema'].__path__ = []
for _n in ('output_parser', 'messages'):
    _s.modules['langchain.schema.' + _n] = _s.modules['langchain.schema']
