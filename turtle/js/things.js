// What lies on the beach and stands behind it: all of it small to us and huge to a hatchling.
import * as THREE from 'base/vendor/three.module.min.js';
import { COMMON, FRAG } from 'base/glsl.js';
import { noise, rng, lerp, smooth } from 'base/random.js';
import { Clay, Herd, LIT } from './clay.js';
import { THINGS, sample, out, SIDE } from './shared/beach.js';

const WOOD = 1,
  ROCK = 2,
  PLASTIC = 3,
  SAND = 4,
  SHELL = 5,
  WEED = 6,
  GLASS = 7;
const SKIN = /* glsl */ `
int kd=int(vW.z+.5);vec2 q=vW.xy;vec4 n1=texture2D(tN,vL.xz/8.+vL.y/9.),n2=texture2D(tN,vL.zx/2.+vL.y/2.3);
if(kd==1){vec4 w=texture2D(tN,vec2(q.x*2.,q.y*1.1)),w2=texture2D(tN,vec2(q.x*5.,q.y*.7));float ck=1.-smoothstep(.0,.045,abs(texture2D(tN,vec2(q.x*3.,q.y*.45+.2)).x-.5));alb*=.5+.7*w.x+.4*w2.y;alb*=1.-.6*ck;n=normalize(n+(w2.z-.5)*1.1*normalize(cross(n,vec3(.3,1.,.2)))+vec3(0.,(w.w-.5)*.8,0.));wet=.05;}
else if(kd==2){vec4 s=texture(tM,vec3(vL.xz/11.+vL.y/13.,2.));alb*=.45+.55*n1.x+.6*s.x;n=normalize(n+vec3(s.z-.5,n1.w-.5,s.w-.5)*1.5+(n2.zwz-.5)*.4);float low=1.-smoothstep(.6,1.8,vP.y+uCam.y);low*=step(-50.,vL.x);alb*=1.-.5*low;alb=mix(alb,vec3(.06,.09,.03),low*smoothstep(.45,.6,n1.y));wet=.1+.7*low;}
else if(kd==3){wet=.9;alb*=.93+.12*n1.x;}
else if(kd==4){vec4 s=texture(tM,vec3(vL.xz/3.+vL.y/3.7,0.));alb*=.72+.5*s.y;n=normalize(n+vec3(s.z-.5,s.w-.5,s.z-.5)*1.1);wet=0.;}
else if(kd==5){alb*=.78+.3*sin(q.y*40.)*.5+.2*n2.x;wet=.5;}
else if(kd==6){alb*=.6+.8*n2.x;wet=1.1;thin=1.;}
else if(kd==7){alb*=.5;wet=2.4;thin=2.;}`;

