// Whatever lies or stands within reach, and the one button that does something with it; and the other that builds.
import { GEAR, WEAR } from 'base/crowd.js';

const LABEL = { sword: 'Take the sword', helmet: 'Take the helmet', armour: 'Take the armour' };

export function taking(g) {
  const { st, sound, sands, woods, roads, cities, here, inside, crowd, craft, errands } = g;
  let hand = null,
    grasp = 0; // how long until the next look round
  function within(dt) {
    if (g.flight.on) return;
    if ((grasp -= dt) > 0) return;
    grasp = 0.2;
    hand = null;
    if (inside()) return g.shell.offer('take', null);
    const want = k =>
      k === 'sword'
        ? !st.sword
        : k === 'helmet'
          ? !(st.wear & WEAR.helmet)
          : k === 'armour'
            ? !(st.wear & WEAR.plates)
            : false;
    let best = 2.4;
    for (const { things } of [sands, woods].filter(here))
      for (const o of things.near(st.x, st.z, 2.4))
        if (o.can && want(o.can)) {
          const d = Math.hypot(o.x - st.x, o.z - st.z);
          if (d < best) {
            best = d;
            hand = { kind: o.can, act: () => things.take(o) };
          }
        }
    for (const l of crowd.lying) {
      const d = Math.hypot(l.x - st.x, l.z - st.z),
        h = l.how,
        k =
          want('sword') && h.gear === GEAR.sword
            ? 'sword'
            : want('armour') && h.wear & WEAR.plates
              ? 'armour'
              : want('helmet') && h.wear & WEAR.helmet
                ? 'helmet'
                : null;
      if (k && d < best) {
        best = d;
        hand = {
          kind: k,
          act: () => {
            if (k === 'sword') h.gear = GEAR.none;
            else h.wear -= k === 'helmet' ? WEAR.helmet : WEAR.plates;
          },
        };
      }
    }
    for (const o of [
      ...roads.hands(st),
      ...cities.filter(here).flatMap(c => c.hands(st)),
      ...craft.hands(st, g.facing()),
      ...errands.hands(st),
    ])
      if (o.d < best) {
        best = o.d;
        hand = { kind: 'do', label: o.label, act: o.act, stay: o.stay };
      }
    g.shell.offer(
      'make',
      st.bag.wood > 0 &&
        !crowd.hunted &&
        (craft.dark() > 0.4 && craft.fire(st.x, st.z) > 11
          ? 'Light a fire'
          : craft.dark() > 0.4
            ? null
            : 'Build'),
    );
    g.shell.offer('take', hand && (hand.label ?? LABEL[hand.kind]));
  }
  // What the Build button does: after dark a fire at once, by day whatever there is wood for.
  function make() {
    const l = craft.plans();
    if (craft.dark() > 0.4) return l[0].why ? g.shell.hint(l[0].why, 4) : l[0].act();
    g.shell.aside(g.plans);
  }
  function pick() {
    if (!hand) return;
    hand.act();
    if (hand.stay) return;
    if (hand.kind === 'do') {
      hand = null;
      grasp = 0;
      return g.shell.offer('take', null);
    }
    sound.clang(0.4);
    if (hand.kind === 'sword') st.sword = 1;
    else st.wear |= hand.kind === 'helmet' ? WEAR.helmet : WEAR.plates;
    hand = null;
    grasp = 0;
    g.shell.offer('take', null);
  }
  return { within, make, pick };
}
