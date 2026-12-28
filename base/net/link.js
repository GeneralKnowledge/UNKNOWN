// The line between a page and whoever runs the world: over the network, or straight to one in the same page.
export class Link {
  // hear(data): Uint8Array or a parsed object. state(what): 'open', 'lost', 'refused'.
  constructor(hear, state) {
    Object.assign(this, { hear, state, open: false, tries: 0, up: 0, down: 0 });
  }
  dial(url) {
    this.url = url;
    this.closed = false;
    const s = (this.s = new WebSocket(url));
    s.binaryType = 'arraybuffer';
    s.onopen = () => {
      this.open = true;
      this.tries = 0;
      this.state('open');
    };
    s.onmessage = e => {
      const text = typeof e.data === 'string';
      this.down += text ? e.data.length : e.data.byteLength;
      this.hear(text ? JSON.parse(e.data) : new Uint8Array(e.data));
    };
    s.onclose = e => {
      if (this.s !== s) return;
      this.open = false;
      if (this.closed) return;
      if (e.code >= 4000) return this.state('refused', e.reason);
      this.state('lost');
      setTimeout(() => !this.closed && this.dial(url), Math.min(8000, 500 * 2 ** this.tries++));
    };
  }
  // host: { join(send) } gives { hear(data), leave() }, as the server's room does.
  near(host) {
    let up = true;
    this.closed = false;
    const c = host.join(d => up && this.hear(d instanceof Uint8Array ? d : JSON.parse(d)));
    this.s = {
      send: d => c.hear(d instanceof Uint8Array ? d : JSON.parse(d)),
      close: () => {
        up = false;
        c.leave();
      },
      bufferedAmount: 0,
    };
    this.open = true;
    this.state('open');
  }
  send(d) {
    if (!this.open) return;
    const x = d instanceof Uint8Array ? d : JSON.stringify(d);
    this.up += x.length;
    this.s.send(x);
  }
  close() {
    this.closed = true;
    this.open = false;
    this.s?.close();
  }
}
