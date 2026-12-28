// What kinds of room the building is made of, as far as its geography cares: how many doors each can have and
// where it is found. What they look like is in rooms.js, which this file knows nothing about.
// Doors 0 and 1 of a corridor and a corner are its two ends; of stairs and a well, the top and the bottom.
export const KINDS = {
  landing: { name: 'The Landing', doors: [8, 8] },
  corridor: { name: 'Corridor', doors: [2, 6] },
  corner: { name: 'Corner', doors: [2, 3] },
  junction: { name: 'Junction', doors: [3, 4] },
  stairs: { name: 'Stairs', doors: [2, 3] },
  well: { name: 'Stairwell', doors: [2, 4] },
  office: { name: 'Office', doors: [2, 5] },
  waiting: { name: 'Waiting room', doors: [2, 4] },
  archive: { name: 'Archive', doors: [2, 5] },
  sitting: { name: 'Sitting room', doors: [2, 4] },
  bedroom: { name: 'Bedroom', doors: [1, 2] },
  washroom: { name: 'Washroom', doors: [1, 2] },
  plant: { name: 'Plant room', doors: [2, 5] },
  store: { name: 'Store', doors: [2, 4] },
  baths: { name: 'Baths', doors: [2, 4] },
  hall: { name: 'Hall', doors: [4, 8] },
};
// What a ward is mostly made of. The numbers are weights.
export const WARDS = {
  offices: {
    name: 'Offices',
    mix: { corridor: 5, junction: 2, office: 6, waiting: 2, archive: 2, washroom: 1, stairs: 1, hall: 1 },
  },
  lodgings: {
    name: 'Lodgings',
    mix: { corridor: 6, junction: 1, corner: 1, sitting: 5, bedroom: 4, washroom: 1, stairs: 1, well: 1 },
  },
  works: {
    name: 'Works',
    mix: { corridor: 3, junction: 2, plant: 6, store: 5, stairs: 1, well: 2, office: 1 },
  },
  halls: {
    name: 'Halls',
    mix: { corridor: 3, junction: 2, hall: 4, waiting: 3, archive: 4, well: 1, corner: 1 },
  },
  bathhouse: {
    name: 'Bathhouse',
    mix: { corridor: 4, baths: 6, washroom: 3, junction: 2, corner: 1, stairs: 1, waiting: 1 },
  },
};
