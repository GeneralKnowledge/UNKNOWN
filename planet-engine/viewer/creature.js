// Draws a living thing from its recorded form. Every feature stands for something the genes hold: size, length, folds,
// frame, wings, limbs, mouth, senses, armour, pigments, speed. How each of those looks is our choice, and so are the colours.
const TAU = Math.PI * 2;
const HYDROGEN = 0, SULPHATE = 1, OXYGEN = 2;          // rows of the acceptor table: CO2, sulphate, oxygen

export function dice(seed) {
  let s = (Math.imul(Number(seed) + 1, 2654435761) >>> 0) || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const hsl = (h, s, l, a = 1) => `hsl(${h} ${s}% ${l}% / ${a})`;

// One hue for each source of electrons that pigments use, and for each thing that is breathed.
const PIGMENT = [312, 42, 348, 14, 24, 158], BREATH = [52, 212, 6];

/** What sort of body this is, and its true length and width in metres. */
export function build(form, land = false) {
  const { parts: p, long } = form, light = form.lights.reduce((sum, x) => sum + x[3], 0);
  const length = form.size * long ** (2 / 3), width = form.size * long ** (-1 / 3);
  const cells = form.cells, moves = form.speed / length > 0.004 && (p.mouth > 0 || light < 0.5);
  const kind = cells < 1.5 ? 'cell' : cells < 1000 ? 'cluster' : moves ? 'mover' : 'rooted';
  const best = [...form.reactions].sort((a, b) => b[3] - a[3])[0], lamp = [...form.lights].sort((a, b) => b[3] - a[3])[0];
  const pigment = lamp && lamp[3] > 0.02 ? PIGMENT[lamp[0]] : null;
  return { kind, land, flies: kind === 'mover' && land && form.flies > 0.5, length, width, light, pigment, breath: best ? BREATH[best[1]] : 40, best };
}

const palette = (b, random) => {
  const hue = (b.pigment != null && b.light > 0.3 ? b.pigment : b.breath) + (random() - 0.5) * 34;
  return { hue, body: hsl(hue, 46, 52), dark: hsl(hue - 8, 50, 24), pale: hsl(hue + 14, 58, 76), glow: hsl(hue + 6, 80, 66),
    leaf: hsl(b.pigment ?? hue, 58, 46), leafPale: hsl((b.pigment ?? hue) + 16, 66, 64), leafDark: hsl((b.pigment ?? hue) - 10, 56, 24) };
};

// A single cell, or one of a cluster. r is its half width in pixels.
function cell(c, form, b, col, random, r, t, whole) {
  const p = form.parts, long = whole ? Math.min(4, form.long ** 0.7) : 1, rx = r * long;
  if (whole && p.swimmer > 1e-6) {
    const reach = r * clamp(1.2 + 0.9 * Math.log10(p.swimmer * 1e6), 1.2, 4.5);
    c.beginPath();
    for (let i = 0; i <= 24; i++) { const u = i / 24, y = Math.sin(u * 9 - t * 9) * r * 0.26 * u ** 0.6; i ? c.lineTo(-rx - u * reach, y) : c.moveTo(-rx, 0); }
    c.strokeStyle = col.pale; c.lineWidth = Math.max(1, r * 0.06); c.lineCap = 'round'; c.stroke();
  }
  if (p.intake && r > 7) {
    const hairs = Math.round(clamp(8 + p.intake * 130, 8, whole ? 60 : 20));
    c.beginPath();
    for (let i = 0; i < hairs; i++) {
      const a = i / hairs * TAU, sway = Math.sin(t * 3 + i * 1.7) * 0.09, x = Math.cos(a), y = Math.sin(a);
      c.moveTo(rx * x, r * y); c.lineTo(rx * x + r * 0.2 * Math.cos(a + sway), r * y + r * 0.2 * Math.sin(a + sway));
    }
    c.strokeStyle = hsl(col.hue, 50, 66, 0.7); c.lineWidth = Math.max(0.6, r * 0.028); c.stroke();
  }
  const g = c.createRadialGradient(-rx * 0.3, -r * 0.35, r * 0.05, 0, 0, Math.max(rx, r));
  g.addColorStop(0, hsl(col.hue + 10, 62, 74, 0.92)); g.addColorStop(0.65, hsl(col.hue, 52, 46, 0.86)); g.addColorStop(1, hsl(col.hue - 10, 54, 26, 0.95));
  c.beginPath(); c.ellipse(0, 0, rx, r, 0, 0, TAU); c.fillStyle = g; c.fill();
  c.lineWidth = p.armour ? r * clamp(0.07 + p.armour, 0.07, 0.24) : Math.max(0.8, r * 0.045);
  c.strokeStyle = p.armour ? '#efe6d8' : hsl(col.hue + 8, 66, 72, 0.9); c.stroke();
  if (r < 9) return;
  // The genome, a loose tangle. Then grains for the reactions and stacks for the pigments.
  c.beginPath();
  for (let i = 0; i < 26; i++) { const a = random() * TAU, d = Math.sqrt(random()) * r * 0.34; c.lineTo(Math.cos(a) * d * long ** 0.5, Math.sin(a) * d); }
  c.strokeStyle = 'rgb(255 255 255 / .28)'; c.lineWidth = Math.max(0.6, r * 0.03); c.stroke();
  const speck = (hue, size, stack) => {
    const a = random() * TAU, d = (0.42 + 0.4 * random()), x = rx * d * Math.cos(a), y = r * d * Math.sin(a);
    c.fillStyle = hsl(hue, 78, 62);
    if (stack) { c.save(); c.translate(x, y); c.rotate(a); for (let k = -1; k <= 1; k++) c.fillRect(-size, k * size * 0.7 - size * 0.2, size * 2, size * 0.42); c.restore(); } else { c.beginPath(); c.arc(x, y, size, 0, TAU); c.fill(); }
  };
  for (const [, a, amount] of form.reactions) for (let i = 0, n = clamp(Math.round(amount * 80), 1, 12); i < n; i++) speck(BREATH[a], r * 0.055, false);
  for (const [d, , amount] of form.lights) for (let i = 0, n = clamp(Math.round(amount * 90), 1, 14); i < n; i++) speck(PIGMENT[d], r * 0.1, true);
  if (p.mouth) {
    const m = r * clamp(0.25 + p.mouth * 1.6, 0.25, 0.7), open = 0.75 + 0.25 * Math.sin(t * 2);
    c.beginPath(); c.moveTo(rx * 1.03, -m * open); c.quadraticCurveTo(rx - m * 1.4, 0, rx * 1.03, m * open); c.closePath();
    c.fillStyle = 'rgb(12 8 16 / .85)'; c.fill();
  }
  if (p.sensor) { c.beginPath(); c.arc(rx * 0.6, -r * 0.42, r * clamp(0.08 + p.sensor, 0.08, 0.2), 0, TAU); c.fillStyle = '#fff3d6'; c.fill(); }
}

function cluster(c, form, b, col, random, px, t) {
  const n = Math.min(130, Math.round(form.cells)), long = Math.min(8, form.long), half = px / 2, tall = half / long ** 0.9;
  const spots = [];
  if (n <= 8) for (let i = 0; i < n; i++) spots.push([n === 1 ? 0 : 2 * i / (n - 1) - 1, (i % 2 - 0.5) * (long < 3 ? 1 : 0.4), i % 2]);
  else for (let i = 0; i < n; i++) {
    const z = 1 - 2 * (i + 0.5) / n, turn = i * 2.39996, d = Math.sqrt(1 - z * z), deep = n > 12 && i % 3 === 0 ? 0.55 : 1;
    spots.push([Math.cos(turn) * d * deep, z * deep, Math.sin(turn) * d * deep]);
  }
  spots.sort((a, b) => a[2] - b[2]);
  const r = n <= 8 ? 2 * half / (1.7 * (n - 1) + 2) : clamp(1.55 * Math.sqrt(half * tall / n), 1.5, tall);
  for (const [x, y, z] of spots) {
    c.save(); c.globalAlpha = 0.72 + 0.28 * z;
    c.translate(x * (half - r * (n <= 8 ? 1 : 0.8)), y * (n <= 8 ? r : Math.max(0, tall - r * 0.8)) + Math.sin(t * 1.4 + x * 5) * r * 0.06); c.rotate(random() * TAU);
    cell(c, form, b, col, random, r, t, false); c.restore();
  }
}

// Branching folds: gills, tufts and roots all come from the same gene.
function tuft(c, x, y, angle, reach, depth, thick, col, t, random) {
  const bend = angle + Math.sin(t * 1.3 + x * 0.05 + depth) * 0.08, x2 = x + Math.cos(bend) * reach, y2 = y + Math.sin(bend) * reach;
  c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + Math.cos(angle) * reach * 0.6, y + Math.sin(angle) * reach * 0.6, x2, y2);
  c.lineWidth = thick; c.strokeStyle = col; c.stroke();
  if (depth > 0 && reach > 2) for (const side of [-1, 1]) tuft(c, x2, y2, bend + side * (0.35 + 0.35 * random()), reach * 0.68, depth - 1, thick * 0.7, col, t, random);
}

