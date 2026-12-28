// A page to read, laid over a paused game: headings, lines and small print. Open it with shell.aside(leaf).
//   new Leaf({ title, lines: () => [{ head } | { text, small, mark: -1..1 } | { act: [label, f], quiet }], onShut })
// mark draws a bar for how good or bad something is. lines() is asked each time it is opened, so it is always up to date.
const $ = (tag, o = {}, ...kids) => {
  const e = Object.assign(document.createElement(tag), o);
  e.append(...kids);
  return e;
};
if (!document.getElementById('leaf-style'))
  document.head.append(
    $('style', {
      id: 'leaf-style',
      textContent: `.leaf{position:fixed;inset:0;z-index:30;overflow:auto;-webkit-overflow-scrolling:touch;touch-action:pan-y;background:rgba(18,16,14,.93);color:#e9e2d3;padding:calc(18px + env(safe-area-inset-top)) max(20px,calc(50vw - 330px)) calc(40px + env(safe-area-inset-bottom));font:16px/1.5 Georgia,serif}.leaf[hidden]{display:none}.leaf h2{font-size:22px;font-weight:normal;margin:0 90px 14px 0}.leaf h3{font-size:16px;font-weight:normal;color:#d8b77a;margin:22px 0 4px}.leaf p{margin:3px 0}.leaf small{display:block;color:#b3a994;font-size:14px;margin:0 0 6px}.leaf .shut{position:fixed;top:calc(14px + env(safe-area-inset-top));right:max(18px,calc(50vw - 330px));min-height:44px;min-width:70px}.leaf div>button{display:block;margin:10px 0;min-height:44px;max-width:100%;text-align:left}.leaf .bar{position:relative;height:6px;background:#3a342b;border-radius:3px;margin:5px 0 3px}.leaf .bar i{position:absolute;top:0;bottom:0;border-radius:3px}`,
    }),
  );
export class Leaf {
  constructor({ title, lines, onShut }) {
    this.lines = lines;
    this.el = $('section', { className: 'leaf', hidden: true });
    this.el.setAttribute('role', 'dialog');
    this.el.setAttribute('aria-label', title);
    this.body = $('div');
    this.onShut = onShut;
    this.el.append(
      $('h2', { textContent: title }),
      $('button', { className: 'shut quiet', textContent: 'Close', onclick: onShut }),
      this.body,
    );
    document.body.append(this.el);
    addEventListener(
      'keydown',
      e => {
        if (!this.el.hidden && e.code === 'Escape') {
          e.stopImmediatePropagation();
          onShut();
        }
      },
      true,
    );
    for (const n of ['pointerdown', 'touchstart', 'wheel'])
      this.el.addEventListener(n, e => e.stopPropagation(), { passive: true });
  }
  start() {
    this.body.replaceChildren(
      ...this.lines().flatMap(l => {
        if (l.head) return [$('h3', { textContent: l.head })];
        if (l.act)
          return [
            $('button', { className: l.quiet ? 'quiet' : '', textContent: l.act[0], onclick: l.act[1] }),
          ];
        const o = [$('p', { textContent: l.text })];
        if (l.mark !== undefined) {
          const i = $('i'),
            m = Math.max(-1, Math.min(1, l.mark));
          i.style.cssText = `left:${50 + Math.min(0, m) * 50}%;width:${Math.max(1, Math.abs(m) * 50)}%;background:${m < -0.15 ? '#b5533c' : m > 0.15 ? '#7f9c56' : '#8d8371'}`;
          o.push($('div', { className: 'bar' }, i));
        }
        if (l.small) o.push($('small', { textContent: l.small }));
        return o;
      }),
    );
    this.el.scrollTop = 0;
  }
  stop() {}
}