const make = {
  log(c, t, r) {
    const l = t.len,
      b = t.r,
      bow = (r() - 0.5) * 3,
      P = [];
    for (let i = 0; i <= 7; i++) {
      const v = i / 7,
        w = b * (1.12 - 0.45 * v) * (i === 0 || i === 7 ? 0.35 : 1) * (0.84 + 0.3 * r());
      P.push([
        (v - 0.5) * (l + b),
        b * 0.75 + Math.sin(v * 3.1) * bow * 0.3,
        Math.sin(v * 3.14) * bow * 0.3,
        w,
        w * 0.95,
      ]);
    }
    const col = (u, v) => {
      const k = 0.85 + 0.3 * noise(u * 9, v * 14, 3);
      return [0.4 * k, 0.345 * k, 0.285 * k, 0];
    };
    c.tube(P, 14, 22, col, undefined, WOOD);
    for (let k = 0; k < 2; k++) {
      const x = (r() - 0.4) * l * 0.7,
        a = (r() - 0.5) * 2,
        h = 4 + 5 * r();
      const q = r() < 0.5 ? -1 : 1,
        e = r() * 2.4 - 0.6;
      c.tube(
        [
          [x, b, 0, b * 0.55, b * 0.5],
          [x + q * h * 0.18, b * 1.6, a * h * 0.15, b * 0.3, b * 0.28],
          [x + q * h * 0.55, b + h * 0.35, a * h * 0.45, b * 0.2, b * 0.2],
          [x + q * h * 0.75, b + h * (0.35 + 0.18 * e), a * h * 0.8 + e, b * 0.17, b * 0.17],
          [x + q * h * 0.95, b + h * (0.46 + 0.22 * e), a * h * 0.9 + e * 1.3, b * 0.13, b * 0.13],
          [x + q * h * 0.97, b + h * (0.47 + 0.22 * e), a * h * 0.9 + e * 1.35, 0.01, 0.01],
        ],
        8,
        14,
        col,
        undefined,
        WOOD,
      );
    }
  },
  rock(c, t, r) {
    const s = r() * 90,
      R = t.r / 1.25;
    c.sheet(
      26,
      16,
      (u, v) => {
        const a = u * 6.28319,
          b = v * 3.14159,
          x = Math.sin(b) * Math.sin(a),
          y = Math.cos(b),
          z = -Math.sin(b) * Math.cos(a),
          k = 1 + 0.34 * noise(x * 1.6 + s, z * 1.6 + y * 1.3, 5) + 0.13 * noise(x * 4 + s, z * 4 + y * 3, 6);
        return [x * R * 1.12 * k * (1 + (t.len / R) * 0.35), y * t.h * 0.95 * k * 0.9, z * R * k];
      },
      [0.36, 0.33, 0.3, 0],
      undefined,
      ROCK,
    );
  },
  shell(c, t, r) {
    const R = t.r * 1.5,
      hue = r(),
      a0 = [0.88, lerp(0.62, 0.8, hue), lerp(0.5, 0.72, hue), 0];
    c.sheet(
      22,
      6,
      (u, v) => {
        const a = (u - 0.5) * 2.5,
          k = 1 - 0.1 * Math.abs(Math.sin(u * 34)) * v;
        return [
          Math.sin(a) * R * v * k,
          0.15 + R * 0.42 * Math.sin(v * 2.5) * (1 + 0.12 * Math.sin(u * 34 + 1.57)),
          (0.5 - Math.cos(a) * v * k) * R,
        ];
      },
      (u, v) => a0.map((q, i) => (i < 3 ? q * (0.7 + 0.35 * Math.sin(v * 13 + 1)) : 0)),
      undefined,
      SHELL,
    );
  },
  weed(c, t, r) {
    for (let i = 0; i < 9; i++) {
      const a = r() * 6.28,
        l = 3 + 4 * r(),
        x = (r() - 0.5) * 4,
        z = (r() - 0.5) * 3,
        g = 0.8 + 0.5 * r();
      c.sheet(
        2,
        9,
        (u, v) => {
          const w = (u - 0.5) * 0.75 * Math.sin(v * 2.8 + 0.3),
            b = a + 0.9 * Math.sin(v * 5 + i);
          return [
            x + Math.sin(a) * l * v + Math.cos(b) * w,
            0.12 + 0.3 * Math.abs(Math.sin(v * 7 + i)) + 0.05 * i,
            z + Math.cos(a) * l * v - Math.sin(b) * w,
          ];
        },
        [0.1 * g, 0.115 * g, 0.03, 0],
        undefined,
        WEED,
      );
    }
  },
  castle(c) {
    // somebody's finest work, last afternoon
    const S = [0.6, 0.46, 0.3, 0],
      tower = (x, z, R, h) => {
        c.sheet(
          20,
          8,
          (u, v) => {
            const a = u * 6.2832,
              k = R * (1.1 - 0.22 * v);
            return [x + Math.sin(a) * k, h * v, z - Math.cos(a) * k];
          },
          S,
          undefined,
          SAND,
        );
        c.sheet(
          20,
          2,
          (u, v) => {
            const a = u * 6.2832,
              k = R * 0.88 * (1 - v);
            return [x + Math.sin(a) * k, h, z - Math.cos(a) * k];
          },
          S,
          undefined,
          SAND,
        );
        for (let i = 0; i < 7; i++) {
          const a = (i / 7) * 6.2832;
          c.ball(
            [x + Math.sin(a) * R * 0.74, h + 0.35, z - Math.cos(a) * R * 0.74],
            [0.55, 0.7, 0.55],
            7,
            S,
            undefined,
            SAND,
          );
        }
      };
    c.sheet(
      30,
      8,
      (u, v) => {
        const a = u * 6.2832,
          k = 9.6 - 3.2 * v + 0.5 * Math.sin(a * 5);
        return [Math.sin(a) * k, 3.4 * smooth(0, 1, v), -Math.cos(a) * k];
      },
      S,
      undefined,
      SAND,
    );
    c.sheet(
      20,
      3,
      (u, v) => {
        const a = u * 6.2832,
          k = 6.6 * (1 - v);
        return [Math.sin(a) * k, 3.4, -Math.cos(a) * k];
      },
      S,
      undefined,
      SAND,
    );
    tower(-4, -4, 2.5, 7.5);
    tower(4.2, -3.6, 2.4, 7);
    tower(4, 4, 2.6, 7.8);
    tower(-4.2, 4, 2.3, 6.2);
    tower(0, 0, 3, 11);
    c.tube(
      [
        [0, 11, 0, 0.12, 0.12],
        [0.2, 15.5, 0.1, 0.1, 0.1],
      ],
      6,
      2,
      [0.8, 0.75, 0.6, 0],
      undefined,
      WOOD,
    );
    c.sheet(
      6,
      3,
      (u, v) => [0.2 + 2.6 * u, 15.3 - 1.7 * v, 0.1 + 0.3 * Math.sin(u * 5)],
      [0.8, 0.12, 0.1, 0],
      undefined,
      PLASTIC,
    );
  },
  bucket(c) {
    c.at(0, 2.45, 0, 0, 0, 1.45);
    for (const k of [1, 0.94])
      c.sheet(
        24,
        4,
        (u, v) => {
          const a = u * 6.2832,
            q = k * (1.9 + 0.65 * v + (v > 0.93 ? 0.2 : 0));
          return [Math.sin(a) * q, -2.7 + 5.4 * v, -Math.cos(a) * q];
        },
        [0.9, 0.2, 0.08, 0],
        undefined,
        PLASTIC,
      );
    c.sheet(
      24,
      2,
      (u, v) => {
        const a = u * 6.2832,
          q = 1.9 * v;
        return [Math.sin(a) * q, -2.7, -Math.cos(a) * q];
      },
      [0.9, 0.2, 0.08, 0],
      undefined,
      PLASTIC,
    );
    c.tube(
      [
        [0, 2.6, -2.6, 0.12, 0.12],
        [1.6, 3.4, -1.8, 0.12, 0.12],
        [2.5, 3.7, 0, 0.12, 0.12],
        [1.6, 3.4, 1.8, 0.12, 0.12],
        [0, 2.6, 2.6, 0.12, 0.12],
      ],
      6,
      14,
      [0.95, 0.85, 0.25, 0],
      undefined,
      PLASTIC,
    );
  },
  sandal(c, t) {
    const col = [0.06, 0.45, 0.55, 0],
      w = v => 1.15 + 0.35 * Math.sin(v * 3.3 + 0.6),
      edge = (u, v) => {
        const x = (v - 0.5) * 5.8,
          k = Math.sqrt(Math.max(0, 1 - (2 * v - 1) ** 6));
        return [x, w(v) * k * (u * 2 - 1)];
      };
    for (const y of [0.55, 0.1])
      c.sheet(
        6,
        14,
        (u, v) => {
          const [x, z] = edge(u, v);
          return [x, y + 0.15 * v, z];
        },
        y > 0.3 ? [0.85, 0.8, 0.62, 0] : col,
        undefined,
        PLASTIC,
      );
    for (const s of [0, 1])
      c.sheet(
        2,
        14,
        (u, v) => {
          const [x, z] = edge(s, v);
          return [x, 0.1 + 0.45 * u + 0.15 * v, z];
        },
        col,
        undefined,
        PLASTIC,
      );
    for (const s of [-1, 1])
      c.sheet(
        2,
        8,
        (u, v) => [1.5 - 2.3 * v + (u - 0.5) * 0.4, 0.7 + 0.9 * Math.sin(v * 2.9), s * 1.35 * v],
        col,
        undefined,
        PLASTIC,
      );
  },
  ball(c) {
    const C = [
      [0.85, 0.12, 0.1, 0],
      [0.9, 0.88, 0.82, 0],
      [0.1, 0.3, 0.7, 0],
      [0.9, 0.88, 0.82, 0],
      [0.92, 0.68, 0.08, 0],
      [0.9, 0.88, 0.82, 0],
    ];
    c.at(0, 4.2, 0, 0.6, 0.5, 0.4);
    for (let i = 0; i < 6; i++)
      c.sheet(
        5,
        14,
        (u, v) => {
          const a = ((i + u) / 6) * 6.2832,
            b = v * 3.14159;
          return [4.5 * Math.sin(b) * Math.sin(a), 4.5 * Math.cos(b), -4.5 * Math.sin(b) * Math.cos(a)];
        },
        C[i],
        undefined,
        PLASTIC,
      );
  },
  bottle(c) {
    c.at(0, 0.85, 0, 0, 0.03, 1.53);
    c.tube(
      [
        [0, -2.6, 0, 0.1, 0.1],
        [0, -2.5, 0, 0.95, 0.95],
        [0, 0.6, 0, 0.95, 0.95],
        [0, 1.4, 0, 0.6, 0.6],
        [0, 1.9, 0, 0.36, 0.36],
        [0, 3, 0, 0.36, 0.36],
      ],
      14,
      22,
      [0.1, 0.42, 0.24, 0],
      undefined,
      GLASS,
    );
    c.tube(
      [
        [0, 2.8, 0, 0.3, 0.3],
        [0, 3.35, 0, 0.32, 0.32],
        [0, 3.4, 0, 0.01, 0.01],
      ],
      8,
      4,
      [0.55, 0.38, 0.2, 0],
      undefined,
      WOOD,
    );
  },
};