function mover(c, form, b, col, random, px, t) {
  const p = form.parts, half = px / 2, fat = clamp(b.width / b.length, 0.06, 1) * half, land = b.land;
  const parts = p.frame > 0.004 ? 4 + Math.floor(random() * 9) : 0, head = 0.7 + 0.5 * random(), taper = 0.5 + 1.1 * random(), hump = 0.25 + 0.5 * random();
  const beat = clamp(form.speed / b.length * 6, 1.2, 7), swing = land ? 0.04 : p.frame > 0.02 ? 0.06 : 0.14;
  const at = (u) => half * (1 - 2 * u);                                        // u runs from the front to the tail
  const mid = (u) => Math.sin(u * 5 - t * beat) * half * swing * u ** 1.4;
  const wide = (u) => {                                                        // half the thickness along the body
    const shape = Math.sin(Math.PI * clamp(u * 0.93 + 0.05, 0, 1)) ** 0.6 * (1 - 0.55 * u ** taper) * (1 + 0.22 * Math.sin(u * 7 + hump * 9) * hump);
    const nose = u < 0.2 ? head * 0.25 * (1 - u / 0.2) : 0;
    return Math.sqrt(1 - (1 - clamp(u / 0.13, 0, 1)) ** 2) * fat * (shape * 0.92 + nose) * (parts ? 1 + 0.05 * Math.sin(u * parts * TAU) : 1);
  };
  const steps = 44, line = (k) => { for (let i = 0; i <= steps; i++) { const u = i / steps; c.lineTo(at(u), mid(u) + k * wide(u)); } };
  const outline = () => { c.beginPath(); line(-1); for (let i = steps; i >= 0; i--) { const u = i / steps; c.lineTo(at(u), mid(u) + wide(u)); } c.closePath(); };
  const flap = Math.sin(t * clamp(9 - 1.6 * Math.log10(b.length * 1e3 + 1), 3, 9)), pairs = b.flies ? 1 + Math.floor(random() * 2) : 0, sail = half * clamp(0.55 + 0.35 * Math.log10(p.wings * 100 + 1), 0.6, 1.5), ribs = 2 + Math.floor(random() * 4), sweep = 0.2 + 0.5 * random();
  const wing = (i, near) => {                                                  // seen from the side, one behind the body and one before it
    const u = 0.24 + 0.2 * i, x = at(u), y = mid(u) - wide(u) * 0.45, up = (0.35 + 0.65 * flap * (i ? -1 : 1)) * sail * (near ? 1 : 0.9), tip = [x - sail * sweep, y - up], back = [x - sail * 0.62, y - up * 0.3];
    c.beginPath(); c.moveTo(x + fat * 0.3, y); c.quadraticCurveTo(x + sail * 0.12, y - up * 0.7, ...tip); c.quadraticCurveTo(tip[0] - sail * 0.18, tip[1] + (y - tip[1]) * 0.45, ...back); c.quadraticCurveTo(x - sail * 0.4, y, x - fat * 0.5, y); c.closePath();
    c.fillStyle = hsl(col.hue + 16, 46, near ? 66 : 48, near ? 0.82 : 0.7); c.fill(); c.strokeStyle = col.dark; c.lineWidth = Math.max(0.7, fat * 0.05);
    for (let k = 0; k <= ribs; k++) { const f = k / ribs; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + sail * 0.05 * (1 - f), y - up * 0.5 * (1 - 0.5 * f), tip[0] + (back[0] - tip[0]) * f, tip[1] + (back[1] - tip[1]) * f); c.stroke(); }
  };
  for (let i = 0; i < pairs; i++) wing(i, false);
  // Limbs, as the genes give them: how many, how long, how flat, how stiff, how much of the body. Half on each side.
  const radius = half * form.size / b.length, reach = (long) => Math.min(long * radius, half * 1.7);
  const limb = ([count, long, flat, stiff, amount], set, near) => {
    const here = near ? Math.ceil(count / 2) : Math.floor(count / 2), size = reach(long), strut = stiff * (1 - flat), soft = (1 - stiff) * (1 - flat);
    const thick = Math.max(1, radius * Math.sqrt(4.2 * amount / (count * long))) * (near ? 1 : 0.85), color = near ? col.body : col.dark;
    c.lineCap = 'round'; c.lineJoin = 'round';
    for (let i = 0; i < here; i++) {
      const f = here > 1 ? i / (here - 1) : 0.5, phase = t * beat + i * 2.1 + set + (near ? 0 : Math.PI);
      const front = soft > strut && soft > flat, u = front ? 0.03 + 0.2 * f : 0.18 + 0.62 * f - set * 0.04, x = at(u) - (near ? 0 : fat * 0.12), y = mid(u) + wide(u) * (front ? 0.2 + 0.6 * f : 0.5);
      c.beginPath();
      if (flat > 0.5) {                                    // a blade
        const w = Math.min(size * 0.5, thick * (1 + 3 * flat)), a = (land ? 1.2 : 1.9) + Math.sin(phase) * 0.35 + (near ? 0 : 0.2), tx = x + Math.cos(a) * size, ty = y + Math.sin(a) * size, nx = -Math.sin(a) * w, ny = Math.cos(a) * w;
        c.moveTo(x - nx * 0.4, y - ny * 0.4); c.quadraticCurveTo((x + tx) / 2 - nx, (y + ty) / 2 - ny, tx, ty); c.quadraticCurveTo((x + tx) / 2 + nx * 1.3, (y + ty) / 2 + ny * 1.3, x + nx * 0.4, y + ny * 0.4); c.closePath();
        c.fillStyle = hsl(col.hue + 14, 54, near ? 58 : 40, 0.88); c.fill(); c.strokeStyle = col.dark; c.lineWidth = Math.max(0.6, w * 0.08); c.stroke(); continue;
      }
      if (strut > 0.35) {                                  // a stiff leg with a knee
        const swing = Math.sin(phase) * size * 0.28, lift = Math.max(0, Math.cos(phase)) * size * 0.16, foot = [x + swing + (f - 0.5) * -size * 0.5, y + size * (land ? 0.82 : 0.6) - (land ? lift : 0)], knee = [(x + foot[0]) / 2 + size * 0.22, (y + foot[1]) / 2 - size * 0.12];
        c.moveTo(x, y); c.lineTo(...knee); c.strokeStyle = color; c.lineWidth = thick * 1.25; c.stroke();
        c.beginPath(); c.moveTo(...knee); c.lineTo(...foot); c.lineWidth = thick * 0.8; c.stroke();
        if (land) { c.beginPath(); c.moveTo(foot[0] - thick * 0.5, foot[1]); c.lineTo(foot[0] + thick * 1.1, foot[1]); c.stroke(); } continue;
      }
      // a soft arm, thinner towards its tip
      const start = front ? 0.9 * (f - 0.5) : 1.4, steps = 9; let ax = x, ay = y;
      for (let k = 1; k <= steps; k++) {
        const v = k / steps, a = start + (land ? 0.9 * v : 0) + Math.sin(phase * 0.6 - v * 4) * (0.25 + 0.9 * v) * (1 - stiff * 0.7), bx = ax + Math.cos(a) * size / steps, by = ay + Math.sin(a) * size / steps;
        c.beginPath(); c.moveTo(ax, ay); c.lineTo(bx, by); c.lineWidth = Math.max(0.7, thick * (1.5 - 1.2 * v)); c.strokeStyle = near && k > 4 ? col.pale : color; c.stroke(); ax = bx; ay = by;
      }
    }
  };
  const sets = form.limbs || [];
  sets.forEach((one, set) => limb(one, set, false));
  // Under water, a tail fin grows with the swimming gene.
  if (!land && p.swimmer > 1e-6) {
    const fin = Math.min(half * 0.4, fat * clamp(0.6 + 0.12 * Math.log10(p.swimmer * 1e6), 0.6, 1.3)), x = at(0.96), y = mid(0.96);
    c.beginPath(); c.moveTo(x + fat * 0.4, y); c.quadraticCurveTo(x - fin * 0.5, y - fin * 0.2, x - fin, y - fin + Math.sin(t * beat) * fin * 0.2);
    c.quadraticCurveTo(x - fin * 0.5, y, x - fin, y + fin + Math.sin(t * beat) * fin * 0.2); c.quadraticCurveTo(x - fin * 0.5, y + fin * 0.2, x + fat * 0.4, y);
    c.fillStyle = hsl(col.hue + 14, 58, 60, 0.75); c.fill();
  }
  // Folds show as gills under water. In air they have to stay moist, so only their openings show.
  const gills = p.folds ? clamp(Math.round(2 + p.folds * 30), 2, 11) : 0;
  c.lineCap = 'round';
  if (!land) for (let i = 0; i < gills; i++) { const u = 0.24 + 0.36 * i / gills; tuft(c, at(u), mid(u) - wide(u) * 0.8, -1.9 - random() * 0.5, fat * (0.35 + clamp(p.folds, 0, 0.5)), 2, Math.max(0.7, fat * 0.07), hsl(b.breath, 70, 62, 0.9), t, random); }
  const g = c.createLinearGradient(0, -fat, 0, fat);
  g.addColorStop(0, col.dark); g.addColorStop(0.35, col.body); g.addColorStop(0.75, col.pale); g.addColorStop(1, col.body);
  outline(); c.fillStyle = g; c.fill();
  c.save(); outline(); c.clip();
  // Pattern: each species has its own, thicker skin is darker and scaled.
  const pattern = Math.floor(random() * 3), spots = 10 + Math.floor(random() * 24);
  c.fillStyle = b.pigment != null && b.light > 0.02 ? hsl(b.pigment, 66, 48, 0.75) : hsl(col.hue - 20, 48, 24, 0.5);
  if (pattern === 0) for (let i = 0; i < spots; i++) { const u = random(), k = random() * 1.5 - 1; c.beginPath(); c.ellipse(at(u), mid(u) + k * wide(u) * 0.8, fat * (0.06 + 0.16 * random()), fat * (0.05 + 0.1 * random()), 0, 0, TAU); c.fill(); }
  else if (pattern === 1) for (let i = 0; i < spots / 2; i++) { const u = (i + 0.4) / spots * 2, w = half * 0.05; c.beginPath(); c.moveTo(at(u), mid(u) - fat * 1.4); c.quadraticCurveTo(at(u) - w * 2, mid(u), at(u) - w, mid(u) + fat * 0.4); c.lineTo(at(u) + w * 0.4, mid(u) - fat * 1.4); c.fill(); }
  else { c.beginPath(); for (let i = 0; i <= steps; i++) c.lineTo(at(i / steps), mid(i / steps) - wide(i / steps) * 0.25); for (let i = steps; i >= 0; i--) c.lineTo(at(i / steps), mid(i / steps) - wide(i / steps) * 1.2); c.fill(); }
  if (p.skin > 0.02) { c.strokeStyle = 'rgb(20 10 20 / .22)'; c.lineWidth = Math.max(0.5, fat * 0.025); const s = Math.max(4, fat * 0.24); for (let x = -half; x < half; x += s) for (let y = -fat; y < fat; y += s * 0.8) { c.beginPath(); c.arc(x + (Math.round(y / s) % 2 ? s / 2 : 0), y, s * 0.5, 0.2, Math.PI - 0.2); c.stroke(); } }
  if (parts) { c.strokeStyle = 'rgb(15 8 18 / .38)'; c.lineWidth = Math.max(0.7, fat * 0.04); for (let i = 1; i < parts; i++) { const u = i / parts, x = at(u); c.beginPath(); c.moveTo(x, mid(u) - fat * 1.3); c.quadraticCurveTo(x - fat * 0.22, mid(u), x, mid(u) + fat * 1.3); c.stroke(); } }
  if (land && gills) { c.fillStyle = 'rgb(15 6 14 / .6)'; for (let i = 0; i < gills; i++) { const u = 0.26 + 0.5 * i / gills; c.beginPath(); c.ellipse(at(u), mid(u) + wide(u) * 0.25, fat * 0.035, fat * 0.13, 0.3, 0, TAU); c.fill(); } }
  c.restore();
  if (p.armour > 0.004) {
    const plates = parts || 7, thick = fat * clamp(0.1 + p.armour * 1.5, 0.1, 0.45);
    for (let i = 0; i < plates; i++) { const u = 0.08 + 0.84 * (i + 0.5) / plates, w = half * 0.95 / plates, x = at(u), y = mid(u) - wide(u) * 0.75; c.beginPath(); c.moveTo(x + w, y + thick * 0.4); c.quadraticCurveTo(x, y - thick * 1.5, x - w * 1.15, y + thick * 0.1); c.closePath(); c.fillStyle = hsl(col.hue + 22, 24, 74); c.fill(); c.strokeStyle = col.dark; c.lineWidth = Math.max(0.6, fat * 0.03); c.stroke(); }
  }
  sets.forEach((one, set) => limb(one, set, true));
  for (let i = 0; i < pairs; i++) wing(i, true);
  if (p.mouth) {
    const m = fat * clamp(0.2 + p.mouth * 0.8, 0.2, 0.42), open = 0.5 + 0.5 * Math.sin(t * 1.5), x = at(0.03), y = mid(0) + fat * 0.12;
    if (p.frame > 0.01) for (const side of [-1, 1]) { c.beginPath(); c.moveTo(x - m * 0.5, y + side * m * 0.5); c.quadraticCurveTo(x + m * 0.7, y + side * m * (0.9 + 0.4 * open), x + m * 1.1, y + side * m * 0.12 * (1 + 2 * open)); c.lineWidth = Math.max(1, m * 0.26); c.strokeStyle = '#efe0c8'; c.stroke(); }
    else for (let i = 0, n = 5 + Math.floor(random() * 5); i < n; i++) { const a = (i / (n - 1) - 0.5) * 1.7; c.beginPath(); c.moveTo(x - m * 0.2, y + a * m * 0.6); c.quadraticCurveTo(x + m * 0.7, y + a * m, x + m * 1.5, y + a * m * 1.4 + Math.sin(t * 2.4 + i) * m * 0.3); c.lineWidth = Math.max(0.8, m * 0.15); c.strokeStyle = col.pale; c.stroke(); }
    c.beginPath(); c.ellipse(x - m * 0.12, y, m * 0.35, m * (0.3 + 0.25 * open), 0, 0, TAU); c.fillStyle = '#1a0a14'; c.fill();
  }
  if (p.sensor) {
    const eyes = 1 + Math.floor(random() * 4), size = fat * clamp(0.08 + p.sensor * 0.8, 0.08, 0.24);
    for (let i = 0; i < eyes; i++) {
      const u = 0.12 + i * 0.045, x = at(u), y = mid(u) - wide(u) * (0.5 - 0.12 * i), r = size * (1 - i * 0.16);
      c.beginPath(); c.arc(x, y, r, 0, TAU); c.fillStyle = '#f6ecd2'; c.fill(); c.beginPath(); c.arc(x + r * 0.25, y, r * 0.55, 0, TAU); c.fillStyle = '#140a16'; c.fill();
      c.beginPath(); c.arc(x + r * 0.42, y - r * 0.25, r * 0.16, 0, TAU); c.fillStyle = '#fff'; c.fill();
    }
  }
}

