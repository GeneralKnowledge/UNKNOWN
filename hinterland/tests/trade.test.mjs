// Carts, gangs, cities and wars over the whole map (base/trade.js), with nobody watching.
import './hooks.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wrong, copy } from './hooks.mjs';
const { Trade, TIERS } = await import('base/trade.js'),
  { Ledger } = await import('base/ledger.js'),
  { YEAR } = await import('base/world.js'),
  { net } = await import('hinterland/js/roads.js');

const set = net(),
  begun = (seed, days = 0) => {
    const t = new Trade(set, new Ledger(), seed);
    t.advance(days);
    return t;
  },
  all = t => JSON.stringify([t.s, t.ledger.s]),
  again = t => new Trade(set, new Ledger(copy(t.ledger.s)), 0, copy(t.s));

test('the same seed goes the same way, in one go or a little at a time', () => {
  const a = begun(4, 150),
    b = begun(4);
  for (let d = 0; d <= 150; d += 0.37) b.advance(d);
  b.advance(150);
  assert.equal(all(a), all(b));
  assert.notEqual(all(a), all(begun(5, 150)));
});
test('what was saved goes on as if it had not been, whatever was going on', () => {
  for (const seed of [1, 2, 3])
    for (let d = 20.4; d < 200; d += 23.71) {
      const a = begun(seed, d),
        b = again(a);
      a.advance(d + 12);
      b.advance(d + 12);
      assert.equal(all(a), all(b), `world ${seed}, saved on day ${d}`);
    }
});
test('six years in three worlds, and every number is still one', () => {
  for (const seed of [1, 2, 3]) {
    const t = begun(seed, 6 * YEAR);
    assert.equal(wrong(t.s), null);
    assert.ok(JSON.stringify(t.s).length < 80e3);
    for (const S of Object.values(t.s.sides))
      assert.ok(S.men >= 0 && S.men <= 220 && S.arms >= 0, `${S.men} men, ${S.arms} arms`);
    for (const N of Object.values(t.s.nodes)) for (const k in N.stock) assert.ok(N.stock[k] > -0.001, k);
    assert.ok(t.s.tally.sold > t.s.tally.lost, 'most carts get there');
  }
});
test('making up a name for a mission changes nothing in the world', () => {
  const a = begun(8, 30),
    b = begun(8, 30);
  for (let i = 0; i < 9; i++) b.name('told');
  a.advance(90);
  b.advance(90);
  delete b.s.luck.told;
  assert.equal(all(a), all(b));
});

// Two companies of one's own choosing, somewhere in the open, and one of them beaten.
const SIDE = set.nodes.find(n => n.kind === 'city').side,
  seat = set.sides[SIDE].seat;
const town = side => set.nodes.find(n => n.kind === 'town' && n.side === side);
function beaten(t, lost, won) {
  const f = t.fight(won, lost);
  for (let i = 0; i < 200 && t.s.fights.includes(f); i++) t.round(f);
  assert.ok(!t.s.fights.includes(f), 'it is over');
}
const quiet = t => {
    t.s.gangs = [];
    t.s.parties = [];
    t.s.scenes = [];
    return t;
  },
  gang = (t, n, tier, load) => {
    const men = Array.from({ length: n }, (_, i) => ({ i: 9000 + i, n: 'X', tier, hp: TIERS[tier].hp })),
      home = set.lairs[0],
      g = {
        id: 'g99',
        name: 'the test',
        men,
        x: home[0],
        z: home[1],
        loot: 0,
        hoard: {},
        bold: 1,
        next: 1e9,
      },
      at = t.node[seat],
      p = {
        id: 999,
        kind: 'gang',
        side: 'gang',
        gang: g.id,
        men,
        load,
        x: at.x,
        z: at.z,
        px: at.x,
        pz: at.z,
        wait: 0,
        from: null,
      };
    t.s.gangs.push(g);
    t.s.parties.push(p);
    return p;
  };

test('soldiers who run are soldiers again when they get home', () => {
  const t = quiet(begun(1, 10)),
    S = t.s.sides[SIDE],
    p = t.fitOut(SIDE, 10, 3, 'patrol', t.node[seat], {
      to: town(SIDE).id,
    }),
    arms = S.arms;
  for (const m of p.men.slice(3)) m.hp = 0.01;
  beaten(t, p, gang(t, 30, 4, {}));
  if (p.men.length) {
    const men = S.men;
    assert.equal(p.kind, 'flight');
    t.advance(t.day + 0.1);
    assert.ok(!t.party(p.id), 'they are home');
    assert.equal(S.men, men + p.men.length);
    assert.ok(S.arms > arms);
  }
});
test('what guards win back from a gang gets to somebody', () => {
  const t = quiet(begun(1, 10)),
    G = gang(t, 1, 1, { wares: 20 }),
    p = t.fitOut(SIDE, 10, 4, 'patrol', t.node[seat], { to: town(SIDE).id });
  G.men[0].hp = 0.01;
  beaten(t, G, p);
  assert.equal(p.load.wares, 20);
  Object.assign(p, { homeward: true, legs: null, goal: [p.x, p.z], to: seat });
  const had = t.s.nodes[seat].stock.wares;
  t.advance(t.day + 0.02);
  assert.ok(!t.party(p.id));
  assert.ok(t.s.nodes[seat].stock.wares >= had + 20);
});
test('those who defend their own town do not become soldiers of the city', () => {
  const t = quiet(begun(1, 10)),
    other = t.sides.find(s => s !== SIDE),
    at = town(other),
    men = t.s.sides[other].men;
  t.s.war = { of: [SIDE, other], since: t.day };
  const p = t.fitOut(SIDE, 6, 1, 'host', t.node[seat], { to: at.id });
  p.men.forEach(m => (m.hp = 0.01));
  Object.assign(p, { x: at.x, z: at.z, legs: null, goal: [at.x, at.z] });
  t.advance(t.day + 0.1);
  assert.ok(!t.party(p.id) || p.homeward, 'the host is beaten');
  assert.ok(t.ledger.deeds({ kind: 'fight', by: other }, 1).length, 'by the people of the town');
  assert.equal(t.s.sides[other].men, men);
});
