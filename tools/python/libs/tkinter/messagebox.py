from tkinter import _box_ask, _box_say

showinfo, showwarning, showerror = _box_say('info'), _box_say('warning'), _box_say('error')
askyesno, askokcancel, askretrycancel, askyesnocancel, askquestion = _box_ask('yes'), _box_ask('ok'), _box_ask('yes'), _box_ask('yes'), _box_ask('question')
ERROR, INFO, QUESTION, WARNING, OK, YES, NO = 'error', 'info', 'question', 'warning', 'ok', 'yes', 'no'