// Something that stays where it is. It grows up from (0, 0); the tallest are px high or wide, whichever is more.
function rooted(c, form, b, col, random, px, t) {
  const p = form.parts, lit = b.pigment != null && b.light > 0.2, slim = clamp(b.width / b.length, 0.04, 1);
  const main = lit ? col.leaf : col.body, dark = lit ? col.leafDark : col.dark, pale = lit ? col.leafPale : col.pale, sway = (h) => Math.sin(t * 0.8 + h * 2) * 0.05;
  const spread = p.folds || 0, stiff = p.frame || 0;
  c.lineCap = 'round'; c.lineJoin = 'round';
  if (spread < 0.03) {
    // Little surface: a cushion if short, ribbons or fingers if long.
    if (slim > 0.45) {
      const lobes = 3 + Math.floor(random() * 4);
      for (let i = 0; i < lobes; i++) {
        const x = px * (random() - 0.5) * 0.62, r = px * (0.17 + 0.14 * random()), y = -r * 0.55, g = c.createRadialGradient(x - r * 0.3, y - r * 0.6, r * 0.1, x, y, r * 1.1);
        g.addColorStop(0, pale); g.addColorStop(0.6, main); g.addColorStop(1, dark);
        c.beginPath(); c.ellipse(x, y, r, r * 0.95, 0, Math.PI * 0.94, TAU + Math.PI * 0.06); c.closePath(); c.fillStyle = g; c.fill();
        if (p.intake) { c.fillStyle = 'rgb(15 8 18 / .5)'; for (let k = 0; k < 9; k++) { c.beginPath(); c.arc(x + (random() - 0.5) * r * 1.2, y - random() * r * 0.7, Math.max(0.6, r * 0.05), 0, TAU); c.fill(); } }
      }
    } else {
      const n = 3 + Math.floor(random() * 6), w = Math.max(1.5, px * slim * 0.5);
      for (let i = 0; i < n; i++) {
        const lean = (i / (n - 1 || 1) - 0.5) * 0.9, tall = px * (0.6 + 0.4 * random()), wave = stiff > 0.02 ? 0.4 : 1;
        c.beginPath();
        for (let k = 0; k <= 16; k++) { const u = k / 16; c.lineTo(Math.sin(lean) * tall * u + Math.sin(u * 4 + t * 0.9 + i) * px * 0.05 * wave * u, -tall * u * Math.cos(lean)); }
        const g = c.createLinearGradient(0, 0, 0, -tall); g.addColorStop(0, dark); g.addColorStop(0.7, main); g.addColorStop(1, pale); c.strokeStyle = g; c.lineWidth = w * (0.7 + 0.5 * random()); c.stroke();
      }
    }
  } else {
    // Much surface: it branches, more often the more folds there are.
    const depth = clamp(Math.round(3 + spread * 9), 3, 6), open = 0.32 + 0.4 * random() + (1 - slim) * -0.1, blade = 0.5 + random();
    const grow = (x, y, a, reach, n, thick) => {
      const x2 = x + Math.cos(a) * reach, y2 = y + Math.sin(a) * reach;
      c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + Math.cos(a - 0.1) * reach * 0.5, y + Math.sin(a - 0.1) * reach * 0.5, x2, y2);
      c.lineWidth = Math.max(0.8, thick); c.strokeStyle = n > 1 ? dark : main; c.stroke();
      if (n === 0) {
        const s = Math.max(2, reach * 0.75 * blade);
        c.save(); c.translate(x2, y2); c.rotate(a + Math.sin(t * 1.5 + x) * 0.12); c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(s * 0.5, -s * 0.5, s, 0); c.quadraticCurveTo(s * 0.5, s * 0.5, 0, 0);
        c.fillStyle = random() < 0.4 ? pale : main; c.fill(); c.restore(); return;
      }
      const forks = random() < 0.3 ? 3 : 2;
      for (let i = 0; i < forks; i++) grow(x2, y2, a + (i / (forks - 1) - 0.5) * 2 * open + (random() - 0.5) * 0.2 + sway(n), reach * (0.66 + 0.16 * random()), n - 1, thick * 0.66);
    };
    const stems = stiff > 0.02 ? 1 : 2 + Math.floor(random() * 3);
    for (let i = 0; i < stems; i++) grow((i - (stems - 1) / 2) * px * 0.06, 0, -Math.PI / 2 + (i - (stems - 1) / 2) * 0.35, px * 0.29 * (0.85 + 0.3 * random()), depth, px * (0.018 + clamp(stiff, 0, 0.15) * 0.25));
  }
  if (p.mouth) {
    // It cannot chase, so the mouth waits in the middle of a ring of arms.
    const y = -px * 0.32, m = px * clamp(0.05 + p.mouth * 0.25, 0.05, 0.16), arms = 7 + Math.floor(random() * 7);
    for (let i = 0; i < arms; i++) { const a = Math.PI + (i + 0.5) / arms * Math.PI, w = Math.sin(t * 1.1 + i * 1.3) * 0.18; c.beginPath(); c.moveTo(Math.cos(a) * m * 0.6, y + Math.sin(a) * m * 0.4); c.quadraticCurveTo(Math.cos(a) * m * 1.7, y + Math.sin(a) * m * 1.6, Math.cos(a + w) * m * 2.6, y + Math.sin(a + w) * m * 2.2); c.lineWidth = Math.max(0.8, m * 0.13); c.strokeStyle = col.pale; c.stroke(); }
    c.beginPath(); c.ellipse(0, y, m * 0.8, m * 0.45, 0, 0, TAU); c.fillStyle = '#1a0a14'; c.fill(); c.lineWidth = Math.max(1, m * 0.16); c.strokeStyle = col.body; c.stroke();
  }
  if (p.armour > 0.01) { c.fillStyle = '#e9dcc4'; for (let i = 0; i < 22; i++) { const x = (random() - 0.5) * px * 0.5, y = -random() * px * 0.3; c.beginPath(); c.moveTo(x - px * 0.008, y); c.lineTo(x + px * 0.03 * (x > 0 ? 1 : -1), y - px * 0.05); c.lineTo(x + px * 0.008, y); c.fill(); } }
}

