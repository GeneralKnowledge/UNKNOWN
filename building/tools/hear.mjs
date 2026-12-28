// Checks the way sound takes through doors: node building/tools/hear.mjs
import assert from 'assert';
import { carry } from '../../base/hear.js';
// Three rooms in a row, ten metres each, and a shortcut door from the first straight to the third.
const g = (a, b, c) => ({
  doors: r =>
    ({
      1: [
        { x: 10, y: 0, z: 0, to: 2, door: 0, open: a },
        { x: 0, y: 0, z: 30, to: 3, door: 1, open: c },
      ],
      2: [
        { x: 0, y: 0, z: 0, to: 1, door: 0, open: a },
        { x: 10, y: 0, z: 0, to: 3, door: 0, open: b },
      ],
      3: [
        { x: 0, y: 0, z: 0, to: 2, door: 1, open: b },
        { x: 5, y: 0, z: 5, to: 1, door: 1, open: c },
      ],
    })[r],
});
const ear = { room: 1, x: 0, y: 0, z: 0 },
  src = { room: 3, x: 5, y: 0, z: 0 };
let w = carry(g(1, 1, 1), src, ear);
assert.equal(w.metres, 25);
assert.deepEqual(w.at, [10, 0, 0]);
assert.equal(w.doors, 2);
assert.equal(w.shut, 0);
w = carry(g(0, 0, 1), src, ear);
assert.deepEqual(w.at, [0, 0, 30], 'goes round by the open door');
assert.equal(w.shut, 0);
w = carry(g(1, 0, 0), src, ear);
assert.equal(w.shut, 1);
assert.deepEqual(w.at, [10, 0, 0]);
assert.equal(carry(g(1, 1, 1), src, ear, { reach: 20 }), null);
assert.equal(carry(g(1, 1, 1), { ...src, room: 1 }, ear).metres, 5);
console.log('sound finds its way');
