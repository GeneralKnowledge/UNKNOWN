// Runs beside the page, on the sound thread: takes the microphone in, and gives it out in scraps of 40 ms at the rate asked for.
class Mic extends AudioWorkletProcessor {
  constructor() {
    super();
    this.rate = 48000;
    this.at = 0;
    this.sum = 0;
    this.n = 0;
    this.out = new Float32Array(1920);
    this.k = 0;
    this.port.onmessage = e => {
      this.rate = e.data;
      this.out = new Float32Array(Math.round(this.rate * 0.04));
      this.k = 0;
      this.at = 0;
      this.sum = 0;
      this.n = 0;
    };
  }
  process([[x]]) {
    if (!x) return true;
    const step = this.rate / sampleRate;
    for (let i = 0; i < x.length; i++) {
      this.sum += x[i];
      this.n++;
      this.at += step;
      while (this.at >= 1) {
        this.at -= 1;
        this.last = this.n ? this.sum / this.n : (this.last ?? 0);
        this.sum = 0;
        this.n = 0;
        this.out[this.k++] = this.last;
        if (this.k === this.out.length) {
          this.port.postMessage(this.out.slice());
          this.k = 0;
        }
      }
    }
    return true;
  }
}
registerProcessor('mic', Mic);
