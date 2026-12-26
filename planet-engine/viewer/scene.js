// A living view of one place at one moment: everything in it is recorded, at true size next to each other.
import { build, dice, paint } from './creature.js';
const TAU = Math.PI * 2, clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const mix = (a, b, f) => a.map((x, i) => Math.round(x + (b[i] - x) * f)), rgb = (c, a = 1) => `rgb(${c.join(' ')} / ${a})`;
export const PLACES = ['Open water', 'Vents', 'Cracks in the rock', 'Sunlit water', 'Land', 'High ground', 'Clouds', 'Cold sea', 'Cold land', 'Far land'];
const LAND = 4, HIGH = 5, CLOUDS = 6, COLD_SEA = 7, COLD_LAND = 8, FAR_LAND = 9;
/** Whether a place is out of the water. */
export const dry = (place) => place >= LAND && place !== COLD_SEA;
// Places that share a landscape with another; each still has its own hills.
const LIKE = { [COLD_SEA]: 3, [COLD_LAND]: LAND, [FAR_LAND]: LAND };

/** Round lengths for the scale bar. */
export const length = (m) => (m < 1e-6 ? `${(m * 1e9).toPrecision(2) * 1} nm` : m < 1e-3 ? `${(m * 1e6).toPrecision(2) * 1} µm` : m < 1e-2 ? `${(m * 1e3).toPrecision(2) * 1} mm`
  : m < 1 ? `${(m * 1e2).toPrecision(2) * 1} cm` : `${m.toPrecision(2) * 1} m`);

// What the air makes of the light. Methane haze is orange, much carbon dioxide pale, oxygen leaves a clear blue.
function sky(air) {
  let c = mix([150, 176, 205], [206, 190, 170], clamp((Math.log10(air.co2 + 1e-9) + 3) / 3, 0, 1));
  c = mix(c, [206, 138, 78], clamp((Math.log10(air.methane + 1e-12) + 4) / 2, 0, 0.8));
  return mix(c, [84, 146, 214], clamp((Math.log10(air.oxygen + 1e-12) + 4) / 4, 0, 0.9));
}

