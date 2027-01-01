import tkinter as tk

count = 0

def add():
    global count
    count += 1
    label.config(text=f"{count} clicks")

window = tk.Tk()
window.title("Click Counter")

label = tk.Label(window, text="0 clicks", font=("Arial", 28))
label.pack(padx=40, pady=20)

button = tk.Button(window, text="Click me", command=add)
button.pack(pady=20)

window.mainloop()
