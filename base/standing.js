// What the great powers of a map think of whoever is playing, over and above what each village thinks (world.js). Every people belongs to a
// power or to none; the powers love and hate each other; and a good name with one is a bad name with those who hate it.
//   powers: { id: { name, is(def) whether a people is one of theirs, hates: { other: 0..1 }, likes: { other: 0..1 } } }
//   st: where the player is kept; st.fame { power: -1..1 } and st.evil 0..1 live there, so they are saved with everything else.
// A game that wants it sets `bearing.of = standing` (world.js), and every world asks it from then on.
const clamp = (v, a = -1, b = 1) => Math.max(a, Math.min(b, v));
export class Standing {
  constructor(powers, st) {
    this.powers = powers;
    this.st = st;
    this.ids = Object.keys(powers);
    this.side = new WeakMap();
    this.onTurn = null;
    this.last = {};
  }
  get fame() {
    return (this.st.fame ??= {});
  }
  power(def) {
    if (!def) return null;
    let p = this.side.get(def);
    if (p === undefined) this.side.set(def, (p = this.ids.find(i => this.powers[i].is(def)) ?? null));
    return p;
  }
  // mood(a, b), if a game gives one: how they really stand today, -1..1. A war makes enemies of those who only grumbled.
  feels(a, b) {
    return a === b
      ? 1
      : Math.min(0, this.mood?.(a, b) ?? 0) +
          (this.powers[a].likes?.[b] ?? 0) -
          Math.max(this.powers[a].hates?.[b] ?? 0, this.powers[b].hates?.[a] ?? 0);
  }
  // What a power makes of the player: its own mind, the company they keep, and what they have done to people who never harmed them.
  of(id) {
    const { fame } = this;
    let v = fame[id] ?? 0;
    for (const o of this.ids)
      if (o !== id) {
        const f = this.feels(id, o),
          n = Math.max(0, (fame[o] ?? 0) - 0.32) * 1.47;
        if (f < 0) v += f * n;
        else if (f > 0) v += 0.4 * f * n;
      }
    return clamp(v - (this.powers[id].wicked ? -0.2 : 0.9) * (this.st.evil ?? 0));
  }
  // How much a village's own opinion is moved by all that.
  sway(def) {
    const p = this.power(def);
    return p ? 0.85 * this.of(p) : def?.wants?.apart ? 0 : -0.7 * (this.st.evil ?? 0);
  }
  // Something was done to a people: their power hears of it, and so do those who hate that power.
  done(def, by) {
    const p = this.power(def);
    if (p) this.add(p, by * 0.35);
  }
  add(id, by) {
    const { fame } = this;
    fame[id] = clamp((fame[id] ?? 0) + by);
    for (const o of this.ids)
      if (o !== id) {
        const f = this.feels(id, o);
        if (f < -0.3) fame[o] = clamp((fame[o] ?? 0) + by * f * (by < 0 ? 0.35 : 0.15));
      }
    this.#turned();
  }
  wicked(by) {
    this.st.evil = clamp((this.st.evil ?? 0) + by, 0, 1);
    this.#turned();
  }
  // Names fade, bad ones more slowly. days: how long has gone by.
  fade(days) {
    for (const p in this.fame) this.fame[p] *= Math.pow(this.fame[p] > 0 ? 0.985 : 0.99, days);
    if (this.st.evil) this.st.evil = Math.max(0, this.st.evil - 0.012 * days);
  }
  // many: said of several, as in "The Takers think well of you".
  word(v, many) {
    const s = many ? '' : 's';
    return v < -0.45
      ? 'will attack you on sight'
      : v < -0.15
        ? 'will not have you near'
        : v < 0.15
          ? `${many ? 'have' : 'has'} no opinion of you`
          : v < 0.45
            ? `think${s} well of you`
            : `count${s} you as a friend`;
  }
  #turned() {
    for (const id of this.ids) {
      const v = this.of(id),
        k = v < -0.45 ? -2 : v < -0.15 ? -1 : v < 0.45 ? 0 : 1;
      if (this.last[id] !== undefined && this.last[id] !== k) this.onTurn?.(id, k, this.powers[id]);
      this.last[id] = k;
    }
  }
  begin() {
    this.#turned();
  }
}
