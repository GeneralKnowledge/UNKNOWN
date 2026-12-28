// A circle of standing stones under a storm that never ends: lightning strikes their tips one after another, signs light up in them,
// the clouds turn overhead round an open eye, and sand and leaves go round and round the stones. In the middle nothing moves.
// The circle does all of it by itself wherever it is put. The game asks it how calm, how dark and how loud it is where somebody stands.
import * as THREE from './vendor/three.module.min.js';
import { COMMON, FRAG, SIGNS } from './glsl.js';
import { Mason, DARK, IRON } from './blocks.js';
import { Lightning } from './storms.js';
import { TOUCH } from './stage.js';
import { smooth } from './random.js';

const TAU = 6.2831853,
  MOST = 16;

// ------------------------------------------------------------------ what is drawn
// The clouds: a wide lid that turns, drawn down round the eye into a wall. aAt: how far out, 0 at the eye and 1 at the rim.
const cloudV = `${COMMON}
attribute float aAt;varying vec3 vP,vL;varying float vK;
void main(){vL=position;vK=aAt;vec4 p=modelMatrix*vec4(position,1.);vP=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}`;
const cloudF = `${FRAG}
varying vec3 vP,vL;varying float vK;uniform vec4 uHit;uniform float uTurn; // uHit: where the last bolt left the cloud, and how bright it still is
float swirl(vec2 p,out float fine){
  float r=length(p),l=log(r+12.),an=atan(p.y,p.x)/6.2831853,t=uTurn;
  float a=textureLod(tN,vec2(an*3.+l*.95-t*.055,l*.55+t*.010),1.).x,b=textureLod(tN,vec2(an*8.+l*2.3-t*.12+a*.3,l*1.5+t*.018),1.).x;fine=textureLod(tN,vec2(an*21.+l*5.-t*.23+b*.5,l*4.+t*.03),1.).y;
  float arm=.5+.5*sin(6.2831853*(an*3.+l*.95-t*.055)+a*2.);
  return sat((a*.42+b*.26+fine*.12+arm*.24-.5)*1.45+.5);
}
void main(){
  float d=length(vP),f1,f2;vec3 v=vP/d;float n=swirl(vL.xz,f1),deep=swirl(vL.xz+v.xz*min(70./max(abs(v.y),.12),260.),f2);
  float edge=1.-smoothstep(.42,1.,vK+.55*(.5-n)),rim=smoothstep(.004,.045,vK+.035*(n-.6));
  float a=edge*rim*smoothstep(.30,.56,n+.30*(1.-vK));if(a<.004)discard;
  float up=step(0.,v.y),near=exp(-vK*7.),thick=smoothstep(.35,.75,deep);
  // from below it is dark, and lighter where it is thin and round the eye; from above it is white
  vec3 sky=uAmbUp*.62+uAmbSide*.16,sun=uLightCol*(.03+.05*max(uLight.y,0.));
  vec3 c=mix((sky+sun)*vec3(.98,.95,.97)*(.16+.34*(1.-thick)+.42*max(n-.35,0.)+.42*near*smoothstep(.02,.16,vK)),(sky*.9+sun*1.7)*(.22+.55*n+.75*n*n),1.-up);
  float g=length(vL.xz-uHit.xz);c+=uFlashCol*uHit.w*(.030*exp(-g*.0045)+.075*exp(-g*.022))*(.4+1.5*n*n);
  c+=vec3(.30,.42,.95)*near*(.10+.10*sin(uTime*.7))*n/uExp;
  gl_FragColor=vec4(film(air(c,vP)),a*.96);
}`;
// What the wind carries: sand in streaks, leaves, crumbs of stone. Everything is worked out from the time, so it costs next to nothing.
const swarmV = `${COMMON}
attribute vec4 aR;uniform vec3 uAt;uniform float uTurn,uBlow,uRing;varying vec3 vP;varying vec2 vQ;varying vec4 vC;
void main(){
  float t=fract(uTurn*(.022+.030*aR.w)+aR.w*17.3),kind=fract(aR.w*91.7),r=uRing*(.86+.62*aR.x*aR.x+.35*t*t),leaf=step(.62,kind);
  float a=aR.y*6.2831853+uTurn*(11.+5.*aR.x)/uRing*(1.-.22*aR.x),y=.12+(leaf>.5?11.:7.)*t*t*(.35+aR.z)+.5*aR.z*(1.+sin(uTurn*2.3+aR.w*40.))*t;
  r+=sin(uTurn*1.7+aR.z*30.)*.7;
  vec3 c=uAt+vec3(cos(a)*r,y,sin(a)*r);c.y=max(c.y,groundAt(c.xz,int(lodAt(c.xz)))-uCam.y+.06);
  vec3 w=vec3(-sin(a),.10,cos(a)),v=normalize(c),s=normalize(cross(v,w));float d=length(c);
  if(leaf>.5){float q=uTurn*(5.+6.*aR.z)+aR.w*60.,z=.065+.10*aR.z;vec3 e=normalize(w*cos(q)+vec3(0.,1.,0.)*sin(q)),g=normalize(cross(e,vec3(sin(q*.7),.6,cos(q*.7))));c+=(e*position.x*1.5+g*position.y*.8)*(z+d*.0008);}
  else c+=w*position.x*(.25+1.2*aR.z)+s*position.y*(.008+.014*aR.x+d*.0011);
  vP=c;vQ=position.xy;vC=vec4(leaf,kind,aR.z,uBlow*smoothstep(0.,.07,t)*(1.-smoothstep(.72,1.,t))*smoothstep(1.2,4.5,d));
  gl_Position=projectionMatrix*viewMatrix*vec4(c,1.);
}`;
const swarmF = `${FRAG}
varying vec3 vP;varying vec2 vQ;varying vec4 vC;
void main(){
  float a=vC.w;vec3 alb;
  if(vC.x>.5){a*=step(abs(vQ.y),1.-vQ.x*vQ.x);float k=fract(vC.y*37.);alb=k<.35?vec3(.20,.11,.04):k<.7?vec3(.34,.20,.06):k<.85?vec3(.13,.17,.05):vec3(.10,.09,.085);}
  else{a*=(1.-vQ.y*vQ.y)*(1.-vQ.x*vQ.x)*.75;alb=vec3(.68,.49,.31);}
  if(a<.01)discard;
  vec3 c=alb*(uLightCol*.10*max(uLight.y,.15)+uAmbUp*.42+uAmbSide*.12)+alb*flash(vec3(0.,1.,0.))*.7;gl_FragColor=vec4(film(air(c,vP)),a);
}`;
// The dust between them: two walls that go round, thin enough to see through. aAt: how high up, 0..1.
const dustV = `${COMMON}
attribute vec2 aAt;varying vec3 vP;varying vec3 vK;
void main(){vK=vec3(atan(position.z,position.x),aAt);vec4 p=modelMatrix*vec4(position,1.);vP=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}`;
const dustF = `${FRAG}
varying vec3 vP;varying vec3 vK;uniform vec3 uAt;uniform float uTurn,uBlow;
void main(){
  vec3 q=vP-uAt;float an=atan(q.z,q.x)/6.2831853,h=vK.y,o=vK.z,t=uTurn*(1.-.25*o);
  float n=textureLod(tN,vec2(an*3.-t*.085+h*.35,h*.55-t*.03+o*.4),1.).x,m=textureLod(tN,vec2(an*11.-t*.33+h*.8,h*1.3-t*.06+o*.7),1.).y,d=length(vP);
  float top=1.-smoothstep(.10,1.,h+(.5-n)*.7),a=smoothstep(.34,.76,n*.6+m*.45+.16*(1.-h))*top*smoothstep(0.,.05,h+.04)*(.86-.22*o)*uBlow*smoothstep(1.,9.,d);
  if(a<.005)discard;
  vec3 c=mix(vec3(.56,.41,.27),vec3(.72,.55,.38),m)*(uLightCol*.07*max(uLight.y,.12)+uAmbUp*.40+uAmbSide*.10)*(.75+.5*n)+flash(vec3(0.,1.,0.))*.07;
  gl_FragColor=vec4(film(air(c,vP)),a);
}`;
// Lines of light in the floor: out from the middle to every stone, with signs between them. What strikes a stone runs down its line.
const sealV = `${COMMON}
varying vec2 vQ;varying vec3 vP;void main(){vQ=position.xz;vec4 p=modelMatrix*vec4(position,1.);vP=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}`;
const sealF = `${FRAG}${SIGNS}
varying vec2 vQ;varying vec3 vP;uniform float uGlow[${MOST}],uCount,uRing,uAll,uRest;
float line(float d,float w,float fw){return 1.-smoothstep(w,w+fw,abs(d));}
void main(){
  float r=length(vQ),an=atan(vQ.y,vQ.x)/6.2831853*uCount,k=floor(an+.5),off=(an-k)*6.2831853/uCount*r,R=uRing,fw=length(fwidth(vQ))*.8+.004;int i=int(mod(k,uCount));
  float g=uGlow[i],run=exp(-pow((r/R-(g*1.15-.1))/.16,2.))*step(.02,g); // the light goes inwards as it fades
  float ray=line(off,.045,fw)*step(4.4,r)*step(r,R-1.6),rings=line(r-R*.40,.05,fw)+line(r-R*.44,.02,fw)+line(r-R*.74,.05,fw)+line(r-R*.90,.03,fw)+line(r-1.75,.035,fw);
  float s1=(R*.90-R*.74),s2=6.2831853*(R*.82)/(uCount*3.),a3=an*3.,j=floor(a3+.5);
  float s=1.-smoothstep(-.012,.016+fw/s1,sign1(vec2((a3-j)*s2,r-R*.82)/s1*1.15,fract(j*.377+.13)))*1.;s*=step(abs(r-R*.82),s1*.5);
  float n2=floor(uCount*.5),b=(an/uCount+uTime*.004)*n2,jb=floor(b+.5),m1=1.-smoothstep(-.012,.016+fw/1.3,sign1(vec2((b-jb)*6.2831853*1.05/n2*1.,r-1.05)/1.0,fract(jb*.61+.2)));m1*=step(r,1.7);
  float wave=.5+.5*sin(uTime*.9-r*.45),hush=uRest*(.30+.35*wave);
  float x=ray*(hush+1.5*g+2.2*run)+rings*(hush*.8+.5*uAll)+s*(hush*.9+1.1*g+uAll)+m1*(.45+.4*wave+uAll);
  float halo=exp(-abs(off)*2.2)*step(4.4,r)*step(r,R)*(g*.10+run*.22)+exp(-r*.5)*.10*uAll;x*=.62+.55*texture2D(tN,vQ/3.1).x; // sand has filled the lines here and there
  x+=halo;if(x<.004)discard;float far=exp(-length(vP)*uHaze*1.5);
  gl_FragColor=vec4(mix(vec3(.07,.50,.70),vec3(.62,.88,1.),sat(x*.55-.25))*x*far,1.);
}`;
// What sits on every tip between one bolt and the next.
const tipV = `${COMMON}
attribute vec3 aP;attribute float aI;uniform float uGlow[${MOST}];uniform vec3 uAt;varying vec2 vQ;varying float vG;
void main(){float g=uGlow[int(aI)];vec3 c=uAt+aP,v=normalize(c),s=normalize(vec3(-v.z,0.,v.x)),u=cross(s,v);float z=1.1+1.9*g+length(c)*.004;vQ=position.xy;vG=.16+g;gl_Position=projectionMatrix*viewMatrix*vec4(c+(s*position.x+u*position.y)*z,1.);}`;
const tipF = `${FRAG}
varying vec2 vQ;varying float vG;
void main(){float r=length(vQ),a=atan(vQ.y,vQ.x)/6.2831853,n=textureLod(tN,vec2(a*2.+uTime*.7,uTime*1.9),0.).x;float arc=smoothstep(.10,.0,abs(r-.22-.42*n*n))*(1.-r);
  float x=(exp(-r*7.)*1.2+exp(-r*3.)*.25*(1.-smoothstep(.7,1.,r))+arc*.5*smoothstep(.45,.7,n))*vG;gl_FragColor=vec4(mix(vec3(.20,.38,1.),vec3(.9,.95,1.),sat(x))*x,1.);}`;

