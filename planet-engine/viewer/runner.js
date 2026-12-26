// Runs the engine itself, in the background, for a planet that the visitor set up. It is the same Python source that
// made the other tabs. A run repeats exactly in any browser; the tabs were made on another kind of computer, whose last
// decimals differ, so chance falls differently there.
import { loadPyodide } from './engine/pyodide.mjs';

const say = (kind, more) => postMessage({ kind, ...more });

const HERE = new URL('./engine/', import.meta.url).href;
const load = async (name) => {
  const answer = await fetch(HERE + name);
  if (!answer.ok) throw new Error(`${name} could not be loaded`);
  return answer;
};

// Python looks for its own library in a zip file, so the sources are put in one here, uncompressed.
function zip(rows) {
  const parts = [], index = [], text = new TextEncoder();
  let at = 0;
  const head = (signature, size) => { const h = new DataView(new ArrayBuffer(size)); h.setUint32(0, signature, true); return h; };
  for (const [name, source, sum] of rows) {
    const n = text.encode(name), data = text.encode(source), local = head(0x04034b50, 30), entry = head(0x02014b50, 46);
    // version, checksum, both sizes and the length of the name stand in the same order in both headers
    for (const [h, o] of [[local, 4], [entry, 6]]) {
      h.setUint16(o, 20, true); h.setUint16(o + 2, 0x800, true); h.setUint16(o + 8, 0x21, true); h.setUint32(o + 10, sum, true);
      h.setUint32(o + 14, data.length, true); h.setUint32(o + 18, data.length, true); h.setUint16(o + 22, n.length, true);
    }
    entry.setUint32(42, at, true);
    parts.push(local, n, data); index.push(entry, n);
    at += 30 + n.length + data.length;
  }
  const end = head(0x06054b50, 22), length = index.reduce((sum, p) => sum + p.byteLength, 0);
  end.setUint16(8, rows.length, true); end.setUint16(10, rows.length, true); end.setUint32(12, length, true); end.setUint32(16, at, true);
  return new Blob([...parts, ...index, end]);
}

let python = null;
async function ready() {
  if (python) return python;
  const names = ['python.json', 'numpy.json', 'engine.json'], menu = Object.entries(await (await load('compiled.json')).json());
  let got = 0;
  const one = async (work) => { const found = await work; say('loading', { share: 0.7 * ++got / (names.length + menu.length) }); return found; };
  const [[library, ...sources], compiled] = await Promise.all([
    Promise.all(names.map((n) => one(load(n).then((a) => a.json())))),
    Promise.all(menu.map(([, file]) => one(load(file).then((a) => a.arrayBuffer())))),
  ]);
  const shelf = URL.createObjectURL(zip(library));
  const p = await loadPyodide({ indexURL: HERE, stdLibURL: shelf });
  URL.revokeObjectURL(shelf);
  say('loading', { share: 0.9 });
  const put = (name, data) => { const path = `/planet/${name}`; p.FS.mkdirTree(path.slice(0, path.lastIndexOf('/'))); p.FS.writeFile(path, data); };
  for (const [name, text] of sources.flat()) put(name, text);
  menu.forEach(([name], i) => put(name, new Uint8Array(compiled[i])));
  p.runPython(`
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
  python = p;
  return p;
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
