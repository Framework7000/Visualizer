from gn_engine import gn_input


def askstring(title, prompt, **k):
    return gn_input(str(prompt) + ' ')


def askinteger(title, prompt, **k):
    try:
        return int(gn_input(str(prompt) + ' '))
    except ValueError:
        return None


def askfloat(title, prompt, **k):
    try:
        return float(gn_input(str(prompt) + ' '))
    except ValueError:
        return None
