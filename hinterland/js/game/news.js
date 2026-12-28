// What the world lets the traveller know as it happens: one line at a time, at the foot of the picture.
const GATE = {
  enemy: ['“Shut it! Shut the gate! Get them!”', '“That is the one. Do not let them near the gate.”'],
  barred: [
    '“Not you. You know why.” The grille comes down.',
    '“We know who your friends are. The gate is shut.”',
  ],
  friend: ['“Let them through. That one is always let through.”', '“You are looked for. Go up, go up.”'],
  stranger: [
    'The guards look at you, and at your hands, and let you by.',
    '“Keep to the right on the ramps.”',
  ],
};

export function news(g) {
  const { hint, standing, peopled, cities, roads } = g;
  roads.onNews = (line, s = 6) => hint(line, s);
  for (const c of cities) {
    c.onNews = roads.onNews;
    c.onGate = kind => hint(GATE[kind][+(Math.random() < 0.5)], 6);
    c.onFell = (role, name) =>
      hint(
        role === 'ruler'
          ? `${name} is dead. For a moment nobody in ${c.title} makes a sound.`
          : `${name} is dead, and there is nobody to give the next order.`,
        7,
      );
  }
  standing.onTurn = (id, k, p) => {
    if (g.shell.playing)
      hint(
        {
          '-2': `${p.short} will attack you on sight now.`,
          '-1': `${p.short} will not have you near.`,
          0: `${p.short} ${standing.word(standing.of(id), p.many)}.`,
          1: `${p.short} ${standing.word(1, p.many)}. Those who hate them have heard.`,
        }[k],
        6,
      );
  };
  for (const p of peopled) p.people.onSay = (line, s) => hint(`“${line}”`, s);
}
