// Others who ticked the same boxes: everyone with this page open and the same game going sees each other move. Each plays their own
// game; nobody can take anything from anybody. It needs a page host that lets its visitors reach each other (window.claude);
// anywhere else reach() says no and the game goes on alone.
const near = v => Number.isFinite(v) && Math.abs(v) < 1e5;
const code = s => {
  let a = 2166136261,
    b = 5381;
  for (const c of s) {
    a = Math.imul(a ^ c.charCodeAt(0), 16777619) >>> 0;
    b = (Math.imul(b, 33) + c.charCodeAt(0)) >>> 0;
  }
  return a.toString(36) + b.toString(36);
};

export class Online {
  constructor() {
    this.room = null;
    this.here = [];
    this.t = 0;
    this.can = null;
  }
  // Whether anybody can be reached from here at all. Asked once.
  reach() {
    return (this.asked ??= Promise.resolve()
      .then(() => (window.claude?.use ? window.claude.use('room') : null))
      .catch(() => null)
      .then(r => {
        this.lobby = r;
        this.can = !!r;
        return this.can;
      }));
  }
  async join(name, who) {
    await this.leave();
    const ticket = (this.ticket = {});
    if (!(await this.reach()) || ticket !== this.ticket) return false;
    try {
      const r = await this.lobby.join('tick-' + code(name));
      if (ticket !== this.ticket) {
        r.leave().catch(() => {});
        return false;
      }
      this.room = r;
      this.who = who;
      this.off = r.onPeers(
        c => {
          this.here = c.peers.filter(p => !p.sameTab && p.kind === 'viewer');
        },
        () => {
          this.room = null;
          this.here = [];
        },
      );
      return true;
    } catch {
      return false;
    }
  }
  async leave() {
    this.ticket = null;
    const r = this.room;
    this.room = null;
    this.here = [];
    this.off?.();
    this.off = null;
    if (r) await r.leave().catch(() => {});
  }
  // Says where you are, a dozen times a second at most, and only when it changed.
  tell(dt, st, face) {
    if (!this.room || (this.t += dt) < 0.08) return;
    this.t = 0;
    const n = v => Math.round(v * 100) / 100,
      at = [st.x, st.y, st.z, face].map(n);
    if (this.was?.every((v, i) => v === at[i])) return;
    this.was = at;
    this.room.presence({ at, who: this.who }).catch(() => {});
  }
  // Whatever others say about themselves is checked before it is drawn.
  others() {
    return this.here
      .flatMap(p => {
        const { at, who } = p.presence ?? {};
        if (
          !Array.isArray(at) ||
          at.length !== 4 ||
          !at.every(near) ||
          !['foot', 'car', 'wings'].includes(who)
        )
          return [];
        let h = 0;
        for (const c of String(p.peer)) h = (h * 31 + c.charCodeAt(0)) % 997;
        return [{ id: p.peer, x: at[0], y: at[1], z: at[2], face: at[3], who, hue: h / 997 }];
      })
      .slice(0, 24);
  }
}
