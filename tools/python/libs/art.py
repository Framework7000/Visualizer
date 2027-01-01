# needs: pyfiglet
"""art, small: big words made of letters, and a few little pictures."""
import pyfiglet

_PICS = {'coffee': 'c[_]', 'heart': '<3', 'cat': '=^..^=', 'fish': '><(((*>', 'happy': '(^_^)', 'sad': '(T_T)', 'dog': '(o.o)U', 'rose': '@-->--', 'sword': 'o==[]::::::>', 'bear': '(o(I)o)'}


def text2art(text, font='standard', **k):
    try:
        return pyfiglet.figlet_format(text, font='standard' if font in ('random', 'rand', 'rnd', 'block', None) else font)
    except pyfiglet.FontNotFound:
        return pyfiglet.figlet_format(text)


def tprint(text, font='standard', **k):
    print(text2art(text, font))


def art(name='happy', number=1, **k):
    return ' '.join([_PICS.get(str(name), _PICS['happy'])] * number)


def aprint(name='happy', number=1, **k):
    print(art(name, number))


randart = lambda: art('cat')
FONT_NAMES, ART_NAMES = ['standard', 'slant', 'banner', 'big'], list(_PICS)
