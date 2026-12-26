// What the test that plays by itself goes through, in order.
export function tour({ st, skies, quality, STOPS, visit, view, update, hands }) {
  const to = (name, T = 0.14, sky = 'fair') => () => { skies.set(sky); skies.jump(); const p = STOPS.find(s => s[0] === name)[1](); if (!p) visit(null); st.T = T; visit({ ...p, T }); };
  const drawn = (name, k) => { let was; return { name, set() { to('Under the aqueduct')(); was = { auto: quality.auto, name: quality.name, cut: { ...quality.cut } }; quality.auto = false; quality.use(k); update(0); }, end() { quality.use(was.name === 'own' ? 'medium' : was.name); quality.cut = was.cut; quality.push(); quality.auto = was.auto; } }; };
  return [
    ...STOPS.map(([name]) => ({ name, set: to(name) })),
    { name: 'Sunrise in mist', set: to('The bridge', 0.02, 'misty') }, { name: 'Sunset by the river', set: to('The bridge', 0.605) }, { name: 'Night', set: to('The gate', 0.8) }, { name: 'Rain', set: to('Under the aqueduct', 0.25, 'rain') }, { name: 'Broken cloud', set: to('The seat above the valley', 0.3, 'broken') },
    { name: 'Resting while a day goes by', go: 'stay', seconds: 9, set() { to('The seat above the valley', 0.45)(); hands().resting = true; }, end() { hands().resting = false; } },
    { name: "Through the traveller's eyes", set() { to('Under the aqueduct')(); view(true); }, end: () => view(false) },
    drawn('With less drawn', 'low'), drawn('With everything drawn', 'high'),
    { name: 'A long run through the meadow', go: 'jog', seconds: 18, set: to('Under the aqueduct') },
  ];
}
