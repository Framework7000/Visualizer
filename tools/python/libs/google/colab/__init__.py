"""What notebooks from Google Colab ask for. Files come from the Files bar."""
import os, sys, types


def _mod(name, **what):
    m = types.ModuleType('google.colab.' + name)
    m.__dict__.update(what)
    sys.modules[m.__name__] = m
    return m


def _upload(*a, **k):
    out = {}
    for root, _, names in os.walk('/drive'):
        for n in names:
            at = os.path.join(root, n)
            with open(at, 'rb') as f:
                out[os.path.relpath(at, '/drive')] = f.read()
    if not out:
        print('Drop your file in Files first, then run again.')
    for n, d in out.items():
        print('Saving %s to %s' % (n, n))
    return out


def _download(name):
    if not os.path.exists(name):
        raise FileNotFoundError("[Errno 2] No such file or directory: '%s'" % name)
    print('%s is in Files' % os.path.basename(name))


def _mount(where='/content/drive', **k):
    my = os.path.join(where, 'MyDrive')
    os.makedirs(where, exist_ok=True)
    os.makedirs('/drive', exist_ok=True)
    if not os.path.islink(my) and not os.path.exists(my):
        os.symlink('/drive', my)
    print('Mounted at ' + where)


def _show(image, *a, **k):
    import cv2
    import matplotlib.pyplot as plt
    plt.imshow(cv2.cvtColor(image, cv2.COLOR_BGR2RGB) if getattr(image, 'ndim', 2) == 3 else image, cmap='gray')
    plt.axis('off')
    plt.show()


class _Data:
    @staticmethod
    def get(name):
        return os.environ.get(name, 'practice-key')


files = _mod('files', upload=_upload, download=_download, view=lambda n: None)
drive = _mod('drive', mount=_mount, flush_and_unmount=lambda: None)
userdata = _mod('userdata', get=_Data.get)
patches = _mod('patches', cv2_imshow=_show)
output = _mod('output', clear=lambda *a, **k: None, eval_js=lambda *a, **k: None)
auth = _mod('auth', authenticate_user=lambda *a, **k: None)
