// Heavy sums done beside the game, so that no frame waits for them. The file answers messages { id, ... } with { id, ... }.
// Some pages may not start a helper from a file: then it is started from a copy in memory, and where that is refused too
// the sums are done here, one at a time. Whoever asks need not know which.
export class Helper {
  // file: the helper's address, which must import nothing. alone(message): the same sums, done here. answer(reply): called with each reply.
  constructor(file, alone, answer) {
    Object.assign(this, { alone, answer });
    this.open = new Map();
    this.how = 'file';
    this.#start(file, () => this.#copy(file));
  }
  ask(message) {
    this.open.set(message.id, message);
    if (this.how === 'here') this.#here(message);
    else this.worker?.postMessage(message);
  }
  #start(address, lost) {
    try {
      const w = (this.worker = new Worker(address, { type: 'module' }));
      w.onerror = e => {
        e.preventDefault?.();
        if (this.worker !== w) return;
        w.terminate();
        this.worker = null;
        lost();
      };
      w.onmessage = e => {
        if (this.open.delete(e.data.id)) this.answer(e.data);
      };
      for (const m of this.open.values()) w.postMessage(m); // those asked while there was nobody to ask
    } catch {
      this.worker = null;
      lost();
    }
  }
  #copy(file) {
    this.how = 'copy';
    fetch(file)
      .then(r => {
        if (!r.ok) throw 0;
        return r.blob();
      })
      .then(b =>
        this.#start(URL.createObjectURL(new Blob([b], { type: 'text/javascript' })), () => this.#give()),
      )
      .catch(() => this.#give());
  }
  #give() {
    this.how = 'here';
    for (const m of [...this.open.values()]) this.#here(m);
  }
  #here(m) {
    setTimeout(() => {
      if (this.open.delete(m.id)) this.answer(this.alone(m));
    }, 0);
  }
}