export function things(stage) {
  const lay = (kinds, casts) => {
    const c = new Clay(),
      r = rng(0.317);
    for (const t of THINGS) {
      if (!kinds.includes(t.kind)) continue;
      const q = rng(t.seed),
        y = sample(t.x, t.z),
        tilt = t.len > 3 ? Math.atan2(sample(t.bx, t.bz) - sample(t.ax, t.az), t.len) : 0;
      const part = new Clay();
      make[t.kind](part, t, q);
      const m = new THREE.Matrix4().compose(
          new THREE.Vector3(
            t.x,
            y - (t.kind === 'rock' ? 0.12 * t.h : t.kind === 'log' ? 0.35 : t.kind === 'castle' ? 1 : 0.12),
            t.z,
          ),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(0, t.yaw, tilt, 'YXZ')),
          new THREE.Vector3(1, 1, 1),
        ),
        v = new THREE.Vector3(),
        b = c.p.length / 3;
      for (let i = 0; i < part.p.length; i += 3) {
        c.p.push(...v.fromArray(part.p, i).applyMatrix4(m).toArray());
        c.n.push(...v.fromArray(part.n, i).transformDirection(m).toArray());
      }
      c.c.push(...part.c);
      c.k.push(...part.k);
      c.w.push(...part.w);
      for (const i of part.i) c.i.push(i + b);
    }
    const V = `${COMMON}attribute vec4 aCol;attribute vec3 aUV;varying vec3 vP,vN,vL,vW;varying vec4 vC;void main(){vL=position;vN=normal;vC=aCol;vW=aUV;vP=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}`,
      F = `${FRAG}${LIT}varying vec3 vP,vN,vL,vW;varying vec4 vC;void main(){vec3 n=normalize(vN);if(dot(n,vP)>0.)n=-n;vec3 g=n,alb=vC.rgb;float wet=0.,thin=0.;${SKIN}
      float foot=vP.y-groundAt(vP.xz,int(lodAt(vP.xz)));alb*=mix(.62,1.,smoothstep(-.1,1.2,foot));alb=mix(alb,vec3(.58,.46,.31),(1.-smoothstep(.0,.7,foot))*.55*step(1.5,abs(vW.z-4.)));
      gl_FragColor=vec4(film(air(lit(vP,alb,n,g,wet,thin),vP)),1.);}`;
    const m = new THREE.Mesh(
      c.fill(new THREE.BufferGeometry()),
      stage.mat(V, F, {}, { side: THREE.DoubleSide }),
    );
    m.frustumCulled = false;
    m.renderOrder = 1;
    stage.put(m, { x: 0, y: 0, z: 0 }, casts);
    return c.tris;
  };
  lay(['log', 'rock', 'castle', 'bucket', 'sandal', 'ball', 'bottle'], true);
  lay(['shell', 'weed'], false);

  // Behind the nests: grass on the dune, then palms as tall as weather.
  const r = rng(0.771),
    blades = new Clay();
  for (let i = 0; i < 22; i++) {
    const a = r() * 6.28,
      o = r() * 0.8,
      l = 5 + 5 * r(),
      e = 1.5 + 3.5 * r();
    blades.sheet(
      1,
      4,
      (u, v) => [
        Math.sin(a) * (o + e * v * v) + (u - 0.5) * 0.16 * (1 - v) * Math.cos(a),
        l * v * (1 - 0.22 * v),
        Math.cos(a) * (o + e * v * v) - (u - 0.5) * 0.16 * (1 - v) * Math.sin(a),
      ],
      (u, v) => [lerp(0.16, 0.5, v), lerp(0.2, 0.46, v), lerp(0.06, 0.18, v), 0],
    );
  }
  const grass = new Herd(stage, {
    clay: blades,
    max: 340,
    still: true,
    shadow: false,
    bend: 'p.xz+=vec2(.5,.25)*p.y*p.y*.022*(sin(uTime*1.3+at.x*.21+at.z*.13)+.5*sin(uTime*3.1+at.x));',
    skin: 'thin=1.6;wet=0.;',
  });
  for (let i = 0; i < 340; i++) {
    const back = r() < 0.7,
      x = back ? -298 - 60 * r() : -60 - 230 * r(),
      z = back ? (r() - 0.5) * 420 : (r() < 0.5 ? -1 : 1) * (SIDE - 16 * r() ** 2 - 1),
      y = sample(x, z);
    if (out.rock > 0.5) continue;
    grass.add(x, y - 0.1, z, 0.7 + 0.8 * r(), r() * 6.28);
  }
  grass.done();
  const palm = new Clay();
  palm.tube(
    [
      [0, -4, 0, 6, 6],
      [1, 8, 0, 3.6, 3.6],
      [7, 60, 0, 2.6, 2.6],
      [20, 118, 0, 2.2, 2.2],
      [26, 134, 0, 2.6, 2.6],
    ],
    10,
    24,
    (u, v) => {
      const k = 0.8 + 0.35 * (Math.round(v * 60) % 2);
      return [0.3 * k, 0.25 * k, 0.19 * k, 0];
    },
    [0, 0, 0, 0],
    WOOD,
  );
  for (let i = 0; i < 17; i++) {
    const a = i * 2.39996,
      up = 0.95 - 1.15 * (i / 17),
      L = 62 + 12 * r();
    for (const s of [-1, 1])
      palm.sheet(
        18,
        2,
        (u, v) => {
          const d = L * u,
            w = 15 * Math.sin(Math.min(1, u * 1.25 + 0.1) * 3.0) * v,
            h = Math.sin(up) * d - 0.0088 * d * d - w * 0.62;
          return [
            26 + Math.sin(a) * Math.cos(up) * d + s * Math.cos(a) * w,
            134 + h,
            Math.cos(a) * Math.cos(up) * d - s * Math.sin(a) * w,
          ];
        },
        [0.1, 0.17, 0.035, 0],
        [5, 0, 0, 0],
        9,
      );
  }
  for (let i = 0; i < 5; i++)
    palm.ball(
      [26 + Math.sin(i * 1.3) * 5, 128, Math.cos(i * 1.3) * 5],
      [3.4, 3.8, 3.4],
      8,
      [0.2, 0.13, 0.05, 0],
      [0, 0, 0, 0],
      3,
    );
  const palms = new Herd(stage, {
    clay: palm,
    max: 34,
    still: true,
    shadow: 2,
    bend: 'float sw=sin(uTime*.7+at.x)*.6+sin(uTime*1.9+at.z)*.3;p.x+=sw*p.y*p.y*.00016;if(aPart.x>4.)p.y+=sin(uTime*2.3+p.x*.12+at.z)*.05*length(p.xz-vec2(26.,0.));',
    skin: 'if(vW.z>8.){if(vW.y>.16&&fract(vW.x*30.+vW.y*1.2)>.66)discard;thin=2.2;wet=.35;alb*=.7+.6*texture2D(tN,vW.xy*3.).x;}',
  });
  for (let i = 0; i < 26; i++) {
    const x = -372 - 150 * r(),
      z = (i / 25 - 0.5) * 640 + (r() - 0.5) * 34;
    palms.add(x, sample(x, z) - 3, z, 0.7 + 0.5 * r(), (r() - 0.5) * 1.8);
  }
  for (const [x, z, s] of [
    [-120, 262, 0.8],
    [-60, -258, 0.75],
    [-190, -262, 0.9],
    [-205, 256, 0.95],
  ])
    palms.add(x, sample(x, z) - 6, z, s, z > 0 ? 1.2 : -1.2);
  palms.done();
}

