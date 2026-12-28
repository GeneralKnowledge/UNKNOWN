// Puts what one part of the game offers on `g`, the one object they all share. A part is a function that is given g, keeps what is its own to
// itself, and gives back what the others may use. A getter stays a getter: so a number that changes can be read by all and written only by
// the part it belongs to.
export function join(g, offers) {
  for (const [k, d] of Object.entries(Object.getOwnPropertyDescriptors(offers))) {
    if (k in g) throw Error(`Two parts of the game both offer "${k}".`);
    Object.defineProperty(g, k, d);
  }
  return g;
}
