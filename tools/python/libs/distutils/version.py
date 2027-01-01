"""Older libraries still ask for this."""
import re


class LooseVersion:
    def __init__(self, v='0'):
        self.vstring = str(v)
        self.version = [int(x) if x.isdigit() else x for x in re.findall(r'\d+|[a-z]+', self.vstring)]

    _n = lambda self, o: ([x for x in self.version if isinstance(x, int)], [x for x in (o if isinstance(o, LooseVersion) else LooseVersion(o)).version if isinstance(x, int)])
    __lt__ = lambda s, o: s._n(o)[0] < s._n(o)[1]
    __le__ = lambda s, o: s._n(o)[0] <= s._n(o)[1]
    __gt__ = lambda s, o: s._n(o)[0] > s._n(o)[1]
    __ge__ = lambda s, o: s._n(o)[0] >= s._n(o)[1]
    __eq__ = lambda s, o: s._n(o)[0] == s._n(o)[1]
    __str__ = lambda s: s.vstring


StrictVersion = LooseVersion
