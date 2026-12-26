"""Turns the engine's fast functions (those marked @njit) into C++, so that the same source runs in a browser.

numba works out the type of every variable; this only rewrites the syntax. `array.h` holds what the arrays can do.
"""

import ast
import inspect
import textwrap

import numpy as np
from numba.core import types

CALLS = {"exp": "exp", "log": "log", "sqrt": "sqrt", "log1p": "log1p", "expm1": "expm1", "log10": "log10"}


def ctype(kind):
    if isinstance(kind, types.Array):
        return f"Arr<{ctype(kind.dtype)}, {kind.ndim}>"
    if isinstance(kind, types.Boolean):
        return "bool"
    if isinstance(kind, types.Integer):
        return "Int"
    if isinstance(kind, types.Float):
        return "double"
    raise TypeError(f"no C++ type for {kind}")


def merged(kinds):
    """One type for a variable that numba keeps as several: a float if any of them is."""
    names = {ctype(k) for k in kinds}
    if len(names) == 1:
        return names.pop()
    if names <= {"Int", "double", "bool"}:
        return "double" if "double" in names else "Int"
    raise TypeError(f"one variable, several types: {names}")


class Function(ast.NodeVisitor):
    def __init__(self, function, overload, known):
        self.function, self.known, self.name = function, known, function.__name__
        self.tree = ast.parse(textwrap.dedent(inspect.getsource(function.py_func))).body[0]
        self.world = function.py_func.__globals__
        kinds = {}
        for name, kind in overload.type_annotation.typemap.items():
            if name.startswith("$") or name.startswith("arg."):
                continue
            kinds.setdefault(name.split(".")[0], []).append(kind)
        self.args = [a.arg for a in self.tree.args.args]
        given = overload.signature.args
        self.types = {}
        for name, some in kinds.items():
            some = [k for k in some if not isinstance(k, (types.NoneType, types.Omitted))]
            try:
                self.types[name] = merged(some)
            except TypeError:
                self.types[name] = None          # a tuple or a loop's own list; an error only if it is needed
        for name, kind in zip(self.args, given):
            self.types[name] = "double" if isinstance(kind, types.Omitted) else ctype(kind)
        back = overload.signature.return_type
        self.back = [ctype(k) for k in back] if isinstance(back, types.BaseTuple) else [] if isinstance(back, types.NoneType) else [ctype(back)]
        self.count, self.constants = 0, {}

    # Expressions
    def kind(self, node):
        """'array', 'Int' or 'double', as far as the syntax needs it."""
        if isinstance(node, ast.Name):
            t = self.types.get(node.id) if node.id in self.types else None
            if t is None and node.id in self.world:
                v = self.world[node.id]
                return "array" if isinstance(v, np.ndarray) else "Int" if isinstance(v, int) else "double"
            return "array" if t and t.startswith("Arr") else t
        if isinstance(node, ast.Constant):
            return "Int" if isinstance(node.value, int) else "double"
        if isinstance(node, ast.Subscript):
            if isinstance(node.value, ast.Attribute):
                return "Int"
            if isinstance(node.value, ast.Name) and isinstance(self.world.get(node.value.id), tuple):
                return "double"
            index = node.slice.elts if isinstance(node.slice, ast.Tuple) else [node.slice]
            if any(isinstance(i, ast.Slice) or self.kind(i) == "array" for i in index) or len(index) < self.dims(node.value):
                return "array"
            return self.element(node.value)
        if isinstance(node, ast.BinOp):
            a, b = self.kind(node.left), self.kind(node.right)
            return "array" if "array" in (a, b) else "double" if isinstance(node.op, (ast.Div, ast.Pow)) and not (a == b == "Int" and isinstance(node.op, ast.Pow)) else "Int" if a == b == "Int" else "double"
        if isinstance(node, ast.UnaryOp):
            return self.kind(node.operand)
        if isinstance(node, ast.IfExp):
            a, b = self.kind(node.body), self.kind(node.orelse)
            return a if a == b else "double"
        if isinstance(node, ast.Call):
            f = node.func
            if isinstance(f, ast.Attribute):
                if f.attr in ("copy", "zeros", "ones", "full", "array") or f.attr == "exp" and self.kind(node.args[0]) == "array":
                    return "array"
                return "double"
            return "Int" if f.id in ("int", "len") else "Int" if f.id in ("min", "max") and all(self.kind(a) == "Int" for a in node.args) else "double"
        return "bool"

    def full(self, node):
        """The C++ type of an array expression."""
        if isinstance(node, ast.Name):
            v = self.world.get(node.id)
            return self.types.get(node.id) or f"Arr<{'Int' if v.dtype.kind == 'i' else 'double'}, {v.ndim}>"
        if isinstance(node, ast.Subscript):
            inner, index = self.full(node.value), node.slice.elts if isinstance(node.slice, ast.Tuple) else [node.slice]
            n = int(inner[-2]) - sum(not isinstance(i, ast.Slice) and self.kind(i) != "array" for i in index)
            return f"{inner[:-2]}{n}>"
        return "Arr<double, 1>"

    def dims(self, node):
        return int(self.full(node)[-2])

    def element(self, node):
        return "Int" if "Int" in self.full(node) else "double"

    def x(self, node):
        return getattr(self, "x_" + type(node).__name__)(node)

    def x_Constant(self, node):
        if isinstance(node.value, bool):
            return "true" if node.value else "false"
        return repr(node.value)

    def x_Name(self, node):
        if node.id in self.types and self.types[node.id]:
            return f"v_{node.id}"
        value = self.world[node.id]
        if isinstance(value, np.ndarray):
            self.constants[node.id] = value
            return f"C_{node.id}"
        return f"({value!r})"

    def x_UnaryOp(self, node):
        return f"({'!' if isinstance(node.op, ast.Not) else '-' if isinstance(node.op, ast.USub) else '+'}{self.x(node.operand)})"

    def x_BinOp(self, node):
        a, b = self.x(node.left), self.x(node.right)
        if isinstance(node.op, ast.Pow):
            if isinstance(node.right, ast.Constant) and node.right.value in (2, 3, 4):
                self.count += 1
                n = f"q{self.count}"
                return f"([&](double {n}) {{ return {' * '.join([n] * node.right.value) if node.right.value < 4 else f'({n} * {n}) * ({n} * {n})'}; }}({a}))"
            return f"pow({a}, {b})"
        if isinstance(node.op, ast.FloorDiv):
            return f"({a} / {b})"
        if isinstance(node.op, ast.Div) and self.kind(node.left) != "array":
            a = f"(double)({a})"
        sign = {ast.Add: "+", ast.Sub: "-", ast.Mult: "*", ast.Div: "/"}[type(node.op)]
        return f"({a} {sign} {b})"

    def x_BoolOp(self, node):
        return "(" + (" && " if isinstance(node.op, ast.And) else " || ").join(self.x(v) for v in node.values) + ")"

    def x_Compare(self, node):
        signs = {ast.Lt: "<", ast.LtE: "<=", ast.Gt: ">", ast.GtE: ">=", ast.Eq: "==", ast.NotEq: "!="}
        parts, left = [], node.left
        for op, right in zip(node.ops, node.comparators):
            parts.append(f"{self.x(left)} {signs[type(op)]} {self.x(right)}")
            left = right
        return "(" + " && ".join(parts) + ")"

    def x_IfExp(self, node):
        a, b = self.x(node.body), self.x(node.orelse)
        if self.kind(node) == "double":
            a, b = f"(double)({a})", f"(double)({b})"
        return f"({self.x(node.test)} ? {a} : {b})"

    def index(self, i):
        if isinstance(i, ast.Slice):
            if i.upper is None:
                return f"Cut{{{self.x(i.lower) if i.lower else 0}, 0, true}}"
            return f"Cut{{{self.x(i.lower) if i.lower else 0}, {self.x(i.upper)}, false}}"
        return f"(Int)({self.x(i)})"

    def x_Subscript(self, node):
        if isinstance(node.value, ast.Attribute) and node.value.attr == "shape":
            return f"{self.x(node.value.value)}.n[{node.slice.value}]"
        if isinstance(node.value, ast.Name) and isinstance(self.world.get(node.value.id), tuple):
            return repr(self.world[node.value.id][node.slice.value])
        whole, index = self.x(node.value), node.slice.elts if isinstance(node.slice, ast.Tuple) else [node.slice]
        if len(index) == 1 and not isinstance(index[0], ast.Slice) and self.kind(index[0]) == "array":
            return f"rows({whole}, {self.x(index[0])})"
        return f"{'cut' if self.kind(node) == 'array' else 'at'}({whole}, {', '.join(self.index(i) for i in index)})"

    def x_Call(self, node):
        f, args = node.func, node.args
        if isinstance(f, ast.Attribute):
            if isinstance(f.value, ast.Name) and f.value.id in ("np", "math"):
                if f.attr in ("zeros", "ones", "full"):
                    shape = args[0].elts if isinstance(args[0], ast.Tuple) else [args[0]]
                    whole = any(k.arg == "dtype" for k in node.keywords)
                    value = self.x(args[1]) if f.attr == "full" else "1" if f.attr == "ones" else "0"
                    t = "Int" if whole else "double"
                    return f"filled<{t}, {len(shape)}>({value}, {{{', '.join(self.x(s) for s in shape)}}})"
                if f.attr == "array":
                    return f"listed({', '.join(self.x(e) for e in args[0].elts)})"
                return f"{CALLS[f.attr]}({self.x(args[0])})"
            return f"{ {'copy': 'copy', 'sum': 'sum'}[f.attr]}({self.x(f.value)})"
        inner = [self.x(a) for a in args]
        if f.id in ("min", "max"):
            out = f"{'least_of' if f.id == 'min' else 'most_of'}({', '.join(inner)})"
            return f"(Int){out}" if self.kind(node) == "Int" else out
        if f.id == "abs":
            return f"fabs({inner[0]})"
        if f.id == "int":
            return f"(Int)({inner[0]})"
        if f.id == "len":
            return f"{inner[0]}.n[0]"
        target = self.world[f.id]
        assert target in self.known, f.id
        missing = target.py_func.__defaults__ or ()
        wanted = len(inspect.signature(target.py_func).parameters)
        inner += [repr(v) for v in missing[len(missing) - (wanted - len(inner)):]] if wanted > len(inner) else []
        return f"f_{f.id}({', '.join(inner)})"

    # Statements
    def body(self, nodes, deep):
        return "".join(self.s(n, "  " * deep, deep) for n in nodes)

    def s(self, node, pad, deep):
        if isinstance(node, ast.Expr):
            return "" if isinstance(node.value, ast.Constant) else f"{pad}{self.x(node.value)};\n"
        if isinstance(node, (ast.Break, ast.Continue)):
            return f"{pad}{'break' if isinstance(node, ast.Break) else 'continue'};\n"
        if isinstance(node, ast.If):
            out = f"{pad}if ({self.x(node.test)}) {{\n{self.body(node.body, deep + 1)}{pad}}}"
            return out + (f" else {{\n{self.body(node.orelse, deep + 1)}{pad}}}\n" if node.orelse else "\n")
        if isinstance(node, ast.While):
            return f"{pad}while ({self.x(node.test)}) {{\n{self.body(node.body, deep + 1)}{pad}}}\n"
        if isinstance(node, ast.For):
            self.count += 1
            i, var = f"i{self.count}", self.x(node.target) if self.types.get(node.target.id) else None
            if isinstance(node.iter, ast.Tuple):
                return (f"{pad}{{ const Int of_{i}[] = {{{', '.join('(Int)' + self.x(e) for e in node.iter.elts)}}};\n"
                        f"{pad}for (Int {i} : of_{i}) {{ {var} = {i};\n{self.body(node.body, deep + 1)}{pad}}} }}\n")
            a = [self.x(v) for v in node.iter.args]
            start, stop, step = ("0", a[0], "1") if len(a) == 1 else (a[0], a[1], a[2] if len(a) > 2 else "1")
            sign = ">" if step.startswith("(-") else "<"
            self.count += 1
            end = f"i{self.count}"
            return (f"{pad}for (Int {i} = {start}, {end} = {stop}; {i} {sign} {end}; {i} += {step}) {{ {f'{var} = {i};' if var else ''}\n"
                    f"{self.body(node.body, deep + 1)}{pad}}}\n")
        if isinstance(node, ast.Return):
            if node.value is None:
                return f"{pad}return;\n"
            if isinstance(node.value, ast.Tuple):
                return f"{pad}return {{{', '.join(self.x(e) for e in node.value.elts)}}};\n"
            return f"{pad}return {self.x(node.value)};\n"
        if isinstance(node, ast.AugAssign):
            sign = {ast.Add: "+", ast.Sub: "-", ast.Mult: "*", ast.Div: "/"}[type(node.op)]
            if isinstance(node.target, ast.Subscript) and not isinstance(node.target.slice, ast.Tuple) and self.kind(node.target.slice) == "array":
                assert sign == "*"
                return f"{pad}scale({self.x(node.target.value)}, {self.x(node.target.slice)}, {self.x(node.value)});\n"
            if self.kind(node.target) == "array":
                return f"{pad}put({self.x(node.target)}, {self.x(node.target)} {sign} {self.x(node.value)});\n"
            return f"{pad}{self.x(node.target)} {sign}= {self.x(node.value)};\n"
        if isinstance(node, ast.Assign):
            target, value = node.targets[0], node.value
            assert len(node.targets) == 1
            if not isinstance(target, ast.Tuple):
                return f"{pad}{self.store(target, self.x(value), value)}\n"
            targets = target.elts
            self.count += 1
            n = f"t{self.count}"
            if isinstance(value, ast.Tuple):              # work all of them out before any is stored
                held = " ".join(f"auto {n}_{k} = {self.x(v)};" for k, v in enumerate(value.elts))
                kept = " ".join(self.store(t, f"{n}_{k}", v) for k, (t, v) in enumerate(zip(targets, value.elts)))
                return f"{pad}{{ {held} {kept} }}\n"
            if isinstance(value, ast.Attribute) and value.attr == "shape":
                return pad + " ".join(f"{self.x(t)} = {self.x(value.value)}.n[{k}];" for k, t in enumerate(targets)) + "\n"
            if isinstance(value, ast.IfExp):              # (a, b) if this else (c, d)
                split = [ast.IfExp(value.test, a, b) for a, b in zip(value.body.elts, value.orelse.elts)]
                return self.s(ast.Assign([target], ast.Tuple(split)), pad, deep)
            if self.kind(value) == "array":               # a row taken apart
                kept = " ".join(f"{self.x(t)} = at({n}, {k});" for k, t in enumerate(targets) if t.id != "_")
                return f"{pad}{{ auto {n} = {self.x(value)}; {kept} }}\n"
            kept = " ".join(self.store(t, f"{n}.r{k}", None) for k, t in enumerate(targets))
            return f"{pad}{{ auto {n} = {self.x(value)}; {kept} }}\n"
        raise TypeError(ast.dump(node))

    def store(self, target, text, value):
        if isinstance(target, ast.Subscript) and self.kind(target) == "array":
            return f"put({self.x(target)}, {text});"
        return f"{self.x(target)} = {text};"

    def result(self):
        return "void" if not self.back else self.back[0] if len(self.back) == 1 else f"R_{self.name}"

    def head(self):
        back = f"struct R_{self.name} {{ {' '.join(f'{t} r{k};' for k, t in enumerate(self.back))} }};\n" if len(self.back) > 1 else ""
        args = ", ".join(f"{self.types[a]} v_{a}" for a in self.args)
        return back + f"static {self.result()} f_{self.name}({args})"

    def code(self):
        own = {t.id for n in ast.walk(self.tree) for t in ast.walk(n) if isinstance(t, ast.Name) and isinstance(t.ctx, ast.Store)} - set(self.args)
        text = self.body(self.tree.body, 1)
        variables = "".join(f"  {self.types[v]} v_{v}{'' if self.types[v].startswith('Arr') else ' = 0'};\n" for v in sorted(own) if self.types.get(v))
        return f"{self.head()} {{\n{variables}{text}}}\n\n"

    def door(self):
        """The way in from Python: one list of whole numbers with all arguments, and room for what comes back."""
        read = []
        for a in self.args:
            t = self.types[a]
            read.append(f"  {t} v_{a} = given<{t[4:-1]}>(w);" if t.startswith("Arr") else f"  {t} v_{a} = *(double *)w++;")
        call = f"f_{self.name}({', '.join('v_' + a for a in self.args)})"
        names = [f"r.r{k}" for k in range(len(self.back))] if len(self.back) > 1 else ["r"]
        write = "".join(f"  give(o, {n});\n" if t.startswith("Arr") else f"  *(double *)o++ = {n};\n" for n, t in zip(names, self.back))
        return (f"extern \"C\" __attribute__((visibility(\"default\"))) void {self.name}(Int *w, Int *o) {{\n" + "\n".join(read)
                + f"\n  {'auto r = ' if self.back else ''}{call};\n{write}}}\n\n")


def translate(functions, doors):
    """C++ for these compiled functions, callees first, and what Python must know to call those in `doors`."""
    known, code, constants, menu = [], "", {}, {}
    for f in functions:
        known.append(f)
        one = Function(f, list(f.overloads.values())[0], known)
        code += one.code()
        if f.__name__ in doors:
            code += one.door()
            menu[f.__name__] = {"args": [one.types[a] for a in one.args], "back": one.back, "many": len(one.back) > 1,
                                "defaults": list(f.py_func.__defaults__ or ())}
        constants |= one.constants
    held = ""
    for name, value in constants.items():
        t = "Int" if value.dtype.kind == "i" else "double"
        held += (f"static {t} D_{name}[] = {{{', '.join(repr(v.item()) for v in value.ravel())}}};\n"
                 f"static Arr<{t}, 1> make_{name}() {{ Arr<{t}, 1> a; a.p = D_{name}; a.n[0] = {len(value)}; a.s[0] = 1; return a; }}\n"
                 f"#define C_{name} make_{name}()\n")
    return '#include "array.h"\n\n' + held + "\n" + code + 'extern "C" __attribute__((visibility("default"))) void let_go(Int held) { Int *h = (Int *)(unsigned long)held; if (h && !--*h) free(h); }\n', menu
