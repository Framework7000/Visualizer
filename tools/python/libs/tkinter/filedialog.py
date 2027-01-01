from gn_engine import gn_input


def askopenfilename(**k):
    return gn_input('Name of the file to open: ')


def asksaveasfilename(**k):
    return gn_input('Name for the file: ')


def askopenfile(mode='r', **k):
    return open(askopenfilename(), mode)


def asksaveasfile(mode='w', **k):
    return open(asksaveasfilename(), mode)


def askdirectory(**k):
    return '.'


def askopenfilenames(**k):
    return (askopenfilename(),)
