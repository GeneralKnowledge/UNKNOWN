// The title, the menu under it, and the buttons and keys.
import { Shell } from 'base/shell.js';
import { YEAR } from 'base/world.js';
import { WEAR } from 'base/crowd.js';
import { PACE } from 'base/gait.js';
import { Flight, Signs } from 'base/fly.js';
import { show } from 'base/bench.js';
import * as atlas from '../atlas.js';
import { sample, water } from '../map.js';
import { ERG } from '../lands.js';
import { Friends } from '../friends.js';
import { VERSION, STEPS, sound as sane } from './state.js';

export function menu(g) {
  const { stage, st, sound, weather, skies, air, look, old, quality, fight, places } = g,
    { visit, view, pass, up, nightWalk } = g;
  const list = l =>
      l.map(([n, f]) => [
        n,
        () =>
          shell.blink(() => {
            const p = f();
            if (p) visit(p);
          }),
      ]),
    clock1 = T => {
      st.T = Math.floor(st.T) + T + (T < st.T % 1 ? 1 : 0);
      st.night = null;
      stage.frame = 0;
      g.jumped();
    };
  const call = l =>
    l.map(([n, k]) => [
      n,
      () => {
        if (air.dry < 0.75) return shell.hint('That only comes where there is sand.', 5);
        weather.start(k, true);
      },
    ]);
  const shell = new Shell({
    id: 'hinterland-1',
    version: VERSION,
    steps: STEPS,
    sound: sane,
    title: 'Hinterland',
    line: 'Every road you have not taken starts here.',
    touchHow:
      'Left thumb walks, and further out goes faster. Right thumb looks. Tap the left side twice to keep walking. Stop beside people and they may talk. Strike when you have to. Hold Rest and time passes.',
    keysHow:
      'W A S D to walk, Shift to go faster, F to keep walking. The mouse looks, and its button or E strikes. T takes what lies at your feet. V changes the view, M is the map and G flies. Hold R to rest while time passes. Escape pauses.',
    look: (dx, dy) => {
      look.since = 0;
      st.yaw -= dx;
      st.pitch = Math.max(-1.5, Math.min(1.5, st.pitch - dy));
    },
    onPlay: () => {
      sound.vol = shell.prefs.vol;
      sound.start();
    },
    onPause: () => sound.mute(true),
    report: () => stage.report(),
    test: Friends.wanted() ? undefined : () => g.tester,
    acts: [
      { id: 'strike', label: 'Strike', key: 'KeyE', click: true, press: () => fight.strike() },
      { id: 'take', label: 'Take', key: 'KeyT', hidden: true, press: g.pick },
      { id: 'make', label: 'Build', key: 'KeyB', hidden: true, press: g.make },
    ],
    extras: [
      {
        label: 'The whole world',
        buttons: [
          [
            'You, and the world',
            () => {
              shell.aside(g.leaf);
              return 'stay';
            },
          ],
          [
            'The map',
            () => {
              shell.aside(g.chart);
              return 'stay';
            },
          ],
          [
            'Fly',
            () => {
              if (!g.flight.on) up();
            },
            () => g.flight.on,
          ],
        ],
      },
      {
        label: 'The view',
        buttons: [
          ['Behind the traveller', () => view(false), () => !st.first],
          ["Through the traveller's eyes", () => view(true), () => st.first],
        ],
        sliders: [
          ['How far back', 3, 16, () => st.back, v => (st.back = v)],
          ['How high', -2, 6, () => st.high, v => (st.high = v)],
        ],
      },
      ...places.map(p => ({ label: `Go to: ${p.label}`, fold: true, buttons: list(p.list) })),
      {
        label: 'Go away, and come back here after',
        buttons: [
          ['A season', YEAR / 4],
          ['A year', YEAR],
          ['Five years', YEAR * 5],
        ].map(([n, d]) => [n, () => shell.blink(() => pass(d))]),
      },
      {
        label: 'The hour',
        buttons: [
          ...[
            ['Sunrise', 0.99],
            ['Morning', 0.1],
            ['Noon', 0.3],
            ['Sunset', 0.605],
            ['Night', 0.8],
          ].map(([n, T]) => [n, () => clock1(T)]),
          ['Always night', () => nightWalk(st.night === null), () => st.night !== null],
        ],
      },
      {
        label: 'The weather',
        buttons: [
          [
            'Left to itself',
            () => {
              skies.held = false;
            },
            () => !skies.held,
          ],
          ...[
            ['Clear', 'clear'],
            ['Fair', 'fair'],
            ['Broken cloud', 'broken'],
            ['Rain', 'rain'],
            ['Thunderstorm', 'storm'],
            ['Misty', 'misty'],
          ].map(([n, k]) => [
            n,
            () => {
              skies.set(k);
              skies.jump();
            },
            () => skies.held && skies.kind === k,
          ]),
        ],
      },
      {
        label: 'Weather that belongs to the sand',
        buttons: [
          ...call([
            ['Dust storm', 'wall'],
            ['Tornado', 'tornado'],
            ['Lightning', 'thunder'],
            ['Dust devil', 'devil'],
            ['Something stranger', 'strange'],
          ]),
          ...[
            ['Something far off', 'strider', 'riser', 2400],
            ['Something that sits up', 'riser', 'strider', 3000],
          ].map(([n, a, b, d]) => [
            n,
            () => {
              if (g.share[ERG] < 0.9) return shell.hint('That only comes in the old desert.', 5);
              old[b].stop();
              old[a].start(st, d);
            },
          ]),
        ],
      },
      {
        label: 'In your hands',
        buttons: [
          [
            'The flaming axe',
            () => {
              st.sword = st.sword === 2 ? 0 : 2;
            },
            () => st.sword === 2,
          ],
          [
            'A sword',
            () => {
              st.sword = +(st.sword !== 1);
            },
            () => st.sword === 1,
          ],
          [
            'Helmet and armour',
            () => {
              st.wear = st.wear ? 0 : WEAR.helmet + WEAR.plates;
            },
            () => !!st.wear,
          ],
        ],
      },
      {
        label: 'How much is drawn',
        buttons: [
          ['Less', 'low'],
          ['Middling', 'medium'],
          ['Everything', 'high'],
        ]
          .map(([n, k]) => [n, () => quality.use(k), () => quality.name === k])
          .concat([
            [
              'Ease off when it is slow',
              () => {
                quality.auto = !quality.auto;
                if (!quality.auto) quality.use(quality.name === 'own' ? 'high' : quality.name);
              },
              () => quality.auto,
            ],
          ]),
        sliders: [
          ['Plants', 0.1, 1, () => quality.set.plants, v => quality.put('plants', v)],
          ['Shadows', 0.3, 1, () => quality.set.shadows, v => quality.put('shadows', v)],
          ['Sharpness', 0.45, 1, () => quality.set.sharp, v => quality.put('sharp', v)],
          ['Clouds and mist', 0, 1, () => quality.set.clouds, v => quality.put('clouds', v)],
        ],
      },
      { label: 'How fast it runs here', buttons: [['Speed test, about three minutes', () => show(g.bench)]] },
    ],
  });
  const flight = new Flight({
    st,
    shell,
    ground: (x, z) => Math.max(sample(x, z), water(x, z)),
    where: () => atlas.about(st.x, st.z).toLowerCase(),
    onLand: () => g.down(),
  });
  const { hands } = shell;
  hands.runAt = PACE[0].runAt;
  hands.wheel = k => {
    if (!st.first) st.back = Math.max(3, Math.min(16, st.back * (k > 0 ? 1.1 : 0.91)));
  };
  shell.onVolume = v => sound.setVolume(v);
  document.body.append(
    Object.assign(document.createElement('button'), {
      id: 'map',
      className: 'hud',
      textContent: 'Map',
      onclick: () => shell.aside(g.chart),
    }),
  );
  addEventListener('keydown', e => {
    if (!shell.playing || e.repeat) return;
    if (e.code === 'KeyM') shell.aside(g.chart);
    if (e.code === 'KeyG' && !flight.on) up();
    if (e.code === 'KeyV') view(!st.first);
  });
  return { shell, flight, signs: new Signs(stage), hands: () => hands };
}
