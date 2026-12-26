"""Makes what the page needs to run the engine itself: the engine's own source, and its fast functions compiled.

  python browser/build.py            for the browser, into viewer/engine/ (fetches Pyodide and numpy the first time)
  python browser/build.py here DIR   for this computer, to check that both give the same numbers
"""

import hashlib
import io
import json
import os
import subprocess
import sys
import tarfile
import tempfile
import urllib.request
import zipfile
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
os.environ["NUMBA_CACHE_DIR"] = tempfile.mkdtemp()      # types are only known for what is compiled now
sys.path[:0] = [str(ROOT), str(ROOT / "browser")]

import yaml  # noqa: E402
from translate import translate  # noqa: E402

from planetengine import planet  # noqa: E402
from planetengine.engine import Simulation  # noqa: E402
from planetengine.life import ecology  # noqa: E402
from planetengine.modules import climate  # noqa: E402

# Python itself and numpy, compiled for browsers by their own makers. The two must be of the same generation (2026_0).
PYODIDE = ("https://registry.npmjs.org/pyodide/-/pyodide-314.0.7.tgz",
           "66b7949e5a0cba2250b586d7e368bf12fb482800748d182c4618254b685ffaa0")
NUMPY = ("https://files.pythonhosted.org/packages/17/b2/61f2d05541958d904dd53fc991ad5f40211958b96a78fd79ecc5f3b18d3f/"
         "numpy-2.6.0rc1-cp314-cp314-pyemscripten_2026_0_wasm32.whl",
         "e716de8a724cf127b8a0accf200d13cc1f985021dfa99894085ea60c16755da8")
RUNTIME = {"pyodide.mjs": "pyodide.mjs", "pyodide.asm.mjs": "pyodide.asm.mjs", "pyodide.asm.wasm": "pyodide.asm.wasm",
           "pyodide-lock.json": "pyodide-lock.json"}
UNUSED = ("tests/", "typing/", "f2py/", "random/", "fft/", "polynomial/", "ma/", "testing/", "_pyinstaller/", "ctypeslib/", "char/",
          "rec/", "strings/", "core/")
IDLE = ("pydoc_data/", "xmlrpc/", "wsgiref/", "curses/", "ensurepip/", "venv/", "idlelib/", "turtle", "tkinter/", "unittest/",
        "_pyrepl/", "dbm/", "multiprocessing/", "http/", "xml/")     # parts of Python that nothing here asks for
DOORS = ("facts_of", "rates", "solve", "balance", "through_swings")


def source(folder):
    """Runs a short history so that numba meets every fast function, then writes them as C++."""
    spec = yaml.safe_load((ROOT / "worlds/earth.yaml").read_text())
    spec["planet"]["simulation"]["duration_years"] = 1e8
    spec["planet"]["orbit"]["eccentricity"] = 0.2
    Simulation(planet.build(spec, 4)).run()
    code, menu = translate([f for module in (climate, ecology) for f in vars(module).values()
                            if hasattr(f, "overloads") and f.overloads], DOORS)
    (folder / "fast.cpp").write_text(code)
    (folder / "fast.json").write_text(json.dumps(menu))
    return folder / "fast.cpp"


def compiled(cpp, out, browser):
    common = ["-std=c++17", "-O3", "-fno-exceptions", "-fno-rtti", "-nostdlib", "-fPIC", "-fno-math-errno", "-w", "-fvisibility=hidden",
              f"-I{ROOT / 'browser'}"]
    if not browser:
        subprocess.run(["g++", *common, "-shared", cpp, "-o", out, "-lm", "-lc"], check=True)
        return
    part = cpp.with_suffix(".o")
    subprocess.run(["clang++", "--target=wasm32-unknown-emscripten", *common, "-c", cpp, "-o", part], check=True)
    subprocess.run(["wasm-ld", "-shared", "--experimental-pic", "--allow-undefined", "--no-entry", part, "-o", out], check=True)


def fetched(url, promised):
    """A file from the internet, kept between builds, and only if it is exactly the one this was made with."""
    kept = Path(tempfile.gettempdir()) / "planet-engine-parts" / url.rsplit("/", 1)[1]
    if not kept.exists():
        kept.parent.mkdir(exist_ok=True)
        with urllib.request.urlopen(url) as answer:
            kept.write_bytes(answer.read())
    data = kept.read_bytes()
    if hashlib.sha256(data).hexdigest() != promised:
        raise SystemExit(f"{kept} is not the expected file")
    return data


def lines(path, texts):
    """Source files as a list with one [name, text, checksum] to a line, so that anyone can read what the page is given."""
    rows = (json.dumps([name, data.decode(), zlib.crc32(data)], ensure_ascii=False) for name, data in texts.items())
    path.write_text("[\n" + ",\n".join(rows) + "\n]\n")


def packed(folder, fast):
    """numpy, the engine and its compiled functions: sources as text, compiled parts as the WebAssembly they are."""
    texts, compiled_parts = {}, {"fast.so": (fast / "fast.wasm").read_bytes()}
    wheel = zipfile.ZipFile(io.BytesIO(fetched(*NUMPY)))
    for name in wheel.namelist():
        inner = name.removeprefix("numpy/")
        if name.startswith("numpy/") and not inner.startswith(UNUSED) and "/tests/" not in name:
            if name.endswith(".py"):
                texts[name] = wheel.read(name)
            elif name.endswith(".so"):
                compiled_parts[name] = wheel.read(name)
        if "dist-info/licenses/LICENSE.txt" in name:
            (folder / "NUMPY-LICENSE.txt").write_bytes(wheel.read(name))
    lines(folder / "numpy.json", texts)
    lines(folder / "engine.json", {str(path.relative_to(ROOT)): path.read_bytes() for path in sorted((ROOT / "planetengine").rglob("*.py"))}
          | {"numba.py": (ROOT / "browser/python/numba.py").read_bytes(), "yaml.py": b"", "fast.json": (fast / "fast.json").read_bytes()})
    menu = {}
    for name, data in compiled_parts.items():
        menu[name] = f"{Path(name).name.split('.')[0].strip('_')}.wasm"
        (folder / menu[name]).write_bytes(data)
    if len(set(menu.values())) != len(menu):
        raise SystemExit("two compiled parts have the same name")
    (folder / "compiled.json").write_text(json.dumps(menu, indent=1) + "\n")


def main():
    if sys.argv[1:2] == ["here"]:
        folder = Path(sys.argv[2])
        folder.mkdir(parents=True, exist_ok=True)
        compiled(source(folder), folder / "fast.so", False)
        (folder / "numba.py").write_text((ROOT / "browser/python/numba.py").read_text())
        return
    folder = ROOT / "viewer/engine"
    folder.mkdir(exist_ok=True)
    for old in folder.iterdir():
        old.unlink()
    with tempfile.TemporaryDirectory() as scratch:
        fast = Path(scratch)
        compiled(source(fast), fast / "fast.wasm", True)
        packed(folder, fast)
    with tarfile.open(fileobj=io.BytesIO(fetched(*PYODIDE))) as box:
        for name, ours in RUNTIME.items():
            (folder / ours).write_bytes(box.extractfile(f"package/{name}").read())
        library = zipfile.ZipFile(io.BytesIO(box.extractfile("package/python_stdlib.zip").read()))
        lines(folder / "python.json", {n: library.read(n) for n in library.namelist() if n.endswith(".py") and not n.startswith(IDLE)})
    print("written:", ", ".join(f"{p.name} {p.stat().st_size // 1000} kB" for p in sorted(folder.iterdir())))


if __name__ == "__main__":
    main()
