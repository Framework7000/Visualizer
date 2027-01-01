# needs: langchain_core
"""LangGraph, practice size: steps joined by arrows, each may change the shared state."""
import sys
import types
import typing

START, END = '__start__', '__end__'
__path__ = []


def add_messages(a, b):
    from langchain_core import HumanMessage, _KIND
    fix = lambda m: _KIND[m[0]](m[1]) if isinstance(m, tuple) else _KIND[m['role']](m['content']) if isinstance(m, dict) else HumanMessage(m) if isinstance(m, str) else m
    return list(a or []) + [fix(m) for m in (b if isinstance(b, list) else [b])]


class App:
    _gn_hide = True

    def __init__(self, g):
        self.g, self.kept = g, {}

    def _join(self, s, new):
        for k, v in (new or {}).items():
            h = self.g.how.get(k)
            s[k] = h(s.get(k), v) if h and s.get(k) is not None or h is add_messages else v
        return s

    def stream(self, state, config=None, stream_mode='updates', **k):
        key = (config or {}).get('configurable', {}).get('thread_id')
        s = self._join(dict(self.kept.get(key, {})), state)
        at, n = self.g._next(START, s), 0
        while at and at != END:
            n += 1
            if n > 50:
                raise RecursionError('Recursion limit of 50 reached without hitting a stop condition')
            new = self.g.nodes[at](s)
            s = self._join(s, new)
            yield {at: new} if stream_mode == 'updates' else dict(s)
            at = self.g._next(at, s)
        if key is not None:
            self.kept[key] = s
        self.last = s

    def invoke(self, state, config=None, **k):
        for _ in self.stream(state, config):
            pass
        return self.last

    def get_graph(self, **k):
        return self

    def draw_ascii(self):
        return '\n'.join('%s -> %s' % e for e in self.g.edges.items())

    print_ascii = lambda self: print(self.draw_ascii())
    draw_mermaid = draw_ascii


class StateGraph:
    _gn_hide = True

    def __init__(self, schema=dict, *a, **k):
        self.nodes, self.edges, self.ways, self.how = {}, {}, {}, {}
        for n, t in (typing.get_type_hints(schema, include_extras=True) if schema is not dict else {}).items():
            if getattr(t, '__metadata__', None) and callable(t.__metadata__[0]):
                self.how[n] = t.__metadata__[0]

    def add_node(self, name, f=None):
        if f is None:
            name, f = name.__name__, name
        self.nodes[name] = f if callable(f) else f.invoke

    def add_edge(self, a, b):
        self.edges[a] = b

    def add_conditional_edges(self, a, f, ways=None):
        self.ways[a] = (f, ways)

    set_entry_point = lambda self, n: self.add_edge(START, n)
    set_finish_point = lambda self, n: self.add_edge(n, END)

    def _next(self, at, s):
        if at in self.ways:
            f, ways = self.ways[at]
            r = f(s)
            return ways[r] if isinstance(ways, dict) else r
        return self.edges.get(at)

    def compile(self, **k):
        return App(self)


class MessagesState(typing.TypedDict):
    messages: typing.Annotated[list, add_messages]


Graph = StateGraph
MemorySaver = InMemorySaver = lambda *a, **k: None


def create_react_agent(model, tools=(), **k):
    from langchain_core import _Agent, AIMessage
    a = _Agent([t if hasattr(t, 'func') else __import__('langchain_core').tool(t) for t in tools], model)
    g = StateGraph(MessagesState)
    g.add_node('agent', lambda s: {'messages': [AIMessage(a.run(s['messages'][-1].content))]})
    g.add_edge(START, 'agent')
    return g.compile()


for _n, _v in {'graph': ('StateGraph', 'Graph', 'START', 'END', 'MessagesState', 'add_messages'), 'graph.message': ('add_messages',), 'checkpoint': (), 'checkpoint.memory': ('MemorySaver', 'InMemorySaver'), 'prebuilt': ('create_react_agent',)}.items():
    _m = types.ModuleType('langgraph.' + _n)
    _m.__path__ = []
    _m.__dict__.update({k: globals()[k] for k in _v})
    sys.modules['langgraph.' + _n] = _m
