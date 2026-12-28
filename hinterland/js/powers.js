// The great powers of the map, and who hates whom. Every village's people belong to one by what they are and want (base/standing.js).
export const POWERS = {
  hand: {
    name: 'the Open Hand',
    short: 'The Open Hand',
    is: d => d.sort === 'cult',
    hates: { creed: 0.7, throne: 0.2 },
    likes: {},
  },
  throne: {
    name: 'the Throne of Meridian',
    short: 'The Throne',
    is: d =>
      !d.commons &&
      (d.throne ||
        d.sort === 'hold' ||
        d.sort === 'warden' ||
        (d.kin !== 'machine' && !d.wants?.apart && !d.wants?.creed && (d.wants?.rule ?? 0) > 0.45)),
    hates: { takers: 1, green: 0.55, free: 0.3 },
    likes: { works: 0.4 },
  },
  free: {
    name: 'the Commons of Hartholm',
    short: 'The Commons',
    is: d =>
      d.commons || ['trader', 'pedlar', 'free', 'north'].includes(d.sort) || (d.wants?.free ?? 0) > 0.5,
    hates: { takers: 0.5, throne: 0.3 },
    likes: { green: 0.3 },
  },
  creed: {
    name: 'the Listening Creed',
    short: 'The Creed',
    is: d => (d.wants?.creed ?? 0) > 0.5,
    hates: { works: 0.9, takers: 0.3 },
    likes: { free: 0.2 },
  },
  works: {
    name: 'the Works',
    short: 'The Works',
    is: d => d.kin === 'machine',
    hates: { creed: 0.9, green: 0.45 },
    likes: { throne: 0.4 },
  },
  green: {
    name: 'the Green Oath',
    short: 'The Green Oath',
    is: d => (d.wants?.wood ?? 0) > 0.5,
    hates: { throne: 0.55, works: 0.45 },
    likes: { free: 0.3 },
  },
  takers: {
    name: 'the Takers',
    short: 'The Takers',
    many: true,
    wicked: true,
    is: d => d.sort === 'outlaw' || !!d.taker,
    hates: { throne: 1, free: 0.5, creed: 0.3 },
    likes: {},
  },
};
