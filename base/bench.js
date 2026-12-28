// The speed test, the same in every game. A game lists scenes; each is played for a few
// seconds at full sharpness, then drawn flat out to find what a frame really costs.

// What a list of frame times (ms) says. low is the "1% low": the rate over the slowest hundredth of frames.
export function summary(times) {
  const a = [...times].sort((p, q) => p - q),
    n = a.length;
  if (!n) return null;
  const at = q => +a[Math.min(n - 1, Math.floor(n * q))].toFixed(1),
    mean = l => l.reduce((p, q) => p + q, 0) / l.length;
  return {
    n,
    fps: Math.round(1000 / mean(a)),
    low: Math.round(1000 / mean(a.slice(-Math.max(1, Math.round(n / 100))))),
    p50: at(0.5),
    p95: at(0.95),
    p99: at(0.99),
    max: +a[n - 1].toFixed(1),
  };
}
const median = a => {
  const s = [...a].sort((p, q) => p - q);
  return s.length ? +s[s.length >> 1].toFixed(2) : null;
};

// Graphics card time, where the browser gives it (Chrome and Edge on a computer; never Safari).
class Timer {
  constructor(gl) {
    this.gl = gl;
    this.x = gl.getExtension('EXT_disjoint_timer_query_webgl2');
    this.wait = [];
    this.ms = [];
  }
  begin() {
    if (!this.x || this.wait.length > 8) return;
    this.q = this.gl.createQuery();
    this.gl.beginQuery(this.x.TIME_ELAPSED_EXT, this.q);
  }
  end() {
    if (this.q) {
      this.gl.endQuery(this.x.TIME_ELAPSED_EXT);
      this.wait.push(this.q);
      this.q = null;
    }
  }
  read() {
    const { gl } = this;
    if (!this.x) return;
    const bad = gl.getParameter(this.x.GPU_DISJOINT_EXT);
    while (this.wait.length && gl.getQueryParameter(this.wait[0], gl.QUERY_RESULT_AVAILABLE)) {
      const q = this.wait.shift();
      if (!bad) this.ms.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6);
      gl.deleteQuery(q);
    }
  }
}

const SIZES = [
  ['phone upright', 390, 844, 2],
  ['phone sideways', 844, 390, 2],
  ['laptop', 1366, 768, 1],
  ['full HD', 1920, 1080, 1],
];
export class Bench {
  // scenes: [{ name, set(), each?(seconds) }]. update(dt) and draw(full) are the game's own. keep() returns a function that puts the player back.
  constructor({ stage, scenes, update, draw, keep }) {
    Object.assign(this, { stage, scenes, update, draw, keep });
  }
  get gl() {
    return this.stage.renderer.getContext();
  } // null for a game drawn in 2D
  // Chance is fixed while a scene plays, so that two runs see the same thing.
  async fair(f) {
    const was = Math.random;
    let s = 12345;
    Math.random = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
    try {
      return await f();
    } finally {
      Math.random = was;
    }
  }
  one(dt, t, scene, timer) {
    scene.each?.(t);
    const a = performance.now();
    this.update(dt);
    timer?.begin();
    this.draw(false);
    timer?.end();
    return performance.now() - a;
  }
  finish() {
    if (!this.gl) {
      const c = (this.dot ??= Object.assign(document.createElement('canvas'), {
        width: 1,
        height: 1,
      }).getContext('2d', { willReadFrequently: true }));
      c.drawImage(this.stage.renderer.domElement, 0, 0, 1, 1);
      c.getImageData(0, 0, 1, 1);
      return;
    }
    this.gl.readPixels(0, 0, 1, 1, this.gl.RGBA, this.gl.UNSIGNED_BYTE, (this.px ??= new Uint8Array(4)));
  } // waits until the card is done
  // n frames as fast as they will go
  flat(scene, n) {
    const ms = [];
    for (let i = 0; i < n; i++) {
      const a = performance.now();
      this.one(1 / 60, i / 60, scene);
      this.finish();
      ms.push(performance.now() - a);
    }
    return median(ms.slice(Math.min(3, n >> 1)));
  }
  play(scene, seconds, timer) {
    // at the screen's own pace
    return new Promise(done => {
      const times = [],
        work = [];
      let t = 0,
        skip = 4;
      this.stage.hold = raw => {
        const w = this.one(Math.min(0.05, raw / 1000), t, scene, timer);
        timer.read();
        if (skip-- > 0) return;
        t += raw / 1000;
        times.push(raw);
        work.push(w);
        if (t >= seconds) {
          this.stage.hold = null;
          done({ times, work });
        }
      };
    });
  }
  async run({ seconds = 4, frames = 16, sizes = SIZES, paced = true, only, tell = () => {} } = {}) {
    const { stage } = this,
      info = stage.renderer.info,
      back = this.keep(),
      rows = [],
      list = this.scenes.filter(s => !only || only.includes(s.name));
    info.autoReset = false;
    stage.hold = () => {};
    const rest = () => new Promise(r => setTimeout(r, 30));
    try {
      for (const [i, s] of list.entries())
        await this.fair(async () => {
          tell(`${i + 1} of ${list.length}: ${s.name}`);
          stage.fixed = {};
          await rest();
          s.set();
          await rest();
          const timer = new Timer(this.gl),
            row = { name: s.name },
            first = performance.now();
          this.one(1 / 60, 0, s);
          this.finish();
          row.first = Math.round(performance.now() - first);
          if (paced) {
            const p = await this.play(s, seconds, timer);
            Object.assign(row, summary(p.times), {
              cpu: median(p.work),
              cpuMax: +Math.max(...p.work).toFixed(1),
            });
          } else {
            const w = [];
            for (let k = 0; k < frames; k++) w.push(this.one(1 / 60, k / 60, s));
            row.cpu = median(w);
          }
          await rest();
          timer.read();
          row.gpu = median(timer.ms);
          row.cost = this.flat(s, frames);
          info.reset();
          this.draw(false);
          row.calls = info.render.calls;
          row.triangles = info.render.triangles;
          row.sizes = {};
          for (const [name, w, h, px] of sizes) {
            stage.fixed = { w, h, px };
            s.set();
            row.sizes[name] = this.flat(s, Math.ceil(frames / 2));
            await rest();
          }
          s.end?.();
          rows.push(row);
        });
    } finally {
      stage.fixed = null;
      info.autoReset = true;
      back();
      stage.hold = null;
    }
    const dbg = this.gl.getExtension('WEBGL_debug_renderer_info');
    return (this.last = {
      card: dbg ? this.gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : 'not told',
      screen: `${innerWidth}x${innerHeight}, ${+devicePixelRatio.toFixed(2)} dots a point`,
      start: stage.marks,
      rows,
    });
  }
}

