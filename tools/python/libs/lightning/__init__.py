# needs: pytorch_lightning
from pytorch_lightning import *  # noqa
import pytorch_lightning as pytorch  # noqa
import sys as _s
_s.modules["lightning.pytorch"] = pytorch
