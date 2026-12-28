// What people and places are called. Each people has its own sounds, and its own words for a ford, a wood or a harbour,
// so a name on the map says who named it and why. Names here are inventions, not any real people's.
import { hash } from './sums.js';
const TONGUES = [
  { id: 'hal', people: ['Hallow folk', 'Hearthmen', 'Barrow folk'], he: [['Al', 'Ed', 'Wil', 'Os', 'Har', 'Tob', 'Cuth', 'Rad', 'God', 'Bram'], ['ric', 'win', 'mund', 'red', 'in', 'bert', 'ald', 'stan']], she: [['Ed', 'Mil', 'Hild', 'Wyn', 'Mar', 'Han', 'Aeth', 'Ros', 'Bren', 'Til'], ['a', 'ith', 'burg', 'wen', 'ne', 'red', 'ild', 'lin']],
    kin: [['Thorn', 'Ash', 'Mill', 'Hale', 'Row', 'Carr', 'Stone', 'Fen', 'Brook', 'Wick', 'Hart', 'Black', 'Long', 'Marsh', 'Reed', 'Crow'], ['er', 'ley', 'by', 'wood', 'man', 'field', 'worth', 'low']],
    land: { ford: ['ford'], mouth: ['mouth', 'haven'], coast: ['wick', 'strand'], lake: ['mere'], river: ['bourne', 'water'], hill: ['cliff', 'down'], wood: ['holt', 'hurst'], iron: ['delve'], salt: ['salterns'], field: ['ham', 'ton', 'stead'], inn: ['rest'], ruin: ['barrow'] }, old: 'Old ', fresh: 'New ' },
  { id: 'sk', people: ['Skerry folk', 'Grey Coast people', 'Ravn folk'], he: [['Hal', 'Tor', 'Ul', 'Sig', 'Ket', 'Ran', 'Orm', 'Ey', 'Bjar', 'Stig'], ['var', 'mar', 'ulf', 'rik', 'il', 'sten', 'ni', 'gard']], she: [['Sig', 'Ran', 'As', 'Gud', 'Ing', 'Tor', 'Yr', 'Sol', 'Hel', 'Dag'], ['rid', 'veig', 'a', 'run', 'unn', 'dis', 'ny', 'gerd']],
    kin: [['Skal', 'Hrafn', 'Vik', 'Storm', 'Ulv', 'Haug', 'Strand', 'Berg', 'Lund', 'Krag', 'Nes', 'Bran'], ['sen', 'dal', 'gaard', 'vik', 'stad', 'mo', 'rud', 'heim']],
    land: { ford: ['vad'], mouth: ['os', 'havn'], coast: ['vik', 'nes'], lake: ['vatn'], river: ['aa'], hill: ['fell', 'berg'], wood: ['skog', 'lund'], iron: ['malm'], salt: ['salt'], field: ['by', 'stad'], inn: ['skali'], ruin: ['haug'] }, old: 'Gammel ', fresh: 'Ny ' },
  { id: 'va', people: ['Valari', 'People of the Pass', 'Oriani'], he: [['Mar', 'Lu', 'Dor', 'Ser', 'Al', 'Cas', 'Ber', 'Ti', 'Ro', 'Gal'], ['ian', 'co', 'elio', 'gio', 'vano', 'tor', 'dan', 'mio']], she: [['Mar', 'Lu', 'El', 'Ser', 'Vi', 'Cas', 'Or', 'Ti', 'Ro', 'An'], ['ina', 'cia', 'ena', 'ola', 'etta', 'ara', 'isa', 'ella']],
    kin: [['Mont', 'Val', 'Cor', 'Bel', 'Fer', 'Sal', 'Or', 'Tar', 'Ven', 'Cast'], ['ari', 'elli', 'ano', 'oro', 'ese', 'ini', 'esca', 'alto']],
    land: { ford: ['guado'], mouth: ['foce', 'porto'], coast: ['riva', 'marina'], lake: ['lago'], river: ['riva', 'acqua'], hill: ['monte', 'colle'], wood: ['bosco', 'selva'], iron: ['ferro'], salt: ['salina'], field: ['campo', 'villa'], inn: ['sosta'], ruin: ['mura'] }, old: 'Vecchia ', fresh: 'Nova ' },
  { id: 'ti', people: ['Tisheni', 'Reed people', 'Anukai'], he: [['Ka', 'To', 'Shen', 'Ari', 'Nu', 'Be', 'Ta', 'Isho', 'Mek', 'Du'], ['ran', 'ku', 'eth', 'mo', 'shai', 'ren', 'tash', 'vek']], she: [['Ani', 'Sha', 'Ne', 'Ti', 'Ki', 'Ula', 'Ma', 'Esh', 'Ye', 'Lo'], ['ra', 'shi', 'neth', 'mai', 'la', 'veh', 'sun', 'tai']],
    kin: [['Tash', 'Oru', 'Ken', 'Ishi', 'Mar', 'Hesh', 'Dau', 'Sen', 'Uru', 'Neb'], ['ai', 'eth', 'un', 'amar', 'eki', 'oth', 'ani', 'ur']],
    land: { ford: ['tesh'], mouth: ['mara'], coast: ['shuri', 'anu'], lake: ['ul'], river: ['nahr'], hill: ['kesh'], wood: ['daru'], iron: ['zub'], salt: ['mel'], field: ['kar', 'eshi'], inn: ['hana'], ruin: ['tel'] }, old: 'Ura ', fresh: 'Sha ' },
  { id: 'gw', people: ['Cwmry of the Glens', 'Aderyn', 'Glen people'], he: [['Bren', 'Cad', 'Gwil', 'Em', 'Llew', 'Ri', 'Tal', 'Mad', 'Ow', 'Ier'], ['an', 'oc', 'ym', 'rys', 'ain', 'wyn', 'og', 'en']], she: [['Bran', 'Car', 'Gwen', 'Eir', 'Non', 'Mor', 'Tes', 'Ang', 'Low', 'Rhi'], ['wen', 'ys', 'ra', 'lian', 'wyth', 'fan', 'edd', 'an']],
    kin: [['Pen', 'Tre', 'Gor', 'Mad', 'Lan', 'Cae', 'Bod', 'Mor', 'Gwer', 'Car'], ['ryn', 'gan', 'wyn', 'ddoc', 'lan', 'arth', 'eth', 'aeron']],
    land: { ford: ['ryd'], mouth: ['aber'], coast: ['traeth', 'porth'], lake: ['lyn'], river: ['avon'], hill: ['pen', 'bryn'], wood: ['coed'], iron: ['mwyn'], salt: ['halen'], field: ['maes', 'tre'], inn: ['llety'], ruin: ['caer'] }, old: 'Hen ', fresh: 'Newydd ', first: true },
];
const pick = (l, h) => l[h % l.length];
export const tongues = r => r.mix(TONGUES.map((_, i) => i));
export const peopleName = (t, h) => pick(TONGUES[t].people, h);
export const given = (t, female, h) => { const [a, b] = TONGUES[t][female ? 'she' : 'he']; return pick(a, h) + pick(b, h >>> 9); };
export const family = (t, h) => { const [a, b] = TONGUES[t].kin; return pick(a, h) + pick(b, h >>> 9); };
// A place is named by what is there and by who came: "Alricsford", or a word for the look of it.
const LOOK = { hal: ['Alder', 'White', 'Long', 'Gull', 'Oak', 'Red', 'Win', 'Hare', 'Elm', 'Stan', 'Cold', 'Honey'], sk: ['Hvit', 'Sand', 'Bjork', 'Orn', 'Kald', 'Grim', 'Lys', 'Sten', 'Rug', 'Sel'], va: ['bianca', 'rossa', 'lunga', 'chiara', 'alta', 'verde', 'fredda', 'piana', 'bella', 'scura'], ti: ['Asha', 'Oro', 'Heth', 'Luma', 'Sekh', 'Nare', 'Ubi', 'Tama', 'Ishe', 'Beru'], gw: ['wen', 'goch', 'las', 'ddu', 'mawr', 'fach', 'garw', 'deg', 'hir', 'felin'] };
export function placeName(t, why, founder, h, used) {
  const T = TONGUES[t]; for (let n = 0; ; n++) { const g = hash(h, n), end = pick(T.land[why] ?? T.land.field, g >>> 4), look = pick(LOOK[T.id], g >>> 11); let s;
    if (T.id === 'va') s = end[0].toUpperCase() + end.slice(1) + (n > 3 || g % 3 === 0 ? ' di ' + founder : ' ' + look);
    else if (T.first) s = end[0].toUpperCase() + end.slice(1) + (g % 3 === 0 ? ' ' + founder : look);
    else s = (g % 5 < 2 ? founder + (T.id === 'hal' && !founder.endsWith('s') ? 's' : '') : look) + end;
    if (n > 30) s = T.fresh + s; if (!used.has(s) || n > 60) { used.add(s); return s; } }
}
export const oldName = (t, s) => TONGUES[t].old + s;
