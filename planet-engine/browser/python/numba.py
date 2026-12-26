"""Stands in for numba where it cannot run, such as in a browser: @njit hands back the C++ version of a function, made by
`browser/build.py` from the same source, or the plain Python one where there is none."""

import ctypes
import json
import os

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
MENU = json.load(open(os.path.join(HERE, "fast.json"), encoding="utf-8"))
LIBRARY = ctypes.CDLL(os.path.join(HERE, "fast.so"))
WORDS = 256


class Fast:
    def __init__(self, function):
        self.py_func, self.menu = function, MENU[function.__name__]
        self.call = getattr(LIBRARY, function.__name__)
        self.call.argtypes, self.call.restype = [ctypes.c_void_p, ctypes.c_void_p], None
        self.words, self.numbers = np.zeros(WORDS, dtype=np.int64), None
        self.numbers = self.words.view(np.float64)
        self.out = np.zeros(WORDS, dtype=np.int64)

    def __call__(self, *given):
        menu, w, at = self.menu, self.words, 0
        if len(given) < len(menu["args"]):
            given += tuple(menu["defaults"][len(given) - len(menu["args"]):])
        for value, kind in zip(given, menu["args"]):
            if kind[0] == "A":
                assert value.dtype == (np.int64 if "Int" in kind else np.float64) and value.ndim == int(kind[-2]), self.py_func.__name__
                w[at] = value.ctypes.data
                n = value.ndim
                w[at + 1:at + 1 + n] = value.shape
                w[at + 1 + n:at + 1 + 2 * n] = [s // 8 for s in value.strides]
                at += 1 + 2 * n
            else:
                self.numbers[at] = value
                at += 1
        self.call(w.ctypes.data, self.out.ctypes.data)
        back, at = [], 0
        for kind in menu["back"]:
            if kind[0] == "A":
                held, address, n = int(self.out[at]), int(self.out[at + 1]), int(kind[-2])
                shape = tuple(int(x) for x in self.out[at + 2:at + 2 + n])
                steps = tuple(8 * int(x) for x in self.out[at + 2 + n:at + 2 + 2 * n])
                size = int(np.prod(shape)) * 8
                block = (ctypes.c_char * size).from_address(address) if size else b""
                back.append(np.ndarray(shape, np.int64 if "Int" in kind else np.float64, block, strides=steps).copy())
                if held:
                    LIBRARY.let_go(ctypes.c_longlong(held))
                at += 2 + 2 * n
            else:
                back.append(int(self.out[at:at + 1].view(np.float64)[0]) if kind == "Int" else float(self.out[at:at + 1].view(np.float64)[0]))
                at += 1
        return tuple(back) if menu["many"] else back[0] if back else None


def njit(*_, **__):
    return lambda function: Fast(function) if function.__name__ in MENU else function