// Sand, spray, shell and rotten egg flying about.
export class Bits {
  constructor(stage, max = 700) {
    Object.assign(this, { stage, max, list: [] });
    const g = (this.g = new THREE.InstancedBufferGeometry()),
      a = n => {
        const q = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
        q.setUsage(THREE.DynamicDrawUsage);
        g.setAttribute(n, q);
        return q;
      };
    g.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3),
    );
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.at = a('aAt');
    this.col = a('aTint');
    g.instanceCount = 0;
    this.from = { value: new THREE.Vector3() };
    const V = `${COMMON}uniform vec3 uFrom;attribute vec4 aAt,aTint;varying vec3 vP;varying vec4 vC;varying vec2 vQ;void main(){vec3 c=aAt.xyz+uFrom;vec3 r=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]),u=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);vP=c+(r*position.x+u*position.y)*aAt.w;vQ=position.xy;vC=aTint;gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}`;
    const F = `${FRAG}varying vec3 vP;varying vec4 vC;varying vec2 vQ;void main(){float r=length(vQ);if(vC.a>1.&&vC.a<2.5)r+=.55*(texture2D(tN,vQ*.11+vC.xy*9.).x-.4);if(r>1.)discard;if(vC.a>2.5){float e=smoothstep(.45,.95,r)*.75+.10+1.3*(1.-smoothstep(.05,.30,length(vQ-vec2(-.36,.42))));gl_FragColor=vec4(film(air(vec3(.75,1.,1.)*(uAmbUp*.75+uLightCol*max(uLight.y,.1)*.45),vP)),e*(1.-smoothstep(.93,1.,r))*.8*smoothstep(.9,2.4,length(vP)));return;}float a=vC.a>1.?step(r,.9):vC.a*(1.-r*r);float n=texture2D(tN,vQ*.2+vC.xy*3.).x;float s=softSand(vP.xz,vP.y+uCam.y);vec3 c=vC.rgb*(uAmbUp*.45+uAmbSide*.15+uLightCol*s*(.12+.10*vQ.y));gl_FragColor=vec4(film(air(c,vP)),min(a,1.)*(vC.a>1.?1.:smoothstep(.2,.6,n+.3*(1.-r))));}`;
    this.mesh = new THREE.Mesh(
      g,
      stage.mat(V, F, { uFrom: this.from }, { transparent: true, depthWrite: false }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 9;
    stage.scene.add(this.mesh);
  }
  // a: how solid. Above 1 it is a crumb with a hard edge, below it is a puff; 3 is a bubble. top: where a bubble bursts. g: how fast it falls. grow: how much wider it gets.
  puff(
    x,
    y,
    z,
    n,
    {
      v = 3,
      up = 3,
      size = 0.2,
      c = [0.62, 0.5, 0.34],
      a = 2,
      g = 14,
      life = 0.8,
      grow = 0,
      wide = 0.3,
      top = 1e9,
    } = {},
  ) {
    for (let i = 0; i < n && this.list.length < this.max; i++) {
      const t = Math.random() * 6.2832,
        k = Math.random(),
        s = 0.8 + 0.4 * Math.random();
      this.list.push({
        x: x + Math.sin(t) * k * wide,
        y,
        z: z + Math.cos(t) * k * wide,
        vx: Math.sin(t) * v * k,
        vy: up * (0.4 + 0.8 * Math.random()),
        vz: Math.cos(t) * v * k,
        s: size * (0.5 + Math.random()),
        c: [c[0] * s, c[1] * s, c[2] * s],
        a,
        g,
        t: 0,
        life: life * (0.6 + 0.7 * Math.random()),
        grow,
        floor: y - 3,
        top,
      });
    }
  }
  update(dt) {
    const e = this.stage.eye,
      A = this.at.array,
      C = this.col.array;
    this.from.value.set(-e.x, -e.y, -e.z);
    let k = 0;
    for (const p of this.list) {
      p.t += dt;
      if (p.t > p.life) continue;
      p.vy -= p.g * dt;
      const d = Math.exp(-dt * (p.a === 2 ? 0.3 : 2.2));
      p.vx *= d;
      p.vz *= d;
      if (p.a > 2) p.vy *= d;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.y < p.floor || p.y > p.top) continue;
      this.list[k] = p;
      const o = k++ * 4,
        f = p.t / p.life;
      A[o] = p.x;
      A[o + 1] = p.y;
      A[o + 2] = p.z;
      A[o + 3] = p.s * (1 + p.grow * f) * (p.a === 2 ? 1 - 0.5 * f : 1);
      C[o] = p.c[0];
      C[o + 1] = p.c[1];
      C[o + 2] = p.c[2];
      C[o + 3] = p.a > 1 ? p.a : p.a * (1 - f);
    }
    this.list.length = k;
    this.g.instanceCount = k;
    this.mesh.visible = k > 0;
    this.at.needsUpdate = this.col.needsUpdate = true;
  }
}
