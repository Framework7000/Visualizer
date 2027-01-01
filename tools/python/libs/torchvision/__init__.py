# needs: torch sklearn numpy PIL
"""torchvision, practice size: small real handwriting instead of big downloads."""
import sys as _s
import types as _t
import numpy as np
import torch
from torch.utils.data import Dataset

__version__ = '0.20.1'


def _mod(name, **k):
    m = _t.ModuleType('torchvision.' + name)
    m.__dict__.update(k)
    _s.modules['torchvision.' + name] = m
    globals()[name] = m
    return m


def _arr(im):
    return np.asarray(im)


class Compose:
    def __init__(self, ts):
        self.transforms = ts

    def __call__(self, x):
        for t in self.transforms:
            x = t(x)
        return x


class ToTensor:
    def __call__(self, im):
        a = _arr(im).astype(np.float32)
        a = a / 255 if a.max() > 1 else a
        return torch.Tensor(a[None] if a.ndim == 2 else a.transpose(2, 0, 1))


class Normalize:
    def __init__(self, mean, std, inplace=False):
        self.m, self.s = np.asarray(mean, np.float32).reshape(-1, 1, 1), np.asarray(std, np.float32).reshape(-1, 1, 1)

    def __call__(self, t):
        return torch.Tensor((t._d - self.m) / self.s)


class Resize:
    def __init__(self, size, **k):
        self.size = (size, size) if isinstance(size, int) else tuple(size)

    def __call__(self, im):
        if isinstance(im, torch.Tensor):
            y, x = (np.linspace(0, n - 1, m).round().astype(int) for n, m in zip(im._d.shape[-2:], self.size))
            return torch.Tensor(im._d[..., y, :][..., x])
        from PIL import Image
        return (im if hasattr(im, 'resize') and not isinstance(im, np.ndarray) else Image.fromarray(_arr(im).astype('uint8'))).resize(self.size[::-1])


class Lambda:
    def __init__(self, f):
        self.f = f

    def __call__(self, x):
        return self.f(x)


def _maybe(f):
    class R:
        def __init__(self, *a, **k):
            self.p = a[0] if a and isinstance(a[0], float) else 0.5

        def __call__(self, x):
            return f(x) if np.random.rand() < self.p else x
    return R


_flip = lambda x: torch.Tensor(x._d[..., ::-1].copy()) if isinstance(x, torch.Tensor) else x.transpose(0)
_same = lambda x: x
transforms = _mod('transforms', Compose=Compose, ToTensor=ToTensor, Normalize=Normalize, Resize=Resize, Lambda=Lambda, RandomHorizontalFlip=_maybe(_flip), RandomVerticalFlip=_maybe(_same), RandomRotation=_maybe(_same), RandomCrop=_maybe(_same), CenterCrop=_maybe(_same), RandomResizedCrop=Resize, ColorJitter=_maybe(_same), RandomAffine=_maybe(_same), Grayscale=_maybe(_same), ToPILImage=lambda: (lambda t: __import__('PIL.Image', fromlist=['x']).fromarray((t._d.squeeze() * 255).astype('uint8'))), ConvertImageDtype=_maybe(_same), PILToTensor=ToTensor)
_told = set()


class _Digits(Dataset):
    what, names, shape = 'MNIST', [str(i) for i in range(10)], (28, 28)

    def __init__(self, root='data', train=True, transform=None, target_transform=None, download=False, **k):
        from sklearn.datasets import load_digits
        d = load_digits()
        if self.what not in _told:
            _told.add(self.what)
            print('(practice data: %s small real handwritten digits stand in for %s)' % ('900' if len(self.shape) == 3 else '1,797', self.what))
        a = np.kron(d.images, np.ones((3, 3)))[:, 1:, 1:]
        a = np.pad(a, ((0, 0), (2, 3), (2, 3)))
        a = (a / 16 * 255).astype(np.uint8)
        if len(self.shape) == 3:
            a = np.pad(a, ((0, 0), (2, 2), (2, 2)))
            a = np.stack([a, np.roll(a, 1, 1), a // 2], -1)
        cut = 1437
        few = slice(700) if len(self.shape) == 3 else slice(None)  # big pictures: fewer of them, so learning stays quick
        self.a, y = (a[:cut][few], d.target[:cut][few]) if train else (a[cut:][few][:200 if few.stop else None], d.target[cut:][few][:200 if few.stop else None])
        self.transform, self.target_transform, self.classes = transform, target_transform, self.names
        self.data, self.targets = torch.Tensor(self.a) if len(self.shape) == 2 else self.a, torch.Tensor(y.astype(np.int64)) if len(self.shape) == 2 else y.tolist()
        self.y = y

    def __len__(self):
        return len(self.a)

    def __getitem__(self, i):
        from PIL import Image
        x, y = self.a[i], int(self.y[i])
        x = self.transform(x) if self.transform else Image.fromarray(x)
        return x, self.target_transform(y) if self.target_transform else y


def _set(n, names=None, shape=(28, 28)):
    return type(n, (_Digits,), {'what': n, 'names': names or _Digits.names, 'shape': shape})


datasets = _mod('datasets', MNIST=_set('MNIST'), FashionMNIST=_set('FashionMNIST', ['T-shirt/top', 'Trouser', 'Pullover', 'Dress', 'Coat', 'Sandal', 'Shirt', 'Sneaker', 'Bag', 'Ankle boot']), KMNIST=_set('KMNIST'), CIFAR10=_set('CIFAR10', ['plane', 'car', 'bird', 'cat', 'deer', 'dog', 'frog', 'horse', 'ship', 'truck'], (32, 32, 3)))


def _small(name, width=8):
    def make(weights=None, pretrained=False, num_classes=1000, **k):
        nn = torch.nn
        print('(practice size: a small untrained network stands in for %s)' % name)
        m = nn.Sequential()
        m.conv1, m.bn1, m.relu, m.pool = nn.Conv2d(3, width, 3, 2, 1), nn.BatchNorm2d(width), nn.ReLU(), nn.AdaptiveAvgPool2d(1)
        m.flatten, m.fc = nn.Flatten(), nn.Linear(width, num_classes)
        return m
    return make


models = _mod('models', **{n: _small(n) for n in 'resnet18 resnet34 resnet50 vgg16 alexnet mobilenet_v2 mobilenet_v3_small efficientnet_b0 densenet121 googlenet'.split()}, **{n: _t.SimpleNamespace(DEFAULT=None, IMAGENET1K_V1=None) for n in 'ResNet18_Weights ResNet50_Weights VGG16_Weights MobileNet_V2_Weights EfficientNet_B0_Weights'.split()})


def _grid(t, nrow=8, padding=2, normalize=False, **k):
    d = t._d if isinstance(t, torch.Tensor) else np.stack([x._d for x in t])
    d = d[:, None] if d.ndim == 3 else d
    d = d.repeat(3, 1) if d.shape[1] == 1 else d
    if normalize:
        d = (d - d.min()) / (d.max() - d.min() + 1e-9)
    n, c, h, w = d.shape
    rows = -(-n // nrow)
    g = np.zeros((c, rows * (h + padding) + padding, min(n, nrow) * (w + padding) + padding), np.float32)
    for i in range(n):
        y, x = padding + i // nrow * (h + padding), padding + i % nrow * (w + padding)
        g[:, y:y + h, x:x + w] = d[i]
    return torch.Tensor(g)


utils = _mod('utils', make_grid=_grid, save_image=lambda *a, **k: None)
io = _mod('io')
