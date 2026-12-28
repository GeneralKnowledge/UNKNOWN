// Who needs to hear about whom. Those close by are told of at every sending, those further off now and then, the rest
// seldom; and never more than `most` a ring, the nearest first, so a crowd costs no more than its nearest part.
export class Near {
  // rings: [{ r, every, most }] from the inside out: within r, one sending in `every`.
  constructor(rings) {
    this.rings = rings;
    this.lists = rings.map(() => []);
  }
  // from: where the listener is. all: everyone, with x, z, id. turn: how many sendings there have been. skip: not this one.
  pick(from, all, turn, skip) {
    const { rings, lists } = this,
      got = [];
    for (const l of lists) l.length = 0;
    for (const t of all) {
      if (t === skip) continue;
      const d = (t.x - from.x) ** 2 + (t.z - from.z) ** 2;
      for (let k = 0; k < rings.length; k++)
        if (d < rings[k].r * rings[k].r) {
          lists[k].push(t);
          t.near2 = d;
          break;
        }
    }
    for (let k = 0; k < rings.length; k++) {
      let l = lists[k];
      const { every, most } = rings[k];
      if (l.length > most) {
        l.sort((a, b) => a.near2 - b.near2);
        if (lists[k + 1]) lists[k + 1].push(...l.splice(most));
        else l = l.slice(0, most);
      }
      for (const t of l) if ((turn + t.id) % every === 0) got.push(t);
    }
    return got;
  }
}
// Who hears a voice: the nearest `most` within r of the one speaking.
export function hearers(from, all, r, most, ear = t => t) {
  const l = [];
  for (const t of all) {
    if (t === from) continue;
    const e = ear(t);
    if (!e) continue;
    const d = Math.hypot(e.x - from.x, e.z - from.z);
    if (d < r) l.push([d, t]);
  }
  if (l.length > most) l.sort((a, b) => a[0] - b[0]).length = most;
  return l.map(q => q[1]);
}