function backdrop(c, w, h, s) {
  const { air, wide } = s, place = LIKE[s.place] ?? s.place, close = wide < 2e-3, random = dice(s.place * 31 + 7), ground = h * 0.84;
  const chilly = s.place === COLD_SEA || s.place === COLD_LAND, frosty = air.cold || s.place === COLD_LAND && air.coldest < 270;
  const fill = (stops, y0 = 0, y1 = h) => { const g = c.createLinearGradient(0, y0, 0, y1); stops.forEach(([at, colour]) => g.addColorStop(at, colour)); c.fillStyle = g; c.fillRect(0, y0, w, y1 - y0); };
  const day = air.sun ? sky(air) : [10, 9, 16];
  if (close) {
    // Under the microscope: no landscape at this size, only the light and the grains of the place.
    const tint = [[12, 32, 52], [46, 20, 16], [38, 28, 26], mix([18, 74, 92], day, 0.25), mix([70, 52, 40], day, 0.25), mix([84, 80, 84], day, 0.25), mix([132, 150, 168], day, 0.35)][place].map((x, i) => (chilly ? Math.round(x * 0.7 + [58, 70, 80][i] * 0.5) : x)), g = c.createRadialGradient(w * 0.5, h * 0.4, 0, w * 0.5, h * 0.5, w * 0.75);
    g.addColorStop(0, rgb(mix(tint, [255, 255, 255], air.sun && place > 2 ? 0.2 : 0.06))); g.addColorStop(1, rgb(mix(tint, [6, 4, 10], 0.65)));
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) { const r = w * (0.01 + 0.05 * random()); c.beginPath(); c.arc(random() * w, random() * h, r, 0, TAU); c.fillStyle = rgb(mix(tint, [255, 230, 200], 0.4), 0.05 + 0.05 * random()); c.fill(); }
    if (place === CLOUDS) for (let i = 0; i < 9; i++) { const r = w * (0.05 + 0.09 * random()), x = random() * w, y = random() * h; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fillStyle = rgb(mix(tint, [255, 255, 255], 0.5), 0.13); c.fill(); c.strokeStyle = rgb([255, 255, 255], 0.28); c.lineWidth = 1.5; c.stroke(); }
    if (place === 2 || place === LAND || place === HIGH) for (let i = 0; i < 12; i++) {
      const x = random() * w, y = random() < 0.5 ? h * (0.9 + 0.2 * random()) : h * (-0.05 + 0.1 * random()), r = w * (0.05 + 0.1 * random()); c.beginPath();
      for (let k = 0; k < 7; k++) { const a = k / 7 * TAU, d = r * (0.7 + 0.4 * random()); c.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.7); }
      c.closePath(); c.fillStyle = rgb(mix(tint, [10, 6, 10], 0.45), 0.9); c.fill();
    }
    return ground;
  }
  const hills = (base, tall, colour, bumps) => { c.beginPath(); c.moveTo(0, h); const o = random() * 9; for (let i = 0; i <= 60; i++) { const u = i / 60; c.lineTo(u * w, base - tall * (0.5 + 0.3 * Math.sin(u * bumps + o) + 0.2 * Math.sin(u * bumps * 2.7 + o * 2))); } c.lineTo(w, h); c.closePath(); c.fillStyle = colour; c.fill(); };
  if (dry(place)) {
    fill([[0, rgb(mix(day, [20, 24, 60], place === HIGH ? 0.6 : 0.35))], [0.75, rgb(mix(day, [255, 236, 210], 0.45))], [1, rgb(day)]]);
    if (air.giant) {                          // as much wider than the sun as it really stands in this sky
      const r = Math.min(h * 0.42, h * 0.045 * air.giant / 0.533), x = w * 0.3, y = h * 0.34, g = c.createLinearGradient(0, y - r, 0, y + r);
      for (let i = 0; i <= 12; i++) g.addColorStop(i / 12, rgb(mix(mix([176, 112, 96], [232, 200, 168], (i * 0.618 + 0.3 * random()) % 1), day, 0.35)));
      c.save(); c.beginPath(); c.arc(x, y, r, 0, TAU); c.clip(); c.translate(x, y); c.rotate(-0.16); c.translate(-x, -y); c.fillStyle = g; c.fillRect(x - 2 * r, y - 1.2 * r, 4 * r, 2.4 * r); c.restore();
      const dim = c.createLinearGradient(x + r, y - r * 0.4, x - r, y + r * 0.4); dim.addColorStop(0.3, rgb(day, 0)); dim.addColorStop(1, rgb(mix(day, [20, 24, 60], 0.35), 0.75)); c.beginPath(); c.arc(x, y, r * 1.01, 0, TAU); c.fillStyle = dim; c.fill();
    }
    // Every star at the width it has in this sky; a far one is a point with a glow. Small stars are redder.
    for (const [i, star] of (air.sun ? air.suns ?? [{ mass: 1, wide: air.sun_size ?? 0.533 }] : []).entries()) {
      const r = h * 0.045 * clamp(star.wide / 0.533, 0.12, 4), side = star.near ? 1 : 0, colour = mix(mix([255, 176, 120], [255, 248, 228], clamp((star.mass - 0.3) / 0.6, 0, 1)), [214, 228, 255], clamp((star.mass - 1.05) / 0.4, 0, 1));
      c.beginPath(); c.arc(w * (i === 0 ? 0.78 : side ? 0.78 - 0.02 : 0.52), h * (i === 0 ? 0.2 : side ? 0.2 : 0.13) + (side ? h * 0.045 * clamp(air.suns[0].wide / 0.533, 0.12, 4) + r + h * 0.02 : 0), r, 0, TAU);
      c.fillStyle = rgb(colour); c.shadowColor = rgb(colour); c.shadowBlur = h * (star.wide < 0.06 ? 0.05 : 0.1); c.fill(); c.shadowBlur = 0;
    }
    const rock = frosty ? [206, 220, 228] : mix([124, 84, 64], [146, 104, 72], clamp(Math.log10(air.oxygen + 1e-9) / 6 + 1, 0, 1));
    if (place === CLOUDS) {
      for (let i = 0; i < 46; i++) { const far = i / 46, r = h * (0.05 + 0.13 * far) * (0.7 + 0.6 * random()), x = random() * w, y = h * (0.62 + 0.38 * far) + r * 0.3 * random(), g = c.createRadialGradient(x - r * 0.3, y - r * 0.5, 0, x, y, r); g.addColorStop(0, rgb(mix([255, 252, 246], day, 0.1), 0.95)); g.addColorStop(0.7, rgb(mix([226, 226, 232], day, 0.3), 0.75)); g.addColorStop(1, rgb(day, 0)); c.beginPath(); c.arc(x, y, r, 0, TAU); c.fillStyle = g; c.fill(); }
      return ground;
    }
    if (place === HIGH) for (const [base, tall, haze] of [[0.74, 0.5, 0.62], [0.84, 0.4, 0.35]]) for (let i = 0; i < 6; i++) {
      const x = w * (i + random()) / 6, up = h * tall * (0.55 + 0.45 * random()), half = up * (0.45 + 0.3 * random()), y = h * base, edge = (side, k) => [x + side * half * k, y - up * (1 - k)];
      c.beginPath(); c.moveTo(x - half, y); c.lineTo(x, y - up); c.lineTo(x + half, y); c.lineTo(x + half, h); c.lineTo(x - half, h); c.fillStyle = rgb(mix(rock, day, haze)); c.fill();
      c.beginPath(); c.moveTo(x, y - up); c.lineTo(...edge(1, 1)); c.lineTo(x + half * 0.15, y); c.lineTo(x - half * 0.08, y - up * 0.5); c.closePath(); c.fillStyle = rgb(mix([20, 12, 24], day, haze), 0.35); c.fill();
      if (air.high < 278) { c.beginPath(); c.moveTo(x, y - up); c.lineTo(...edge(1, 0.34)); c.lineTo(x + half * 0.12, y - up * 0.74); c.lineTo(x - half * 0.06, y - up * 0.62); c.lineTo(...edge(-1, 0.3)); c.closePath(); c.fillStyle = rgb(mix([246, 250, 252], day, haze * 0.7)); c.fill(); }
    } else hills(h * 0.7, h * 0.2, rgb(mix(rock, day, 0.6)), 7); hills(h * 0.77, h * 0.12, rgb(mix(rock, day, 0.3)), 11); hills(ground + h * 0.02, h * 0.03, rgb(mix(rock, [20, 12, 18], 0.25)), 5);
  } else if (place === 2) {
    fill([[0, '#251a1c'], [0.5, '#3a2a26'], [1, '#1c1318']]);
    c.beginPath(); c.moveTo(0, 0); for (let i = 0; i <= 24; i++) c.lineTo(i / 24 * w, h * (0.1 + 0.09 * random())); c.lineTo(w, 0); c.fillStyle = '#120c12'; c.fill();
    hills(ground, h * 0.07, '#150e13', 9);
  } else {
    const deep = place !== 3 || !air.sun, top = deep ? [10, 22, 40] : mix(chilly ? [74, 122, 142] : [44, 132, 158], day, 0.3), low = deep ? [5, 8, 18] : chilly ? [12, 38, 62] : [10, 46, 74];
    fill([[0, rgb(air.cold && !deep ? mix(top, [190, 220, 232], 0.4) : top)], [1, rgb(low)]]);
    if (!deep) { c.save(); c.globalCompositeOperation = 'screen'; for (let i = 0; i < 6; i++) { const x = w * (i + 0.3 * random()) / 6, lean = w * 0.12; const g = c.createLinearGradient(0, 0, 0, h * 0.9); g.addColorStop(0, 'rgb(200 240 240 / .2)'); g.addColorStop(1, 'rgb(200 240 240 / 0)'); c.fillStyle = g; c.beginPath(); c.moveTo(x, 0); c.lineTo(x + w * 0.05, 0); c.lineTo(x + lean + w * 0.12, h); c.lineTo(x + lean, h); c.fill(); } c.restore(); }
    if (!deep && air.cold) {                  // a hole in the ice, seen from below
      const edge = (y, gap) => { for (const side of [-1, 1]) { c.beginPath(); c.moveTo(w * 0.5 + side * w * 0.7, -5); for (let i = 0; i <= 14; i++) { const u = i / 14; c.lineTo(w * 0.5 + side * w * (0.62 - u * (0.62 - gap)), y * (1 - 0.75 * u ** 3) + h * 0.03 * random()); } c.lineTo(w * 0.5 + side * w * gap * 1.1, -5); c.closePath(); const g = c.createLinearGradient(0, 0, 0, y); g.addColorStop(0, 'rgb(214 236 242 / .95)'); g.addColorStop(1, 'rgb(74 128 150 / .9)'); c.fillStyle = g; c.fill(); } };
      const glow = c.createRadialGradient(w * 0.5, 0, 0, w * 0.5, 0, h * 0.8); glow.addColorStop(0, 'rgb(240 252 250 / .75)'); glow.addColorStop(1, 'rgb(240 252 250 / 0)'); c.fillStyle = glow; c.fillRect(0, 0, w, h);
      edge(h * 0.3, 0.2); edge(h * 0.2, 0.15);
    }
    if (!deep && !air.cold && chilly && air.coldest < 271) for (let i = 0; i < 7; i++) {      // floes at the surface, seen from below
      const x = w * (i + random()) / 7, half = w * (0.05 + 0.08 * random()), down = h * (0.02 + 0.05 * random()); c.beginPath(); c.moveTo(x - half, -4);
      for (let k = 0; k <= 8; k++) c.lineTo(x - half + half * k / 4, down * (0.5 + 0.5 * random()) * Math.sin(Math.PI * (k + 1) / 10)); c.lineTo(x + half, -4); c.closePath(); c.fillStyle = 'rgb(206 230 238 / .82)'; c.fill();
    }
    if (place !== 0) hills(ground, h * 0.09, place === 1 ? '#150b10' : '#0b2836', 8);
    if (place === 1) for (let i = 0; i < 3; i++) {
      const x = w * (0.16 + 0.33 * i + 0.06 * random()), tall = h * (0.2 + 0.24 * random()), b = w * 0.032, g = c.createLinearGradient(0, ground - tall, 0, ground);
      g.addColorStop(0, '#c2583a'); g.addColorStop(0.12, '#4a2422'); g.addColorStop(1, '#1a0e13'); c.beginPath(); c.moveTo(x - b * 1.7, ground + 8); c.lineTo(x - b * 0.6, ground - tall); c.lineTo(x + b * 0.5, ground - tall); c.lineTo(x + b * 1.9, ground + 8); c.fillStyle = g; c.fill();
    }
  }
  return ground;
}

