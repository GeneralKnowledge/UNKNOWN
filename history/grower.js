// Grows a world out of the way of the page, and sends it back finished.
import { Years, SPAN } from './years.js';
import { plain } from './keep.js';
onmessage = ({ data }) => { const w = new Years(data); for (let i = 0; i < SPAN; i++) { w.step(); if (i % 15 === 14) postMessage({ at: i + 1 }); } postMessage({ done: plain(w) }); };
