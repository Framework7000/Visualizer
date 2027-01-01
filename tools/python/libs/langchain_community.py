# needs: langchain_core
import sys as _s
import types as _t
import langchain_core as _c
from langchain_core import *  # noqa: F401,F403
__path__ = []
for _n in ('llms', 'chat_models', 'embeddings', 'vectorstores', 'document_loaders', 'tools', 'chat_message_histories', 'utilities'):
    _m = _t.ModuleType('langchain_community.' + _n)
    _m.__dict__.update({k: v for k, v in vars(_c).items() if not k.startswith('_')})
    _s.modules['langchain_community.' + _n] = _m
