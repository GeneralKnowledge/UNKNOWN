"""Makes what the page needs to run the engine itself: the engine's own source, and its fast functions compiled.

  python browser/build.py            for the browser, into viewer/engine/
  python browser/build.py here DIR   for this computer, to check that both give the same numbers
"""

import json
import os
import subprocess
import sys
import tempfile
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

DOORS = ("facts_of", "rates", "solve", "balance")


def source(folder):
    """Runs a short history so that numba meets every fast function, then writes them as C++."""
    spec = yaml.safe_load((ROOT / "worlds/earth.yaml").read_text())
    spec["planet"]["simulation"]["duration_years"] = 1e8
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


def main():
    if sys.argv[1:2] == ["here"]:
        folder = Path(sys.argv[2])
        folder.mkdir(parents=True, exist_ok=True)
        compiled(source(folder), folder / "fast.so", False)
        (folder / "numba.py").write_text((ROOT / "browser/python/numba.py").read_text())


if __name__ == "__main__":
    main()
