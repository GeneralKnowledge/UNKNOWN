// Runs the engine itself, in the background, for a planet that the visitor set up. It is the same Python source that
// made the other tabs. A run repeats exactly in any browser; the tabs were made on another kind of computer, whose last
// decimals differ, so chance falls differently there.
import { loadPyodide } from './engine/pyodide.mjs';

const say = (kind, more) => postMessage({ kind, ...more });

async function read(name, share, start) {
  const answer = await fetch(new URL(`./engine/${name}`, import.meta.url));
  if (!answer.ok) throw new Error(`${name} could not be loaded`);
  const size = Number(answer.headers.get('content-length')) || share, reader = answer.body.getReader(), parts = [];
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value); got += value.length;
    say('loading', { share: start + 0.5 * Math.min(1, got / size) });
  }
  const all = new Uint8Array(got);
  let at = 0;
  for (const p of parts) { all.set(p, at); at += p.length; }
  return all;
}

let python = null;
async function ready() {
  if (python) return python;
  const here = new URL('./engine/', import.meta.url).href;
  const list = await (await fetch(`${here}parts.json`)).json();
  const parts = await read('parts.bin', 5.5e6, 0);
  python = await loadPyodide({ indexURL: here, stdLibURL: `${here}python.bin` });
  say('loading', { share: 0.9 });
  for (const [name, start, size] of list) {
    const path = `/planet/${name}`;
    python.FS.mkdirTree(path.slice(0, path.lastIndexOf('/')));
    python.FS.writeFile(path, parts.subarray(start, start + size));
  }
  python.runPython(`
import sys, json
sys.path.insert(0, "/planet")
from planetengine import planet, record
from planetengine.constants import YEAR

def run(spec, tell):
    spec = json.loads(spec)
    end = spec["planet"]["simulation"]["duration_years"]
    shown = [0.0]
    def watch(state, news):
        share = state.time / YEAR / end
        if news or share > shown[0] + 0.004:
            shown[0] = share
            tell(share, news[-1][2] if news else "", len(state.lineages))
    try:
        world = planet.build(spec)
    except planet.PlanetError as problem:
        return json.dumps({"problem": str(problem)})
    return json.dumps({"about": record.about(world), "run": record.full(spec, watch=watch)})
`);
  return python;
}

onmessage = async ({ data }) => {
  try {
    const p = await ready();
    say('running', { share: 0 });
    const run = p.globals.get('run');
    const text = run(JSON.stringify(data), (share, news, species) => say('running', { share, news, species }));
    run.destroy();
    const { problem, ...found } = JSON.parse(text);
    say(problem ? 'refused' : 'done', { problem, ...found });
  } catch (error) { say('failed', { problem: String(error.message || error).trim().split('\n').at(-1) }); }
};
