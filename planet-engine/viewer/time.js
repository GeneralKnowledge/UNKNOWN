// Marks for a time axis, for a history of a few million years as well as for one of billions.
const BILLION = 1e9, MILLION = 1e6;
const plain = (x) => String(Number(x.toPrecision(3)));

/** The length of a history in words, short ones for a narrow screen. */
export const span = (t, narrow = false) => (t >= BILLION ? `${plain(t / BILLION)} ${narrow ? 'bn' : 'billion years'}` : `${plain(t / MILLION)} ${narrow ? 'm' : 'million years'}`);

/** Round moments between start and end: [years, label] each. The end has a label of its own, see `span`. */
export function ticks(start, end, most = 6) {
  const unit = end >= BILLION ? BILLION : MILLION, rough = (end - start) / most, power = 10 ** Math.floor(Math.log10(rough));
  let step = [1, 2, 5, 10].map((k) => k * power).find((k) => k >= rough);
  if (unit === BILLION && end - start > 2.5 * BILLION) step = BILLION;
  const marks = [];
  for (let k = Math.ceil(start / step - 1e-9); k * step < end * 0.999; k++) marks.push([k * step, plain(k * step / unit)]);
  return marks;
}