/** Draws one creature. px is its length in pixels. Movers and cells are centred, rooted ones stand on (0, 0). */
export function paint(c, form, id, px, t, land = false) {
  const b = build(form, land), random = dice(id), col = palette(b, random);
  c.save();
  if (b.kind === 'cell') { const long = Math.min(4, form.long ** 0.7); cell(c, form, b, col, random, px / 2 / long, t, true); } else if (b.kind === 'cluster') cluster(c, form, b, col, random, px, t);
  else (b.kind === 'mover' ? mover : rooted)(c, form, b, col, random, px, t);
  c.restore();
  return b;
}

/** A still portrait that fills a canvas. */
export function portrait(canvas, form, id, land, t = 0.6) {
  const scale = Math.min(2, devicePixelRatio || 1), w = canvas.clientWidth || 120, h = canvas.clientHeight || 90;
  canvas.width = w * scale; canvas.height = h * scale;
  const c = canvas.getContext('2d'), b = build(form, land);
  c.scale(scale, scale);
  if (b.kind === 'rooted') { c.translate(w / 2, h * 0.92); paint(c, form, id, Math.min(w * 0.8, h * 0.8), t, land); } else {
    const tail = b.kind === 'cell' && form.parts.swimmer > 1e-6, share = b.kind === 'cell' ? (tail ? 0.42 : 0.62) : 0.7;
    c.translate(w * (tail ? 0.62 : 0.5), h * (b.kind === 'mover' && land ? 0.42 : 0.5));
    const slim = b.kind === 'cell' ? 1 / Math.min(4, form.long ** 0.7) : b.width / b.length;
    const limbs = b.kind === 'mover' ? Math.max(0, ...(form.limbs || []).map((x) => Math.min(x[1] * form.size / 2 / b.length, 0.85))) : 0;     // room for them
    paint(c, form, id, Math.min(w * share / (1 + limbs * 0.7), h * 0.72 / Math.max(0.35, slim + limbs * 1.1)), t, land);
  }
}
