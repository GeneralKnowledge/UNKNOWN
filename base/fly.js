// Flying over the land, to see how it lies and to get somewhere quickly. It is a way of looking, not part of a game: nothing is met or
// hurt up there. The left thumb goes over the ground, the look turns, and two buttons change the height; higher up everything goes faster.
// Give stage.rise() the height each frame, and names to signs() for what lies below.
const $ = (tag, more = {}) => Object.assign(document.createElement(tag), more),
  size = m => (m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(m < 10000 ? 1 : 0)} km`);
export class Flight {
  // st: { x, y, z, yaw, pitch }, moved about while it is on. ground(x, z): the top of the land, or of the water on it. most: how high one can go.
  // where(): a few words for what is below. onLand(): the button to come down, or its key, was pressed.
  constructor({ st, shell, ground, most = 9000, where = () => '', onLand }) {
    Object.assign(this, { st, shell, ground, most, where, on: false, vx: 0, vz: 0, vy: 0, lift: 0, told: 0 });
    const { hands } = shell,
      box = (this.box = $('div', { id: 'fly', hidden: true })),
      land = $('button', { textContent: 'Land', className: 'hud', id: 'land' });
    for (const [name, words] of [
      ['down', 'Down'],
      ['up', 'Up'],
    ]) {
      const b = $('button', { textContent: words, className: 'hud act' });
      hands.button(name, b);
      box.append(b);
    }
    this.line = $('p', { id: 'aloft' });
    land.onclick = onLand;
    document.body.append(box, land, this.line);
    this.land = land;
    addEventListener('keydown', e => {
      if (this.on && shell.playing && e.code === 'KeyG' && !e.repeat) onLand();
    });
    this.show(false);
  }
  show(on) {
    this.on = on;
    this.vx = this.vz = this.vy = 0;
    if (!on) this.lift = 0;
    this.box.hidden = this.land.hidden = this.line.hidden = !on;
    document.body.classList.toggle('flying', on);
  }
  step(dt) {
    const {
        st,
        shell: { hands },
        most,
      } = this,
      want = hands.want(),
      s = Math.sin(st.yaw),
      c = Math.cos(st.yaw),
      g0 = this.ground(st.x, st.z),
      h = Math.max(4, st.y - g0),
      v = Math.max(16, Math.min(2600, h * 0.55)) * (want.jog ? 1.7 : 1),
      k = 1 - Math.exp(-dt * 3.2);
    this.vx += ((want.x * c + want.z * s) * v - this.vx) * k;
    this.vz += ((want.z * c - want.x * s) * v - this.vz) * k;
    st.x += this.vx * dt;
    st.z += this.vz * dt;
    const up = (hands.held('up', 'Space', 'pad0') ? 1 : 0) - (hands.held('down', 'KeyC', 'pad1') ? 1 : 0);
    this.vy += (up - this.vy) * (1 - Math.exp(-dt * 5));
    st.y += this.vy * Math.max(9, h * 0.85) * dt;
    const g = this.ground(st.x, st.z),
      low = g + 5;
    if (st.y < low) st.y += (low - st.y) * (1 - Math.exp(-dt * 8));
    st.y = Math.max(g + 2, Math.min(most, st.y));
    this.lift = st.y - g;
    if ((this.told -= dt) < 0) {
      this.told = 0.25;
      const w = this.where();
      this.line.textContent = `${size(this.lift)} up${w ? `, over ${w}` : ''}`;
    }
  }
}
// Names that stand over places, for somebody up in the air. list: [{ x, y, z, name, big }], the ones that matter most first.
export class Signs {
  constructor(stage, most = 14) {
    this.stage = stage;
    this.box = $('div', { id: 'signs' });
    document.getElementById('view').after(this.box);
    this.pool = Array.from({ length: most }, () => {
      const e = $('span');
      this.box.append(e);
      return e;
    });
    this.list = [];
    this.box.hidden = true;
  }
  show(on) {
    if (this.box.hidden === !on) return;
    this.box.hidden = !on;
  }
  // Once a frame. A name that would lie over another is left out.
  update() {
    const {
        stage: {
          eye,
          cam,
          size: { w, h },
        },
        pool,
        list,
      } = this,
      m = cam.projectionMatrix.elements,
      cy = Math.cos(eye.yaw),
      sy = Math.sin(eye.yaw),
      cp = Math.cos(eye.pitch),
      sp = Math.sin(eye.pitch),
      had = [];
    let n = 0;
    for (const q of list) {
      if (n >= pool.length) break;
      const dx = q.x - eye.x,
        dy = q.y - eye.y,
        dz = q.z - eye.z,
        x = dx * cy - dz * sy,
        z0 = dx * sy + dz * cy,
        y = dy * cp + z0 * sp,
        z = z0 * cp - dy * sp;
      if (z > -1) continue; // the look is turned by yaw and then by pitch
      const X = (((x * m[0]) / -z) * 0.5 + 0.5) * w,
        Y = (0.5 - ((y * m[5]) / -z) * 0.5) * h,
        W = q.name.length * (q.big ? 5.2 : 4.2) + 10;
      if (
        X < 0 ||
        X > w ||
        Y < 60 ||
        Y > h - 20 ||
        had.some(o => Math.abs(o[0] - X) < o[2] + W && Math.abs(o[1] - Y) < 26)
      )
        continue;
      had.push([X, Y, W]);
      const e = pool[n++];
      if (e.textContent !== q.name) e.textContent = q.name;
      e.className = q.big ? 'big' : '';
      e.style.transform = `translate(${X.toFixed(1)}px,${Y.toFixed(1)}px) translate(-50%,-100%)`;
      e.style.display = '';
    }
    for (; n < pool.length; n++) pool[n].style.display = 'none';
  }
}