// ------------------------------------------------------------------ what stands there
// Built about its own middle. ring: from the middle to the stones, count: how many, tall: to their tips.
export function circle({ ring = 23, count = 12, tall = 17, seed = 0.31 } = {}) {
  const b = new Mason(seed),
    tips = [],
    r = b.r,
    at = (a, d) => [Math.cos(a) * d, Math.sin(a) * d];
  // the floor: bands of dark slabs, sunk a little this way and that, some of them gone further out
  const bands = [4.6, ring * 0.4, ring * 0.58, ring * 0.76, ring * 0.92, ring * 1.1, ring * 1.27];
  for (let j = 1; j < bands.length; j++) {
    const n = count * (j < 3 ? 2 : 3),
      r0 = bands[j - 1] + 0.05,
      r1 = bands[j] - 0.03;
    for (let i = 0; i < n; i++) {
      if (j > 4 && r() < (j - 4) * 0.24) continue;
      const a0 = ((i + 0.012) / n) * TAU,
        a1 = ((i + 0.988) / n) * TAU,
        y = 0.05 + 0.02 * r() - (j > 4 ? 0.05 * r() : 0),
        p = (a, d, h) => {
          const q = at(a, d);
          return [q[0], h, q[1]];
        };
      b.hex(
        [
          p(a0, r0, -0.6),
          p(a1, r0, -0.6),
          p(a1, r1, -0.6),
          p(a0, r1, -0.6),
          p(a0, r0, y),
          p(a1, r0, y),
          p(a1, r1, y),
          p(a0, r1, y),
        ],
        { mat: DARK, solid: false },
      );
    }
  }
  // the middle: two steps up
  for (const [w, h] of [
    [6.2, 0.22],
    [4.3, 0.44],
  ])
    for (const yaw of [0, Math.PI / 4]) b.block(0, -0.6, 0, w, h + 0.6 - yaw * 0.012, w, { mat: DARK, yaw });
  for (let i = 0; i < count; i++) {
    const a = (i / count) * TAU,
      [x, z] = at(a, ring),
      h = tall * (0.93 + 0.12 * r()),
      yaw = Math.PI / 2 - a,
      body = h - 4.4,
      lean = 0.9; // each leans in over the circle
    b.block(x, -0.8, z, 4.0, 1.35, 3.6, { mat: DARK, yaw, tx: 0.94, tz: 0.94 }).block(
      x,
      0.5,
      z,
      3.2,
      0.7,
      2.8,
      { mat: DARK, yaw, tx: 0.92, tz: 0.92 },
    );
    b.block(x, 1.2, z, 2.5, body, 1.9, { mat: DARK, yaw, tx: 0.66, tz: 0.6, dz: -lean, glyph: 1.62 });
    const t = at(a, ring - lean),
      y = 1.2 + body;
    b.block(t[0], y, t[1], 2.0, 0.5, 1.5, { mat: DARK, yaw, tx: 0.9, tz: 0.9 });
    b.ring(t[0], y + 1.72, t[1], 1.05, 0.26, 0.34, {
      mat: IRON,
      yaw,
      n: 14,
      gap: 0.42,
      from: Math.PI / 2,
      solid: false,
    });
    b.block(t[0], y + 0.4, t[1], 0.42, h - y - 0.4, 0.42, {
      mat: IRON,
      yaw: yaw + 0.78,
      tx: 0.08,
      tz: 0.08,
      solid: false,
    });
    tips.push([t[0], h, t[1]]);
    // a low stone outside each gap, and some that have been thrown down
    const c = ((i + 0.5) / count) * TAU,
      q = at(c, ring * 1.33),
      low = 0.7 + 1.5 * r();
    if (i % 3)
      b.block(q[0], -0.7, q[1], 1.5, low + 0.7, 0.9, {
        mat: DARK,
        yaw: Math.PI / 2 - c + (r() - 0.5) * 0.3,
        tx: 0.8,
        tz: 0.7,
        pitch: (r() - 0.5) * 0.25,
        roll: (r() - 0.5) * 0.2,
      });
  }
  b.rubble(0, 0, 0, ring * 1.5, 26, 0.5, { mat: DARK, solid: false });
  return { b, tips };
}
const disc = (parts, n = 96) => {
  const p = [],
    ix = [];
  for (const [r0, r1, y] of parts) {
    const k = p.length / 3;
    for (let i = 0; i <= n; i++) {
      const c = Math.cos((i / n) * TAU),
        s = Math.sin((i / n) * TAU);
      p.push(c * r0, y, s * r0, c * r1, y, s * r1);
      if (i < n) {
        const q = k + i * 2;
        ix.push(q, q + 1, q + 2, q + 1, q + 3, q + 2);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setIndex(ix);
  return g;
};
// Something turned on a wheel: line is [how far out, how high, and whatever else goes with it] from one end to the other.
const turned = (lines, name, n) => {
  const p = [],
    e = [],
    ix = [],
    k = lines[0][0].length - 2;
  for (const line of lines) {
    const from = p.length / 3;
    line.forEach(([r, y, ...more], j) => {
      for (let i = 0; i <= n; i++) {
        p.push(Math.cos((i / n) * TAU) * r, y, Math.sin((i / n) * TAU) * r);
        e.push(...more);
        if (i < n && j) {
          const q = from + j * (n + 1) + i,
            o = q - n - 1;
          ix.push(o, o + 1, q, o + 1, q + 1, q);
        }
      }
    });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute(name, new THREE.Float32BufferAttribute(e, k));
  g.setIndex(ix);
  return g;
};

export class StormRing {
  // at: { x, y, z } on level ground. bolts: a Lightning, if the game has one already; then whoever owns it keeps it going.
  constructor(stage, at, { ring = 23, count = 12, tall = 17, high = 200, wide = 950, bolts, sound } = {}) {
    Object.assign(this, { at, ring, count, high, wide, sound });
    this.main = stage;
    stage = this.stage = stage.part();
    this.own = !bolts;
    this.bolts = bolts ?? new Lightning(this.main);
    Object.assign(this, {
      t: 0,
      next: 1,
      turn: 0,
      n: 0,
      last: 0,
      all: 0,
      wait: 9,
      calm: 0,
      dark: 0,
      roar: 0,
      wind: null,
      rolls: [],
    });
    this.glow = new Float32Array(MOST);
    const { b, tips } = circle({ ring, count, tall }),
      glow = { value: this.glow },
      u = (this.u = {
        uAt: { value: new THREE.Vector3() },
        uTurn: { value: 0 },
        uBlow: { value: 1 },
        uRing: { value: ring },
        uGlow: glow,
        uCount: { value: count },
        uAll: { value: 0 },
        uRest: { value: 1 },
        uHit: { value: new THREE.Vector4(0, 0, 0, 0) },
      });
    this.tips = tips.map(p => [at.x + p[0], at.y + p[1], at.z + p[2]]);
    const mat = stage.stoneMat([], { defines: { GLYPHS: count } });
    mat.uniforms.uGlow = glow;
    const stones = new THREE.Mesh(b.geometry(), mat);
    stones.renderOrder = 1;
    stage.put(stones, at);
    this.stones = { d: { ...at, yaw: 0 }, solids: b.solids, rooms: [], mesh: stones };
    const add = (g, v, f, order, o = {}) => {
        const m = new THREE.Mesh(
          g,
          stage.mat(v, f, u, { transparent: true, depthWrite: false, side: THREE.DoubleSide, ...o }),
        );
        m.frustumCulled = false;
        m.renderOrder = order;
        stage.put(m, at, false);
        return m;
      },
      light = { blending: THREE.AdditiveBlending };
    const e = ring * 1.6;
    this.clouds = add(
      turned(
        [
          [
            [e * 0.95, high * 0.4, 0],
            [e * 1.05, high * 0.58, 0.03],
            [e * 1.4, high * 0.76, 0.07],
            [e * 2.4, high * 0.92, 0.14],
            [wide * 0.22, high * 0.98, 0.24],
            [wide * 0.42, high * 1.03, 0.44],
            [wide * 0.7, high * 1.08, 0.72],
            [wide, high * 1.12, 1],
          ],
        ],
        'aAt',
        72,
      ),
      cloudV,
      cloudF,
      7.5,
    );
    this.seal = add(
      disc([
        [4.45, ring * 0.93, 0.085],
        [0, 2.1, 0.462],
      ]),
      sealV,
      sealF,
      4,
      light,
    );
    const wall = (o, r, h) =>
      [0, 0.12, 0.3, 0.55, 0.8, 1].map(k => [r * (1 + 0.28 * k * k), h * k - 0.2, k, o]);
    this.dust = add(turned([wall(1, ring * 1.38, 17), wall(0, ring * 1.08, 12)], 'aAt', 60), dustV, dustF, 8);
    const quad = () => {
        const g = new THREE.InstancedBufferGeometry();
        g.setAttribute(
          'position',
          new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3),
        );
        g.setIndex([0, 1, 2, 0, 2, 3]);
        return g;
      },
      N = TOUCH ? 1700 : 3000,
      s = quad(),
      q = quad();
    s.setAttribute('aR', new THREE.InstancedBufferAttribute(new Float32Array(N * 4).map(Math.random), 4));
    s.instanceCount = N;
    this.swarm = add(s, swarmV, swarmF, 9);
    this.most = N;
    q.setAttribute('aP', new THREE.InstancedBufferAttribute(new Float32Array(tips.flat()), 3));
    q.setAttribute('aI', new THREE.InstancedBufferAttribute(new Float32Array(tips.map((_, i) => i)), 1));
    q.instanceCount = count;
    this.sparks = add(q, tipV, tipF, 11, light);
  }
  get on() {
    return this.stage.on;
  }
  show(on) {
    this.stage.show(on);
    if (!on) {
      this.calm = this.dark = this.roar = 0;
      this.wind = null;
    }
  }
  around(x, z, r) {
    return Math.hypot(this.at.x - x, this.at.z - z) < r + this.ring * 1.6 ? [this.stones] : [];
  }
  // How much of what flies about is drawn, 0..1.
  amount(v) {
    this.swarm.geometry.instanceCount = Math.round(this.most * (0.3 + 0.7 * v));
  }
  // One bolt, out of the wall of the eye and onto the tip of the k-th stone.
  strike(k, power) {
    const { at, main, tips, ring, high, u } = this,
      [x, y, z] = tips[k],
      a = Math.atan2(z - at.z, x - at.x) + (Math.random() - 0.5) * 1.3,
      d = ring * (1.75 + 0.9 * Math.random()),
      from = [at.x + Math.cos(a) * d, at.y + high * 0.62, at.z + Math.sin(a) * d],
      far = Math.hypot(main.eye.x - x, main.eye.z - z);
    this.bolts.bolt(from, [x, y, z], {
      power: (power / (1 + far / 500)) * (1 - 0.72 * main.sky.night),
      width: 0.62,
      detail: far < 150 ? 6 : 4,
      branch: 0.09,
      rough: 0.34,
      soft: true,
    });
    this.glow[k] = 1;
    u.uHit.value.set(from[0] - at.x, 0, from[2] - at.z, 1);
    return far;
  }
  // playing: whether anything new may begin. lift: how high over the ground the eye is.
  update(dt, { playing = true, lift = 0 } = {}) {
    if (!this.on) return;
    const { main, at, u, ring, count, glow, sound } = this,
      { eye } = main,
      dx = eye.x - at.x,
      dz = eye.z - at.z,
      D = Math.hypot(dx, dz),
      low = 1 - smooth(40, 220, lift);
    this.t += dt;
    u.uTurn.value = this.turn += dt;
    u.uAt.value.set(at.x - eye.x, at.y - eye.y, at.z - eye.z);
    this.calm = low * (1 - smooth(ring * 0.55, ring * 0.92, D));
    this.dark = low * (1 - smooth(260, 900, D)) * (1 - 0.35 * this.calm);
    const blow = low * smooth(ring * 0.62, ring * 1.05, D) * (1 - smooth(ring * 1.5, ring * 3.4, D));
    this.roar = Math.max(blow, 0.35 * low * (1 - smooth(ring * 2, 320, D)) * (1 - this.calm));
    // round the stones the wind takes hold of whoever is there, and outside them it draws them in a little
    const q = D || 1,
      k = 1.6 * blow,
      pull = 0.5 * smooth(ring, ring * 1.5, D);
    this.wind = blow > 0.02 ? [k * (-dz / q - (dx / q) * pull), k * (dx / q - (dz / q) * pull)] : null;
    for (let i = 0; i < count; i++) glow[i] *= Math.exp(-dt * (this.sweep >= 0 ? 0.5 : 2.1));
    this.all *= Math.exp(-dt * 0.9);
    u.uAll.value = this.all;
    u.uHit.value.w *= Math.exp(-dt * 6);
    const loud = low * (1 - 0.55 * this.calm),
      heard = (d, v) => sound && this.rolls.push({ t: d / 340, d: d + 260 + 700 * this.calm, v });
    if (this.sweep >= 0) {
      // now and then all of them, one after another in a third of a second
      this.sweep += (dt * count) / 0.33;
      while (this.last < Math.min(count, this.sweep)) {
        const d = this.strike(this.last++, 0.62);
        if (this.last === count) {
          heard(d, 1.0 * loud);
          this.all = 1;
          this.sweep = -1;
          this.next = 3.2;
          if (sound && D < 90) sound.thud(0.7 * low);
        }
      }
    } else if (playing && (this.next -= dt) < 0) {
      if (--this.wait < 0) {
        this.wait = 12 + Math.floor(8 * Math.random());
        this.next = 1.6;
        this.due = 1.5;
      } else {
        this.n = (this.n + (Math.random() < 0.7 ? 5 : 1 + Math.floor(Math.random() * (count - 1)))) % count;
        const d = this.strike(this.n, 0.26);
        this.next = 0.55 + 0.75 * Math.random() ** 1.5;
        if (D < 700) {
          const w = this.tips[this.n];
          if (D < 120)
            sound?.zap(
              (0.16 * loud) / (1 + d / 30),
              Math.sin(Math.atan2(w[0] - eye.x, -(w[2] - eye.z)) + eye.yaw) * 0.7,
            );
          if (this.wait % 3 === 0) heard(d, 0.34 * loud);
        } else if (this.wait % 5 === 0 && D < 3500) heard(d, 0.5 * low);
      }
    }
    if (this.due > 0 && (this.due -= dt) <= 0) {
      this.sweep = 0;
      this.last = 0;
    } // a held breath first
    for (const r of [...this.rolls])
      if ((r.t -= dt) < 0) {
        sound.thunder(r.d, r.v);
        this.rolls.splice(this.rolls.indexOf(r), 1);
      }
    if (this.own) this.bolts.update(dt);
    const near = D < 420 && lift < 400;
    this.swarm.visible = this.dust.visible = near;
    this.seal.visible = D < 700;
    u.uBlow.value = 1 - 0.75 * smooth(150, 420, D);
  }
}
