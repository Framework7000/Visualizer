"""Writes names.json: what every library offers, for the suggestions while typing. Runs inside the real engine (see the test page)."""
import importlib
import inspect
import json
import sys
import types

STD = 'math random time datetime calendar statistics string re json csv os sys collections itertools functools operator copy textwrap pprint decimal fractions heapq bisect enum dataclasses typing pathlib glob shutil tempfile io uuid hashlib secrets base64 html urllib threading queue asyncio logging unittest timeit cmath array struct platform sqlite3 turtle tkinter'.split()
LIBS = 'numpy numpy.random numpy.linalg pandas matplotlib.pyplot seaborn plotly.express plotly.graph_objects sklearn sklearn.linear_model sklearn.tree sklearn.ensemble sklearn.neighbors sklearn.svm sklearn.cluster sklearn.metrics sklearn.model_selection sklearn.preprocessing sklearn.datasets sklearn.pipeline sklearn.naive_bayes sklearn.neural_network sklearn.decomposition sklearn.feature_extraction.text scipy scipy.stats scipy.optimize scipy.integrate statsmodels.api xgboost lightgbm torch torch.nn torch.nn.functional torch.optim torch.utils.data torchvision torchvision.datasets torchvision.transforms tensorflow tensorflow.keras tensorflow.keras.layers tensorflow.keras.models tensorflow.keras.optimizers tensorflow.keras.datasets keras jax jax.numpy nltk nltk.corpus nltk.tokenize nltk.stem spacy textblob gensim gensim.models transformers openai anthropic google.generativeai langchain langchain.prompts langchain_openai sentence_transformers streamlit gradio flask fastapi pygame pygame.draw pygame.display pygame.event pygame.key pygame.time pygame.font pygame.sprite pygame.mouse pygame.transform pygame.image cv2 PIL PIL.Image PIL.ImageDraw skimage requests bs4 sympy networkx rich pydantic tqdm tabulate gymnasium tkinter.messagebox tkinter.ttk wordcloud emoji pyfiglet faker langchain_core.prompts langgraph.graph llama_index.core transformers datasets evaluate pytorch_lightning torchmetrics stable_baselines3 optuna imblearn.over_sampling catboost openpyxl docx pypdf qrcode bokeh.plotting altair chromadb faiss yfinance bottle peewee sqlalchemy arrow schedule speech_recognition pyttsx3 gtts google.genai ollama statsmodels.formula.api tensorflow.keras.utils tensorflow.keras.callbacks tensorflow.keras.applications tensorflow.keras.preprocessing.text lightning networkx.algorithms pgzrun'.split()
KINDS = {'str': str, 'list': list, 'dict': dict, 'set': set, 'tuple': tuple}
CLASSES = {'numpy.ndarray': 'numpy:ndarray', 'pandas.DataFrame': 'pandas:DataFrame', 'pandas.Series': 'pandas:Series', 'torch.Tensor': 'torch:Tensor', 'datetime.datetime': 'datetime:datetime', 'datetime.date': 'datetime:date', 'collections.Counter': 'collections:Counter', 'collections.deque': 'collections:deque', 'tkinter.Tk': 'tkinter:Tk', 'tkinter.Label': 'tkinter:Label', 'tkinter.Button': 'tkinter:Button', 'tkinter.Entry': 'tkinter:Entry', 'tkinter.Canvas': 'tkinter:Canvas', 'tkinter.Text': 'tkinter:Text', 'tkinter.Listbox': 'tkinter:Listbox', 'tkinter.Frame': 'tkinter:Frame', 'pygame.Rect': 'pygame:Rect', 'pygame.Surface': 'pygame:Surface', 'tensorflow.keras.Sequential': 'tensorflow.keras:Sequential', 'random.Random': 'random:Random', 'networkx.Graph': 'networkx:Graph'}


def takes(v):
    try:
        ps = [p for p in inspect.signature(v).parameters.values() if p.name not in ('self', 'cls')]
    except Exception:
        return '(...)'
    out = [p.name + ('=' if p.default is not p.empty else '') for p in ps if p.kind in (0, 1, 3) and not p.name.startswith('_')]
    return '(%s%s)' % (', '.join(x.rstrip('=') for x in out[:5]), ', ...' if len(out) > 5 else '') if out or not ps else '(...)'


def first(v):
    d = (inspect.getdoc(v) or '') if callable(v) or inspect.ismodule(v) else ''
    lines = [x.strip() for x in d.split('\n\n')[0].split('\n') if x.strip()]
    if lines and '(' in lines[0] and ('->' in lines[0] or lines[0].endswith(')')):
        lines = [x.strip() for x in d.split('\n')[1:] if x.strip()][:2]
    return ' '.join(lines)[:110].replace('|', '/')


def rows(obj, own=True):
    out = []
    names = getattr(obj, '__all__', None) if inspect.ismodule(obj) else None
    for n in names or dir(obj):
        if not isinstance(n, str) or n.startswith(('_', 'gn_')):
            continue
        try:
            v = getattr(obj, n)
        except Exception:
            continue
        kind = 'c' if inspect.isclass(v) else 'm' if inspect.ismodule(v) else 'f' if callable(v) else 'v'
        if kind == 'm' and names is None and inspect.ismodule(obj) and not getattr(v, '__name__', '').startswith(obj.__name__.split('.')[0]):
            continue
        out.append('|'.join((n, kind, takes(v) if kind in 'fc' else '', first(v))).rstrip('|'))
    return sorted(out, key=lambda r: (not r[0].islower(), r))[:900]


def make(tops):
    data, bad = {}, []
    import builtins
    data['builtins'] = [r for r in rows(builtins) if r.split('|')[0] not in ('copyright', 'credits', 'license', 'exit', 'quit', 'breakpoint')]
    for k, t in KINDS.items():
        data[k] = rows(t)
    data['file'] = [r for r in rows(__import__('io').TextIOWrapper) if r.split('|')[0] in ('read', 'readline', 'readlines', 'write', 'writelines', 'close', 'seek')]
    for m in STD + LIBS:
        try:
            data[m] = rows(importlib.import_module(m))
        except Exception as e:
            bad.append('%s: %s' % (m, str(e)[:60]))
    for k, where in CLASSES.items():
        m, c = where.split(':')
        try:
            data[k] = rows(getattr(importlib.import_module(m), c))
        except Exception as e:
            bad.append('%s: %s' % (k, e))
    data['*'] = sorted({n + '|m' for n in tops} | {m.split('.')[0] + '|m' for m in STD + LIBS})
    return data, bad
