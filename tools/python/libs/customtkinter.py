# needs: tkinter
"""customtkinter for CodeNext: the modern looking widgets."""
import tkinter as tk
from tkinter import *  # noqa: F401,F403
from tkinter import StringVar, IntVar, DoubleVar, BooleanVar, filedialog  # noqa: F401

_BLUE = '#3B8ED0'


def _old(k):
    out = {}
    for a, b in k.items():
        b = (b[0] if isinstance(b, (tuple, list)) and a.endswith('color') else b)
        a = {'fg_color': 'background', 'text_color': 'foreground', 'bg_color': '', 'hover_color': 'activebackground', 'corner_radius': '', 'border_width': '', 'border_color': '', 'placeholder_text': '', 'number_of_steps': '', 'from_': 'from', 'button_color': '', 'progress_color': '', 'width': 'px', 'height': '', 'placeholder_text_color': '', 'border_spacing': '', 'scaling': ''}.get(a, a)
        if a and not (a == 'background' and b == 'transparent'):
            out[a] = b
    return out


def _wrap(base, **first):
    class W(base):
        def _set(self, opts):
            o = _old(opts)
            px = o.pop('px', None)
            if px and base in (tk.Button, tk.Entry):
                o['width'] = max(4, int(px / 9))
            super()._set({**({} if self._opts else {'themed': True, **first}), **o})
    return W


CTk, CTkToplevel, CTkFrame, CTkLabel = _wrap(tk.Tk, background='#ebebeb'), _wrap(tk.Toplevel, background='#ebebeb'), _wrap(tk.Frame, background='#dbdbdb'), _wrap(tk.Label)
CTkButton, CTkEntry, CTkCheckBox, CTkRadioButton = _wrap(tk.Button, background=_BLUE, foreground='white'), _wrap(tk.Entry), _wrap(tk.Checkbutton), _wrap(tk.Radiobutton)
CTkTextbox, CTkScrollableFrame, CTkCanvas = _wrap(tk.Text), CTkFrame, tk.Canvas


class CTkSlider(_wrap(tk.Scale)):
    def __init__(self, master=None, **k):
        k = {'from_': 0, 'to': 1, 'orient': 'horizontal', 'resolution': 0.01, 'showvalue': 0, **k}
        super().__init__(master, **k)

    def get(self):
        return float(self._v()._value)


class CTkSwitch(CTkCheckBox):
    def get(self):
        return int(self._is())


class CTkProgressBar(tk.ttk.Progressbar):
    def __init__(self, master=None, **k):
        super().__init__(master, maximum=1, value=0.5, length=k.get('width', 200))

    def set(self, v):
        self.configure(value=v)

    def get(self):
        return self._v()


class CTkComboBox(tk.ttk.Combobox):
    def __init__(self, master=None, values=(), command=None, variable=None, **k):
        super().__init__(master, values=list(values), state='readonly', **({'textvariable': variable} if variable else {}))
        if values and not self.get():
            self.set(values[0])
        self._do = command

    def _used(self, v):
        super()._used(v)
        if self._do:
            self._do(v)


CTkOptionMenu = CTkComboBox


class CTkTabview(tk.ttk.Notebook):
    def __init__(self, master=None, **k):
        super().__init__(master)
        self._tabs = {}

    def add(self, name, *a, **k):
        f = self._tabs[name] = tk.Frame(self)
        super().add(f, text=name)
        return f

    def tab(self, name, *a, **k):
        return self._tabs[name]


class CTkFont(tk.font.Font):
    pass


def set_appearance_mode(m):
    pass


set_default_color_theme = set_widget_scaling = set_window_scaling = set_appearance_mode


def get_appearance_mode():
    return 'Light'
