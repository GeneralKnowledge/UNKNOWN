// Lets several games stand on one map. Each game says where its own ground begins with origin(), asks fits() before it puts anything
// somewhere, and hands its height through laid(), so that another game's ground can run into it. On its own, a game has the whole map.
// A map of several fills `where` in before any of them is loaded.
export const where = { at: {}, fits: null, over: null, more: {} };
export const origin = game => where.at[game] ?? [0, 0];
export const fits = (game, x, z, r = 0) => !where.fits || where.fits(game, x, z, r);
export const laid = (game, x, z, h, T) => (where.over ? where.over(game, x, z, h, T) : h);
// Whether a whole square of a game's own country lies inside what is its. inset: how much at the edges may be somebody else's.
export const holds = (game, X, Z, size, inset = 600) => {
  if (!where.fits) return true;
  const e = [inset, size / 2, size - inset];
  return e.every(a => e.every(b => where.fits(game, X + a, Z + b, 0)));
};
