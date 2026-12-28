// One part of the country: a land, a city, the roads with whoever is on them. The game (js/game/country.js) asks the same things of all of
// them, whether they have an answer or not; what a part has nothing to say to is answered here.
// A part has a stage of its own (`stage`), which can be put to sleep when nobody is near, and mostly `people` and `homes`.
export class Part {
  // Has it caught up with today, so that it can be looked at?
  get ready() {
    return true;
  }
  // Whatever stands near enough to be bumped into, as the walker wants it.
  around() {
    return [];
  }
  // A little of the building, while somebody walks; `all`: everything at once.
  tend() {}
  // The same before the game begins, when only the days have to be caught up with.
  prepare() {
    this.tend(0, false);
  }
  update() {}
  // How loud its water is: { river, fall }, or nothing.
  sound() {
    return null;
  }
  // Days have gone by at once.
  advance() {}
  // It has gone out of sight.
  hide() {}
  // How much of it is drawn, 0..1: its people and plants, and its clouds.
  amount() {}
  clouds() {}
  // What it needs to go on from here another day. load() with nothing begins afresh.
  save() {}
  load() {}
  clear() {}
}
