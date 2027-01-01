"""pyttsx3 for CodeNext: shows what would be said out loud."""


class Engine:
    _gn_hide = True

    def __init__(self):
        self.p = {'rate': 200, 'volume': 1.0, 'voices': [], 'voice': ''}

    def say(self, t, *a):
        print('(says) %s' % t)

    def getProperty(self, k):
        return self.p.get(k)

    def setProperty(self, k, v):
        self.p[k] = v

    def runAndWait(self):
        pass

    stop = runAndWait


def init(*a, **k):
    return Engine()


def speak(t):
    Engine().say(t)
