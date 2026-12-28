// Where a game is kept between visits: one place in the browser's storage, with the number of the way it was written down. What is found there is
// never thrown away unread and never written over by something worse, and whoever plays is told when keeping fails. shell.js uses it for every game.
export const WORDS = {
  full: 'This browser has no room left for this game, so it is not being kept any more. What was kept before is still there.',
  shut: 'This browser keeps nothing for this page, so this game will be gone when the page is closed.',
  wrong: 'Something is wrong with this game, so it is not being kept. What was kept before is still there.',
  unread:
    'The game that was kept here could not be read. It has been put aside, not deleted, and a new one begins.',
  newer:
    'The game that was kept here comes from a newer version of this page. It has been put aside, not deleted, and a new one begins.',
};

export class Keep {
  // version: how the game writes itself down now. steps: steps[n] makes a state of version n into one of version n + 1; a state without a number is 0.
  // sound: is this a state one could go on with? Asked of what is read and of what is about to be written. store: anything like localStorage.
  constructor({ id, version = 0, steps = [], sound = () => true, store }) {
    Object.assign(this, { id, version, steps, sound });
    try {
      this.store = store ?? localStorage;
    } catch {
      this.store = null; // forbidden altogether
    }
    this.trouble = null; // a key of WORDS
  }
  read() {
    this.trouble = null;
    let text = null;
    try {
      text = this.store.getItem(this.id);
    } catch {
      this.trouble = 'shut';
    }
    if (text === null) return null;
    try {
      let s = JSON.parse(text);
      const from = s.version ?? 0;
      if (from > this.version) return this.aside('newer');
      for (let v = from; v < this.version; v++) s = this.steps[v]?.(s) ?? s;
      s.version = this.version;
      return this.sound(s) ? s : this.aside();
    } catch {
      return this.aside();
    }
  }
  // Out of the way of the next one, under another name. There is room, because it is taken from the first place before it is put in the second.
  aside(why = 'unread') {
    this.trouble = why;
    try {
      const { id, store } = this,
        text = store.getItem(id);
      if (text !== null) {
        store.removeItem(id);
        store.setItem(id + ' put aside', text);
      }
    } catch {
      /* then it can't be helped */
    }
    return null;
  }
  // state: a function that gives it. Returns whether it is kept now.
  write(state) {
    this.trouble = null;
    try {
      const s = { ...state(), version: this.version };
      if (!this.sound(s)) this.trouble = 'wrong';
      else {
        const text = JSON.stringify(s);
        try {
          this.store.setItem(this.id, text); // all of it or nothing: what was there stays if this fails
        } catch (e) {
          this.trouble = e?.name === 'QuotaExceededError' ? 'full' : 'shut';
        }
      }
    } catch (e) {
      console.error('This game could not be written down.', e);
      this.trouble = 'wrong';
    }
    return !this.trouble;
  }
}
