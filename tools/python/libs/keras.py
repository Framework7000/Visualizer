# needs: tensorflow
"""Keras by itself: the same as tensorflow.keras."""
import tensorflow as _tf
from tensorflow._keras import PARTS as _P, install as _i
globals().update(_P)
__version__ = '3.6.0'
__path__ = []
_i('keras')
ops = _tf
