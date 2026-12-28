// Keeping a game (base/keep.js) when everything goes well, and when it does not.
import './hooks.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
const { Keep } = await import('base/keep.js');

// A browser's storage with only so much room.
function shelf(room = Infinity) {
  const m = new Map();
  return {
    m,
    getItem: k => m.get(k) ?? null,
    removeItem: k => void m.delete(k),
    setItem(k, v) {
      let n = v.length;
      for (const [o, t] of m) if (o !== k) n += t.length;
      if (n > room) throw Object.assign(Error('no room'), { name: 'QuotaExceededError' });
      m.set(k, v);
    },
  };
}
const keep = (store, more = {}) =>
  new Keep({ id: 'g', store, version: 2, steps: [s => ({ ...s, one: 1 }), s => void (s.two = 2)], ...more });

test('what is written is read again', () => {
  const store = shelf();
  assert.ok(keep(store).write(() => ({ x: 4 })));
  assert.deepEqual(keep(store).read(), { x: 4, version: 2 });
});
test('nothing there is no trouble', () => {
  const k = keep(shelf());
  assert.equal(k.read(), null);
  assert.equal(k.trouble, null);
});
test('older games are brought up to date, one step after the other', () => {
  const store = shelf();
  store.setItem('g', '{"x":1}');
  assert.deepEqual(keep(store).read(), { x: 1, one: 1, two: 2, version: 2 });
  store.setItem('g', '{"x":1,"version":1}');
  assert.deepEqual(keep(store).read(), { x: 1, two: 2, version: 2 });
});
test('what cannot be read is put aside and not written over', () => {
  for (const [text, why, more] of [
    ['{"x":1', 'unread'],
    ['{"x":1,"version":9}', 'newer'],
    ['{"x":null}', 'unread', { sound: s => Number.isFinite(s.x) }],
    [
      '{"x":1}',
      'unread',
      {
        steps: [
          () => {
            throw Error('no');
          },
        ],
      },
    ],
  ]) {
    const store = shelf(30),
      k = keep(store, more);
    store.setItem('g', text);
    assert.equal(k.read(), null);
    assert.equal(k.trouble, why);
    assert.equal(store.getItem('g put aside'), text);
    assert.equal(store.getItem('g'), null);
  }
});
test('no room: the last good one stays, and it says so', () => {
  const store = shelf(60),
    k = keep(store);
  assert.ok(k.write(() => ({ x: 1 })));
  assert.equal(
    k.write(() => ({ x: 'y'.repeat(99) })),
    false,
  );
  assert.equal(k.trouble, 'full');
  assert.equal(keep(store).read().x, 1);
  assert.ok(k.write(() => ({ x: 2 })));
  assert.equal(k.trouble, null);
});
test('a broken state does not take the place of a good one', t => {
  t.mock.method(console, 'error', () => {});
  const store = shelf(),
    k = keep(store, { sound: s => Number.isFinite(s.x) });
  k.write(() => ({ x: 1 }));
  k.write(() => ({ x: NaN }));
  assert.equal(k.trouble, 'wrong');
  k.write(() => {
    throw Error('no');
  });
  assert.equal(k.trouble, 'wrong');
  assert.equal(k.read().x, 1);
});
test('a browser that keeps nothing', () => {
  const no = () => {
      throw Error('SecurityError');
    },
    k = keep({ getItem: no, setItem: no, removeItem: no });
  assert.equal(k.read(), null);
  assert.equal(k.trouble, 'shut');
  assert.equal(
    k.write(() => ({ x: 1 })),
    false,
  );
  assert.equal(k.trouble, 'shut');
});
