class Accelerator:
    device = 'cpu'
    is_main_process = True

    def __init__(self, *a, **k):
        pass

    prepare = lambda self, *a: a if len(a) > 1 else a[0]
    backward = lambda self, loss: loss.backward()
    print = staticmethod(print)