export function words(r) {
  const L = [
    `Card: ${r.card}`,
    `Screen: ${r.screen}`,
    `Start-up: ${Object.entries(r.start)
      .map(([k, v]) => `${k} ${v} ms`)
      .join(', ')}`,
    '',
  ];
  for (const q of r.rows)
    L.push(
      `${q.name}: ${q.fps ?? '-'} fps, 1% low ${q.low ?? '-'}, p50 ${q.p50 ?? '-'} p95 ${q.p95 ?? '-'} p99 ${q.p99 ?? '-'} max ${q.max ?? '-'} ms | processor ${q.cpu} (max ${q.cpuMax ?? '-'}) ms, card ${q.gpu ?? 'not told'} ms, flat out ${q.cost} ms, first frame ${q.first} ms | ${q.calls} calls, ${q.triangles} triangles${Object.entries(
        q.sizes,
      )
        .map(([k, v]) => `, ${k} ${v} ms`)
        .join('')}`,
    );
  return L.join('\n');
}
// Runs it for a person: a line saying where it is, then the results to read and copy.
export async function show(bench, opts) {
  const d = document.createElement('section');
  d.id = 'bench';
  d.setAttribute('role', 'status');
  document.body.append(d);
  d.textContent = 'Speed test';
  let r;
  try {
    r = await bench.run({
      ...opts,
      tell: t => {
        d.textContent = `Speed test, ${t}. Leave it be until it ends.`;
      },
    });
  } catch (e) {
    d.remove();
    throw e;
  }
  const h = document.createElement('h2'),
    tab = document.createElement('table'),
    row = document.createElement('div'),
    copy = document.createElement('button'),
    close = document.createElement('button'),
    raw = document.createElement('textarea'),
    wrap = document.createElement('div');
  h.textContent = 'Speed test';
  const line = (cells, tag) => {
    const tr = document.createElement('tr');
    for (const c of cells) {
      const x = document.createElement(tag);
      x.textContent = c;
      tr.append(x);
    }
    tab.append(tr);
  };
  line(['Scene', 'Frames a second', 'Slowest 1%', 'Longest', 'Cost of a frame'], 'th');
  for (const q of r.rows) line([q.name, q.fps, q.low, `${q.max} ms`, `${q.gpu ?? q.cost} ms`], 'td');
  raw.readOnly = true;
  raw.value = words(r);
  raw.setAttribute('aria-label', 'Full results');
  copy.textContent = 'Copy results';
  close.textContent = 'Close';
  close.className = 'quiet';
  copy.onclick = async () => {
    try {
      await navigator.clipboard.writeText(raw.value);
    } catch {
      raw.select();
      document.execCommand('copy');
    }
    copy.textContent = 'Copied';
  };
  wrap.className = 'wide';
  wrap.append(tab);
  row.className = 'row';
  row.append(copy, close);
  d.textContent = '';
  d.className = 'done';
  d.append(h, wrap, raw, row);
  await new Promise(f => {
    close.onclick = () => {
      d.remove();
      f();
    };
  });
  return r;
}
