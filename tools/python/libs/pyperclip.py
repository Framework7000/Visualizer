"""pyperclip for CodeNext: remembers the text inside this program."""
_t = ['']
copy = lambda t: _t.__setitem__(0, str(t))
paste = lambda: _t[0]
