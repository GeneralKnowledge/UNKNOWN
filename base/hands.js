// Keys, mouse and thumbs, the same in every game.
export class Hands {
  constructor(canvas, { stick, rest, onPause, onResume, look }) {
    Object.assign(this, {
      canvas,
      keys: new Set(),
      on: false,
      auto: false,
      resting: false,
      speed: 1,
      runAt: 1,
      wheel: null,
      grab: true,
      down: new Set(),
      touch: matchMedia('(pointer:coarse)').matches,
    });
    const s = (this.stick = { x: 0, y: 0, id: null, ox: 0, oy: 0 }),
      l = (this.lookT = { id: null, x: 0, y: 0 });
    this.stickEl = stick;
    const turn = (dx, dy, k) => look(dx * k * this.speed, dy * k * this.speed);
    let dragging = false,
      tapped = 0;
    addEventListener('keydown', e => {
      if (e.target.tagName === 'INPUT') return;
      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (this.on) onPause();
        else if (e.code === 'KeyP') onResume();
        return;
      }
      if (!this.on) return;
      this.keys.add(e.code);
      if (e.code === 'KeyF' && !e.repeat) this.auto = !this.auto;
      if (/Arrow|Space/.test(e.code)) e.preventDefault();
      if (e.code === 'KeyR') this.resting = true;
      if (e.code === 'KeyW' || e.code === 'KeyS') this.auto = false;
    });
    addEventListener('keyup', e => {
      this.keys.delete(e.code);
      if (e.code === 'KeyR') this.resting = false;
    });
    addEventListener('blur', () => {
      this.keys.clear();
      this.resting = false;
    });
    canvas.addEventListener('pointerdown', e => {
      if (!this.on) return;
      if (e.pointerType === 'mouse') {
        dragging = true;
        this.down.add('mouse');
        this.hold();
        return;
      }
      canvas.setPointerCapture(e.pointerId);
      if (e.clientX < innerWidth * 0.45 && s.id === null) {
        const t = performance.now();
        this.auto = t - tapped < 320;
        tapped = t;
        Object.assign(s, { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: 0, y: 0 });
        stick.style.cssText = `display:block;left:${e.clientX}px;top:${e.clientY}px`;
        stick.firstElementChild.style.transform = '';
      } else if (l.id === null) Object.assign(l, { id: e.pointerId, x: e.clientX, y: e.clientY });
    });
    addEventListener('pointermove', e => {
      if (!this.on) return;
      if (e.pointerType === 'mouse') {
        if (document.pointerLockElement === canvas) turn(e.movementX, e.movementY, 0.0021);
        else if (dragging) turn(e.movementX, e.movementY, 0.0042);
        return;
      }
      if (e.pointerId === s.id) {
        let x = (e.clientX - s.ox) / 52,
          y = (e.clientY - s.oy) / 52;
        const m = (this.pushed = Math.hypot(x, y));
        if (m > 1) {
          x /= m;
          y /= m;
        }
        s.x = m < 0.12 ? 0 : x;
        s.y = m < 0.12 ? 0 : y;
        stick.firstElementChild.style.transform = `translate(${x * 36}px,${y * 36}px)`;
      } else if (e.pointerId === l.id) {
        turn(e.clientX - l.x, e.clientY - l.y, 0.0052);
        l.x = e.clientX;
        l.y = e.clientY;
      }
    });
    const lift = e => {
      if (e.pointerType === 'mouse') {
        dragging = false;
        this.down.delete('mouse');
      }
      if (e.pointerId === s.id) {
        s.id = null;
        s.x = s.y = 0;
        this.pushed = 0;
        stick.style.display = 'none';
      }
      if (e.pointerId === l.id) l.id = null;
    };
    addEventListener('pointerup', lift);
    addEventListener('pointercancel', lift);
    canvas.addEventListener(
      'wheel',
      e => {
        if (this.on) this.wheel?.(Math.sign(e.deltaY));
      },
      { passive: true },
    );
    this.turn = turn;
    document.addEventListener('pointerlockchange', () => {
      // the browser tells of a change some time after it was asked for, when the game may have moved on
      const held = !!document.pointerLockElement;
      document.body.classList.toggle('held', held);
      if (held) {
        if (!this.on) this.#free();
        return;
      }
      if (!this.on || this.touch) return;
      if (performance.now() - this.freed < 600) this.hold();
      else onPause();
    });
    for (const t of ['touchstart', 'touchmove', 'contextmenu', 'gesturestart'])
      canvas.addEventListener(t, e => e.preventDefault(), { passive: false });
    if (rest) {
      rest.addEventListener('pointerdown', e => {
        e.preventDefault();
        this.resting = true;
        rest.setPointerCapture(e.pointerId);
      });
      for (const t of ['pointerup', 'pointercancel']) rest.addEventListener(t, () => (this.resting = false));
      rest.addEventListener('contextmenu', e => e.preventDefault());
    }
  }
  // A game controller, if one is connected: left stick walks, right stick looks, either trigger hurries.
  poll(dt) {
    const p = this.on && [...(navigator.getGamepads?.() ?? [])].find(g => g?.connected && g.axes.length >= 2),
      dead = (x = 0, y = 0) => {
        const m = Math.hypot(x, y);
        return m < 0.16
          ? [0, 0]
          : [(x / m) * Math.min(1, (m - 0.16) / 0.8), (y / m) * Math.min(1, (m - 0.16) / 0.8)];
      };
    if (!p) {
      this.pad = null;
      return;
    }
    const [lx, ly] = dead(p.axes[0], p.axes[1]),
      [rx, ry] = dead(p.axes[2], p.axes[3]);
    this.pad = { x: lx, y: ly, jog: [0, 6, 7].some(i => p.buttons[i]?.pressed) };
    if (rx || ry) this.turn(rx * Math.abs(rx) * dt, ry * Math.abs(ry) * dt, 2.4);
    if (this.pad.x || this.pad.y) this.auto = false;
  }
  // grab: whether the mouse is taken to look round with. A game that is not looked round in turns it off.
  hold() {
    if (!this.touch && this.grab)
      try {
        this.canvas.requestPointerLock?.()?.catch?.(() => {});
      } catch {
        /* dragging still turns the view */
      }
  }
  start() {
    this.on = true;
    this.hold();
  }
  stop() {
    this.on = this.resting = this.auto = false;
    this.keys.clear();
    this.down.clear();
    this.stick.x = this.stick.y = 0;
    this.stick.id = this.lookT.id = null;
    this.stickEl.style.display = 'none';
    this.#free();
  }
  #free() {
    if (document.pointerLockElement) {
      this.freed = performance.now();
      document.exitPointerLock();
    }
  }
  // A round button for the thumb. While it is held, down has its name, as it has 'mouse' while the mouse is pressed.
  button(name, el) {
    el.addEventListener('pointerdown', e => {
      e.preventDefault();
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        /* it still counts */
      }
      this.down.add(name);
    });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture'])
      el.addEventListener(t, () => this.down.delete(name));
    for (const t of ['touchstart', 'contextmenu'])
      el.addEventListener(t, e => e.preventDefault(), { passive: false });
  }
  // Whether any of these is held: keys by their code, buttons by name, pad buttons as pad0, pad1.
  held(...names) {
    const pad = this.on && [...(navigator.getGamepads?.() ?? [])].find(g => g?.connected);
    return (
      this.on &&
      names.some(
        n =>
          this.keys.has(n) ||
          this.down.has(n) ||
          (pad && n.startsWith('pad') && pad.buttons[+n.slice(3)]?.pressed),
      )
    );
  }
  // Which way the walker wants to go: right and back are positive. jog when hurrying.
  want() {
    const k = c => (this.keys.has(c) ? 1 : 0);
    let x =
        Math.min(1, k('KeyD') + k('ArrowRight')) -
        Math.min(1, k('KeyA') + k('ArrowLeft')) +
        this.stick.x +
        (this.pad?.x ?? 0),
      z =
        Math.min(1, k('KeyS') + k('ArrowDown')) -
        Math.min(1, k('KeyW') + k('ArrowUp')) +
        this.stick.y +
        (this.pad?.y ?? 0);
    if (this.auto && !z) z = -1;
    const m = Math.hypot(x, z);
    if (m > 1) {
      x /= m;
      z /= m;
    }
    return {
      x,
      z,
      jog: !!(
        k('ShiftLeft') ||
        k('ShiftRight') ||
        (this.pushed ?? 0) > 0.97 * this.runAt ||
        this.pad?.jog ||
        (this.auto && this.touch)
      ),
    };
  }
}
