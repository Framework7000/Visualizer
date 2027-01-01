from gn_engine import gn_input


def askcolor(color=None, **k):
    c = gn_input('Pick a color, like red or #FF8800: ').strip() or 'black'
    return ((0, 0, 0), c)
