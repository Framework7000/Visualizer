NORMAL, ROMAN, BOLD, ITALIC = 'normal', 'roman', 'bold', 'italic'


class Font:
    _gn_hide = True

    def __init__(self, root=None, font=None, name=None, exists=False, **k):
        self._o = {'family': 'Arial', 'size': 10, 'weight': 'normal', 'slant': 'roman', 'underline': 0, 'overstrike': 0}
        if font:
            self._o.update(zip(('family', 'size', 'weight'), font))
        self._o.update(k)

    def actual(self, key=None):
        return self._o[key] if key else dict(self._o)

    def configure(self, **k):
        self._o.update(k)

    config = configure
    cget = actual

    def measure(self, s, *a):
        return int(len(s) * abs(self._o['size']) * 0.8)

    def metrics(self, *a):
        return int(abs(self._o['size']) * 1.6) if a else {'ascent': 12, 'descent': 3, 'linespace': int(abs(self._o['size']) * 1.6), 'fixed': 0}

    def __str__(self):
        o = self._o
        return '%s %s %s%s' % (o['family'], o['size'], o['weight'], ' italic' if o['slant'] == 'italic' else '')


def nametofont(name, root=None):
    return Font()


def families(*a):
    return ('Arial', 'Courier', 'Georgia', 'Helvetica', 'Times', 'Verdana')


names = families