/** Runs on a canvas. `show(state)` takes {place, air, list: [{id, form, share}], focus} where focus is the id that sets the scale. */
export function createScene(canvas) {
  const c = canvas.getContext('2d'), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let state = null, w = 0, h = 0, back = null, folk = [], ground = 0, frame = 0, last = 0, clock = 0, seen = true, wide = 0, corner = null;

  function cast() {
    // How many of each: more when they are common and when they are small beside the view, as far as the eye can take it.
    folk = [];
    const most = Math.max(...state.list.map((x) => x.share), 1e-30);
    for (const one of state.list) {
      const b = build(one.form, dry(state.place)), px = b.length / wide * w, focus = one.id === state.focus;
      if (px > w * 0.75 && !focus) continue;                              // too big to fit beside the others
      const drawn = px >= 5, random = dice(one.id * 13 + state.place), share = clamp(0.35 + 0.65 * (1 + Math.log10(one.share / most + 1e-6) / 4), 0.3, 1);
      const n = Math.round(clamp(drawn ? 0.9 * share * (w * h) / (px * px * 1.6 + 5000) : 90 * share, focus ? (px > w * 0.24 ? 2 : 3) : 1, drawn ? 14 : 120));
      for (let i = 0; i < n; i++) {
        const far = focus && i === 0 ? 1 : 0.45 + 0.55 * random();        // further away: smaller and hazier
        folk.push({ one, b, px: px * (drawn ? far : 1), far, drawn, x: focus && i === 0 ? 0.5 : random(), y: focus && i === 0 ? 0.48 : random(), turn: random() * TAU, face: random() < 0.5 ? -1 : 1,
          speed: clamp(one.form.speed / b.length, 0, 0.5) * px * far, lead: focus && i === 0 });
      }
    }
    folk.sort((a, b) => a.far - b.far);
  }

  function setup() {
    const scale = Math.min(2, devicePixelRatio || 1);
    w = canvas.clientWidth; h = canvas.clientHeight;
    if (!w || !state) return;
    canvas.width = w * scale; canvas.height = h * scale;
    back = document.createElement('canvas'); back.width = canvas.width; back.height = canvas.height;
    const lead = state.list.find((x) => x.id === state.focus);
    const size = lead ? build(lead.form, dry(state.place)) : null;
    wide = size ? size.length * (size.kind === 'cell' ? 7 : size.kind === 'rooted' ? 4.2 : 3.4) * (w < 600 ? 0.72 : 1) : 10;
    const b = back.getContext('2d'); b.scale(scale, scale);
    ground = backdrop(b, w, h, { ...state, wide });
    if (wide < 2e-3) {                        // under the microscope: a small picture shows where this is
      const iw = Math.round(w * (w < 600 ? 0.36 : 0.26)), ih = Math.round(iw * 0.6), inset = document.createElement('canvas');
      inset.width = iw * scale; inset.height = ih * scale;
      const i = inset.getContext('2d'); i.scale(scale, scale); backdrop(i, iw, ih, { ...state, wide: 10 });
      const x = w - iw - 12, y = h - ih - 12;
      b.save(); b.beginPath(); b.roundRect(x, y, iw, ih, 6); b.clip(); b.drawImage(inset, x, y, iw, ih); b.restore();
      b.beginPath(); b.roundRect(x, y, iw, ih, 6); b.strokeStyle = 'rgb(243 237 241 / .55)'; b.lineWidth = 1.5; b.stroke();
      corner = [x, y, iw, ih];
    } else corner = null;
    c.setTransform(scale, 0, 0, scale, 0, 0);
    cast(); draw();
  }

  function draw() {
    if (!back) return;
    c.drawImage(back, 0, 0, w, h);
    const t = clock, micro = wide < 2e-3, land = dry(state.place);
    if (state.place === 1 && !micro) for (let i = 0; i < 42; i++) { const u = (i * 0.137 + t * 0.06) % 1, k = i % 3, x = w * (0.17 + 0.33 * k + 0.05 * Math.sin(u * 6 + k)) + u * w * 0.03; c.beginPath(); c.arc(x, ground - h * 0.3 - u * h * 0.55, h * (0.012 + 0.05 * u), 0, TAU); c.fillStyle = `rgb(80 62 66 / ${0.28 * (1 - u)})`; c.fill(); }
    for (const f of folk) {
      const { b, px } = f, grounded = !micro && state.place !== CLOUDS && !b.flies && (b.kind === 'rooted' || land);
      const span = w + px * 2, going = b.kind === 'rooted' ? 0 : f.speed * f.face * t;
      let x = f.lead ? w / 2 + (grounded && b.kind === 'rooted' ? 0 : Math.sin(t * 0.35) * w * 0.06) : ((f.x * span + going) % span + span) % span - px;
      let y = grounded ? ground + (f.far - 0.72) * h * 0.2 : (0.1 + (b.flies ? 0.5 : 0.78) * f.y) * h + Math.sin(t * 0.5 + f.turn) * Math.min(12, px * 0.1);
      if (f.lead && grounded) y = ground + h * 0.06;
      if (f.lead && !grounded) y = h * 0.47 + Math.sin(t * 0.6) * h * 0.012 + (b.kind === 'rooted' ? px * 0.35 : 0);
      if (!f.drawn) { c.fillStyle = `hsl(${b.pigment ?? b.breath} 60% 68% / ${0.35 + 0.4 * f.far})`; c.beginPath(); c.arc(x, y, clamp(px / 2, 0.7, 2.6), 0, TAU); c.fill(); continue; }
      f.at = [x, b.kind === 'rooted' ? y - px * 0.4 : y];
      c.save(); c.globalAlpha = f.lead ? 1 : clamp(f.far * 1.05, 0.4, 1);
      if (grounded && b.kind === 'mover') y -= px * b.width / b.length * 0.5 * (f.one.form.parts.frame > 0.004 ? 2.4 : 0.9);
      c.translate(x, y);
      if (b.kind === 'cell' || b.kind === 'cluster') c.rotate(f.lead ? -0.18 + Math.sin(t * 0.3) * 0.12 : f.speed > px * 0.1 ? Math.sin(t * 0.4 + f.turn) * 0.3 : f.turn + t * 0.05);
      if ((f.lead ? 1 : f.face) < 0) c.scale(-1, 1);
      paint(c, f.one.form, f.one.id, px, t + f.turn, land);
      c.restore();
    }
    if (corner) { const [x, y, a, b] = corner, k = back.width / w; c.drawImage(back, (x - 1) * k, (y - 1) * k, (a + 2) * k, (b + 2) * k, x - 1, y - 1, a + 2, b + 2); }
    // A bar with its length, because every view has its own scale.
    if (!state.list.length) return;
    const target = wide * 0.22, power = 10 ** Math.floor(Math.log10(target)), bar = [5, 2, 1].map((k) => k * power).find((k) => k <= target) || power, bp = bar / wide * w;
    c.fillStyle = 'rgb(10 6 14 / .55)'; c.fillRect(12, h - 40, bp + 20, 30);
    c.fillStyle = '#fff'; c.fillRect(22, h - 18, bp, 2); c.fillRect(22, h - 22, 1.5, 10); c.fillRect(20.5 + bp, h - 22, 1.5, 10);
    c.font = '500 13px "Familjen Grotesk", system-ui, sans-serif'; c.textAlign = 'left'; c.fillText(length(bar), 22, h - 25);
  }

  const tick = (now) => { frame = requestAnimationFrame(tick); if (!seen || now - last < 33) return; clock += Math.min(0.1, (now - last) / 1000); last = now; draw(); };
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; }).observe(canvas);
  new ResizeObserver(() => { if (canvas.isConnected) setup(); else cancelAnimationFrame(frame); }).observe(canvas);
  if (!still) frame = requestAnimationFrame(tick);
  return {
    show(next) { state = next; setup(); },
    pick(px, py) { for (const f of [...folk].reverse()) if (f.drawn && f.at && Math.hypot(px - f.at[0], py - f.at[1]) < Math.max(18, f.px * 0.5)) return f.one.id; return null; },
  };
}
