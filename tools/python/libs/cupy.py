# needs: numpy
"""cupy for CodeNext: numpy does the work, there is no graphics card here."""
from numpy import *  # noqa
from numpy import random, linalg, fft, ndarray, abs, max, min, sum, round  # noqa
asnumpy = lambda x: x
