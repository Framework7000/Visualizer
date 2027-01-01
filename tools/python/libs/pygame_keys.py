"""Names of keys: what the browser calls them -> what pygame calls them."""
NAMES = {'Backspace': ('BACKSPACE', 8), 'Tab': ('TAB', 9), 'Enter': ('RETURN', 13), 'Escape': ('ESCAPE', 27), ' ': ('SPACE', 32), 'Delete': ('DELETE', 127), 'ArrowRight': ('RIGHT', 1073741903), 'ArrowLeft': ('LEFT', 1073741904), 'ArrowDown': ('DOWN', 1073741905), 'ArrowUp': ('UP', 1073741906), 'Control': ('LCTRL', 1073742048), 'Shift': ('LSHIFT', 1073742049), 'Alt': ('LALT', 1073742050), 'Home': ('HOME', 1073741898), 'End': ('END', 1073741901), 'PageUp': ('PAGEUP', 1073741899), 'PageDown': ('PAGEDOWN', 1073741902), 'CapsLock': ('CAPSLOCK', 1073741881), 'Meta': ('LMETA', 1073742051)}
for _c in 'abcdefghijklmnopqrstuvwxyz0123456789':
    NAMES[_c] = (_c, ord(_c))
for _c, _n in {',': 'COMMA', '.': 'PERIOD', '/': 'SLASH', '-': 'MINUS', '=': 'EQUALS', ';': 'SEMICOLON', "'": 'QUOTE', '[': 'LEFTBRACKET', ']': 'RIGHTBRACKET', '\\': 'BACKSLASH', '`': 'BACKQUOTE', '+': 'PLUS', '*': 'ASTERISK'}.items():
    NAMES[_c] = (_n, ord(_c))
for _i in range(1, 13):
    NAMES['F%d' % _i] = ('F%d' % _i, 1073741881 + _i)
