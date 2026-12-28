// Shapes for everything that lives or lies here, and the one way all of it is lit. A shape is made of sheets: a function
// of u and v (0..1) that gives a point. Every corner knows its colour, how far it takes the owner's colour, and its part.
import * as THREE from 'base/vendor/three.module.min.js';
import { COMMON, FRAG } from 'base/glsl.js';

export class Clay {
  constructor() {
    this.p = [];
    this.n = [];
    this.c = [];
    this.k = [];
    this.w = [];
    this.i = [];
    this.m = null;
    this.kind = 0;
    this.part = [0, 0, 0, 0];
  }
  // colour: [r, g, b, tint] or f(u, v, p). part: [which, x, y, z], or f(u, v).
  sheet(nu, nv, f, colour, part = this.part, kind = this.kind) {
    const base = this.p.length / 3,
      e = 1e-3,
      sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
    for (let j = 0; j <= nv; j++)
      for (let i = 0; i <= nu; i++) {
        const u = i / nu,
          v = j / nv;
        let p = f(u, v),
          a = sub(f(Math.min(1, u + e), v), f(Math.max(0, u - e), v)),
          b = sub(f(u, Math.min(1, v + e)), f(u, Math.max(0, v - e)));
        if (Math.hypot(...a) < 1e-7)
          a = sub(f(Math.min(1, u + e), Math.abs(v - 0.02)), f(Math.max(0, u - e), Math.abs(v - 0.02)));
        if (Math.hypot(...b) < 1e-7)
          b = sub(f(Math.abs(u - 0.02), Math.min(1, v + e)), f(Math.abs(u - 0.02), Math.max(0, v - e)));
        let n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
        const l = Math.hypot(...n) || 1;
        n = n.map(q => q / l);
        const c = typeof colour === 'function' ? colour(u, v, p) : colour,
          k = typeof part === 'function' ? part(u, v) : part;
        if (this.m) {
          p = this.m.p(p);
          n = this.m.n(n);
        }
        this.p.push(...p);
        this.n.push(...n);
        this.c.push(c[0], c[1], c[2], c[3] ?? 0);
        this.k.push(...k);
        this.w.push(u, v, kind);
      }
    for (let j = 0; j < nv; j++)
      for (let i = 0; i < nu; i++) {
        const a = base + j * (nu + 1) + i,
          b = a + 1,
          c = a + nu + 1;
        this.i.push(a, c, b, b, c, c + 1);
      }
    return this;
  }
  // Everything until the next at() is turned and moved.
  at(x = 0, y = 0, z = 0, yaw = 0, pitch = 0, roll = 0, s = 1) {
    const m = new THREE.Matrix4().compose(
        new THREE.Vector3(x, y, z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ')),
        new THREE.Vector3(s, s, s),
      ),
      v = new THREE.Vector3();
    this.m = {
      p: q =>
        v
          .set(...q)
          .applyMatrix4(m)
          .toArray(),
      n: q =>
        v
          .set(...q)
          .transformDirection(m)
          .toArray(),
    };
    return this;
  }
  flat() {
    this.m = null;
    return this;
  }
  ball(c, r, n, colour, part, kind) {
    return this.sheet(
      n,
      Math.max(3, n >> 1),
      (u, v) => {
        const a = u * 6.28319,
          b = v * 3.14159,
          s = Math.sin(b);
        return [c[0] + r[0] * s * Math.sin(a), c[1] + r[1] * Math.cos(b), c[2] - r[2] * s * Math.cos(a)];
      },
      colour,
      part,
      kind,
    );
  }
  // A tube along points [x, y, z, rx, ry], round ends if the first and last are thin.
  tube(pts, nu, nv, colour, part, kind) {
    const L = pts.length - 1,
      at = v => {
        const q = v * L,
          i = Math.min(L - 1, Math.floor(q)),
          t = q - i,
          P = k => pts[Math.max(0, Math.min(L, k))],
          a = P(i - 1),
          b = P(i),
          c = P(i + 1),
          d = P(i + 2);
        return b.map(
          (_, k) =>
            0.5 *
            (2 * b[k] +
              (c[k] - a[k]) * t +
              (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t +
              (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t),
        );
      };
    return this.sheet(
      nu,
      nv,
      (u, v) => {
        const p = at(v),
          q = at(Math.min(1, v + 0.01)),
          o = at(Math.max(0, v - 0.01));
        let d = [q[0] - o[0], q[1] - o[1], q[2] - o[2]];
        const l = Math.hypot(...d) || 1;
        d = d.map(k => k / l);
        const up = Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0],
          s = [up[1] * d[2] - up[2] * d[1], up[2] * d[0] - up[0] * d[2], up[0] * d[1] - up[1] * d[0]],
          sl = Math.hypot(...s),
          S = s.map(k => k / sl),
          T = [d[1] * S[2] - d[2] * S[1], d[2] * S[0] - d[0] * S[2], d[0] * S[1] - d[1] * S[0]],
          a = u * 6.28319,
          x = Math.sin(a) * Math.max(0, p[3]),
          y = Math.cos(a) * Math.max(0, p[4]);
        return [0, 1, 2].map(k => p[k] + S[k] * x + T[k] * y);
      },
      colour,
      part,
      kind,
    );
  }
  fill(g) {
    const f = (d, n) => new THREE.BufferAttribute(new Float32Array(d), n);
    g.setAttribute('position', f(this.p, 3));
    g.setAttribute('normal', f(this.n, 3));
    g.setAttribute('aCol', f(this.c, 4));
    g.setAttribute('aPart', f(this.k, 4));
    g.setAttribute('aUV', f(this.w, 3));
    g.setIndex(this.i);
    return g;
  }
  get tris() {
    return this.i.length / 3;
  }
}

// Light on something solid. n: which way the surface faces; g: the same without its roughness. wet: how it shines. thin: light that comes through.
export const LIT = /* glsl */ `
vec3 lit(vec3 p,vec3 alb,vec3 n,vec3 g,float wet,float thin){
  vec3 V=-normalize(p),L=uLight;float nl=dot(n,L),sh=softSand(p.xz,p.y+uCam.y);if(sh>0.)sh*=builtShadow(p,g);
  vec3 c=alb*uLightCol*sh*(sat(nl)*.35+thin*sat(-nl)*.16+.03*sat(nl+.4));
  c+=alb*mix(uAmbSide,uAmbUp,sat(n.y*.5+.5))*(.40+.14*sat(n.y));
  c+=alb*vec3(.74,.62,.46)*uLightCol*max(uLight.y,.03)*.13*sat(.55-.5*n.y);                         // light off the sand
  float fr=.03+.5*pow(1.-sat(dot(n,V)),4.);vec3 r=reflect(-V,n);r.y=abs(r.y);
  c+=wet*(skyAt(normalize(r))*fr*.8+uLightCol*sh*pow(sat(dot(r,L)),70.)*.35);
  c+=uLightCol*sh*alb*pow(1.-sat(dot(n,V)),3.)*sat(dot(-V,L)*.5+.5)*.35;                            // a low sun round the edges
  return c;
}`;
const TURN = /* glsl */ `
vec3 turn(vec3 v,vec3 a){float cr=cos(a.z),sr=sin(a.z),cp=cos(a.y),sp=sin(a.y),cy=cos(a.x),sy=sin(a.x);v=vec3(cr*v.x-sr*v.y,sr*v.x+cr*v.y,v.z);v=vec3(v.x,cp*v.y-sp*v.z,sp*v.y+cp*v.z);return vec3(cy*v.x+sy*v.z,v.y,-sy*v.x+cy*v.z);}
void rx(inout vec3 v,float a){float c=cos(a),s=sin(a);v.yz=vec2(c*v.y-s*v.z,s*v.y+c*v.z);}
void ry(inout vec3 v,float a){float c=cos(a),s=sin(a);v.xz=vec2(c*v.x+s*v.z,-s*v.x+c*v.z);}
void rz(inout vec3 v,float a){float c=cos(a),s=sin(a);v.xy=vec2(c*v.x-s*v.y,s*v.x+c*v.y);}`;

// Many of one kind, drawn at once. Each has aAt: where, and how big; aHow: way, climb, lean, and where it is in its stride;
// aDo: four things of its own; aTint: its colour, and one more number. bend: shader that moves p and n by part.
export class Herd {
  constructor(
    stage,
    { clay, max, bend = '', skin = '', shadow = true, order = 1, far = 1e9, still = false },
  ) {
    Object.assign(this, { stage, max, n: 0, far });
    this.from = { value: new THREE.Vector3() };
    const g = (this.g = clay.fill(new THREE.InstancedBufferGeometry())),
      a = name => {
        const q = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
        q.setUsage(still ? THREE.StaticDrawUsage : THREE.DynamicDrawUsage);
        g.setAttribute(name, q);
        return q;
      };
    this.at = a('aAt');
    this.how = a('aHow');
    this.do = a('aDo');
    this.tint = a('aTint');
    g.instanceCount = 0;
    const head = `${COMMON}${TURN}
uniform vec3 uFrom;attribute vec4 aCol,aPart,aAt,aHow,aDo,aTint;attribute vec3 aUV;varying vec3 vP,vN,vL;varying vec4 vC,vT,vD;varying vec3 vW;
void place(){vec3 p=position,n=normal;vL=p;vec4 at=aAt;${bend}
  p=turn(p*at.w,aHow.xyz);vN=turn(n,aHow.xyz);vP=at.xyz+uFrom+p;vC=aCol;vT=aTint;vD=aDo;vW=aUV;}`;
    const v = head + 'void main(){place();gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}',
      f = `${FRAG}${LIT}
varying vec3 vP,vN,vL;varying vec4 vC,vT,vD;varying vec3 vW;
void main(){vec3 n=normalize(vN);if(dot(n,vP)>0.)n=-n;vec3 g=n,alb=mix(vC.rgb,vC.rgb*vT.rgb,vC.a);float wet=.25,thin=0.;float d=length(vP);
${skin}
gl_FragColor=vec4(film(air(lit(vP,alb,n,g,wet,thin),vP)),1.);}`;
    const U = { uFrom: this.from };
    this.mesh = new THREE.Mesh(g, stage.mat(v, f, U, { side: THREE.DoubleSide }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
    stage.scene.add(this.mesh);
    if (shadow) {
      this.dark = new THREE.Mesh(
        g,
        stage.mat(v, 'void main(){gl_FragColor=vec4(1.);}', U, { side: THREE.DoubleSide }),
      );
      this.dark.frustumCulled = false;
      this.dark.reach = shadow === true ? 0 : shadow;
      stage.shade.add(this.dark);
      stage.shadeFor = i => {
        for (const m of stage.shade.children) m.visible = i <= m.reach && m.geometry.instanceCount > 0;
      };
    }
    stage.before.push(() => {
      const e = stage.eye;
      this.from.value.set(-e.x, -e.y, -e.z);
    });
  }
  clear() {
    this.n = 0;
  }
  add(x, y, z, s, yaw = 0, pitch = 0, roll = 0, beat = 0, d = [0, 0, 0, 0], c = [1, 1, 1, 0]) {
    if (this.n >= this.max) return;
    const k = this.n++ * 4,
      { at, how, do: q, tint } = this;
    const a = at.array,
      h = how.array,
      o = q.array,
      t = tint.array;
    a[k] = x;
    a[k + 1] = y;
    a[k + 2] = z;
    a[k + 3] = s;
    h[k] = yaw;
    h[k + 1] = pitch;
    h[k + 2] = roll;
    h[k + 3] = beat;
    o[k] = d[0];
    o[k + 1] = d[1];
    o[k + 2] = d[2];
    o[k + 3] = d[3];
    t[k] = c[0];
    t[k + 1] = c[1];
    t[k + 2] = c[2];
    t[k + 3] = c[3];
  }
  done() {
    this.g.instanceCount = this.n;
    this.mesh.visible = this.n > 0;
    for (const a of [this.at, this.how, this.do, this.tint]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, this.n * 4);
      a.needsUpdate = true;
    }
  }
}
