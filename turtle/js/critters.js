// The bodies: hatchlings, gulls, crabs, seals. Each is modelled once out of clay and moved by the graphics card.
import { Clay, Herd } from './clay.js';
import { smooth, lerp } from 'base/random.js';

export const SHELLS = [
  [0.1, 0.16, 0.12],
  [0.62, 0.16, 0.1],
  [0.1, 0.3, 0.52],
  [0.72, 0.45, 0.06],
  [0.34, 0.14, 0.44],
  [0.06, 0.4, 0.34],
  [0.75, 0.24, 0.36],
  [0.55, 0.6, 0.62],
  [0.36, 0.22, 0.1],
  [0.42, 0.58, 0.1],
]; // what the players may pick
export const HATS = ['Nothing', 'Party cone', 'Seaweed', 'Bottle cap', 'Flower'];
const SKIN = [0.115, 0.135, 0.125, 0],
  PALE = [0.62, 0.56, 0.42, 0],
  SHELL = [1, 1, 1, 1];

// A hatchling, one unit long, nose towards -z. Parts: 1-4 flippers, 5 head, 6 eyes, 11-14 hats.
function turtle(q) {
  const c = new Clay(),
    N = Math.round(18 * q),
    fine = q > 0.7;
  const out = a => {
    const b = Math.cos(a);
    return [0.36 * Math.sin(a) * (1 - 0.13 * b), -0.02 - 0.44 * b - 0.05 * (b < -0.8 ? b + 0.8 : 0)];
  }; // seen from above: wide shoulders, narrow behind
  c.sheet(
    N,
    Math.max(4, Math.round(8 * q)),
    (u, v) => {
      const [x, z] = out(u * 6.2832),
        s = Math.sin(v * 1.5708),
        k = Math.max(0, Math.cos(v * 1.5708));
      return [
        x * s,
        0.13 + 0.215 * k ** 0.85 * (1 - 0.18 * z) + 0.018 * Math.max(0, 1 - Math.abs(x * s) / 0.05) * s,
        -0.02 + (z + 0.02) * s,
      ];
    },
    SHELL,
    [0, 0, 0, 0],
    1,
  );
  c.sheet(
    N,
    2,
    (u, v) => {
      const [x, z] = out(u * 6.2832),
        k = 1 + 0.09 * Math.sin(v * 3.1416),
        w = fine ? 1 + 0.025 * Math.sin(u * 6.2832 * 12) : 1;
      return [x * k * w, 0.135 - 0.05 * v, -0.02 + (z + 0.02) * k * w];
    },
    [0.75, 0.72, 0.6, 0.7],
    [0, 0, 0, 0],
    2,
  );
  c.sheet(
    N,
    3,
    (u, v) => {
      const [x, z] = out(u * 6.2832),
        s = 1 - v;
      return [x * s, 0.085 - 0.05 * Math.sin(v * 1.5708), -0.02 + (z + 0.02) * s];
    },
    PALE,
    [0, 0, 0, 0],
    3,
  );
  // flippers: long in front, short behind
  for (const s of [-1, 1]) {
    c.sheet(
      fine ? 8 : 4,
      fine ? 5 : 2,
      (u, v) => {
        const l = 0.62 * u,
          w = 0.115 * Math.sin(Math.min(1, u * 1.6 + 0.35) * 1.5708) * (1 - 0.75 * u ** 2.2),
          a = v * 6.2832,
          back = 0.3 * u * u;
        return [
          s * (0.24 + l * 0.86),
          0.1 + 0.022 * (1 - u) * Math.sin(a) + 0.02 * u,
          -0.27 + back - w * Math.cos(a),
        ];
      },
      (u, v) => [
        ...SKIN.slice(0, 3).map(k => k * (0.8 + 0.9 * (v > 0.3 && v < 0.7 ? 0 : 1) * smooth(0.6, 1, u))),
        0,
      ],
      [s < 0 ? 1 : 2, s * 0.24, 0.1, -0.27],
      4,
    );
    c.sheet(
      fine ? 5 : 3,
      fine ? 5 : 2,
      (u, v) => {
        const w = 0.085 * Math.sin(Math.min(1, u + 0.4) * 1.5708) * (1 - 0.6 * u ** 3),
          a = v * 6.2832;
        return [
          s * (0.17 + 0.23 * u),
          0.085 + 0.018 * (1 - u) * Math.sin(a),
          0.29 + 0.17 * u - w * Math.cos(a),
        ];
      },
      SKIN,
      [s < 0 ? 3 : 4, s * 0.17, 0.085, 0.29],
      4,
    );
  }
  // head: too big for it, as it should be
  const H = [5, 0, 0.17, -0.4];
  c.tube(
    [
      [0, 0.15, -0.3, 0.01, 0.01],
      [0, 0.155, -0.36, 0.105, 0.09],
      [0, 0.185, -0.48, 0.135, 0.12],
      [0, 0.185, -0.58, 0.125, 0.105],
      [0, 0.155, -0.67, 0.075, 0.062],
      [0, 0.135, -0.71, 0.002, 0.002],
    ],
    Math.round(12 * q),
    Math.round(11 * q),
    (u, v, p) => {
      const low = smooth(0.17, 0.1, p[1]),
        plate = p[1] > 0.22 ? 0.75 : 1;
      return [
        lerp(SKIN[0] * plate, PALE[0], low),
        lerp(SKIN[1] * plate, PALE[1], low),
        lerp(SKIN[2] * plate, PALE[2], low),
        0,
      ];
    },
    H,
    4,
  );
  for (const s of [-1, 1]) {
    const e = [s * 0.112, 0.205, -0.555],
      P = [6, ...e];
    c.ball(e, [0.05, 0.057, 0.057], fine ? 10 : 5, [0.012, 0.011, 0.014, 0], P, 5);
    if (fine) {
      c.ball([s * 0.151, 0.228, -0.577], [0.014, 0.016, 0.016], 6, [1.6, 1.6, 1.6, 0], P, 6);
      c.ball([s * 0.155, 0.19, -0.55], [0.007, 0.008, 0.008], 4, [1, 1, 1, 0], P, 6);
    }
  }
  // hats, all packed: only the one that is worn is let out
  const h = (n, f) => {
      c.part = [10 + n, 0, 0.29, -0.5];
      f();
      c.part = [0, 0, 0, 0];
    },
    few = Math.max(5, Math.round(12 * q));
  h(1, () => {
    c.sheet(
      few,
      3,
      (u, v) => {
        const a = u * 6.2832,
          r = 0.085 * (1 - v);
        return [Math.sin(a) * r, 0.285 + 0.24 * v, -0.49 - Math.cos(a) * r];
      },
      (u, v) => ((u * 3 + v * 2) % 1 < 0.5 ? [0.85, 0.1, 0.16, 0] : [0.9, 0.82, 0.25, 0]),
    );
    c.ball([0, 0.535, -0.49], [0.03, 0.03, 0.03], 6, [0.95, 0.95, 0.95, 0]);
  });
  h(2, () => {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * 6.28 + 0.3;
      c.sheet(
        1,
        4,
        (u, v) => [
          Math.sin(a) * (0.02 + 0.15 * v) + (u - 0.5) * 0.05 * Math.cos(a) * (1.2 - v),
          0.3 + 0.07 * Math.sin(v * 2.6) - 0.1 * v * v,
          -0.49 - Math.cos(a) * (0.02 + 0.13 * v) + (u - 0.5) * 0.05 * Math.sin(a),
        ],
        [0.12, 0.22, 0.05, 0],
      );
    }
  });
  h(3, () => {
    const R = u => 0.105 + (Math.round(u * 32) % 2 ? 0.01 : 0);
    c.sheet(
      fine ? 32 : 8,
      2,
      (u, v) => {
        const a = u * 6.2832,
          r = v < 0.5 ? R(u) : 0.098;
        return [Math.sin(a) * r, 0.285 + 0.05 * v, -0.49 - Math.cos(a) * r];
      },
      [0.72, 0.1, 0.08, 0],
    );
    c.sheet(
      few,
      1,
      (u, v) => {
        const a = u * 6.2832,
          r = 0.098 * (1 - v);
        return [Math.sin(a) * r, 0.336, -0.49 - Math.cos(a) * r];
      },
      (u, v) => (v > 0.4 ? [0.9, 0.88, 0.8, 0] : [0.72, 0.1, 0.08, 0]),
    );
  });
  h(4, () => {
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * 6.2832;
      c.ball(
        [Math.sin(a) * 0.055, 0.31 + 0.012 * (i % 2), -0.49 - Math.cos(a) * 0.055],
        [0.046, 0.016, 0.046],
        6,
        [0.95, 0.36, 0.52, 0],
      );
    }
    c.ball([0, 0.325, -0.49], [0.03, 0.022, 0.03], 6, [0.95, 0.75, 0.12, 0]);
  });
  return c;
}
// aDo: stride 0..1, in the water 0..1, buried 0..1, panic 0..1. aTint.w: pattern + 4 * hat. aHow.w: where in the stride.
const TURTLE = /* glsl */ `
int k=int(aPart.x+.5);float ph=aHow.w,go=aDo.x,wa=aDo.y,dig=aDo.z,mad=aDo.w,hat=floor(aTint.w/4.);
if(k>10&&k<20&&float(k-10)!=hat){gl_Position=vec4(0.,0.,2.,1.);p=vec3(0.);at.w=0.;}
if(k>=1&&k<=4){
  float s=k==1||k==3?-1.:1.,front=k<=2?1.:0.;vec3 o=aPart.yzw;p-=o;
  float t=ph+(s*(front*2.-1.)>0.?0.:3.1416);float sw=sin(t)*go*(1.-wa),up=max(0.,cos(t))*go*(1.-wa);
  float beat=(sin(ph)+.18*sin(ph*2.))*wa*mix(.35,1.,go),fl=mad*sin(uTime*31.+s*1.3+front);
  if(front>0.)rx(p,-cos(ph)*.62*wa*go);ry(p,s*(-sw*(front>0.?.75:.45)+wa*(.12-.42*cos(ph)*go)*front+wa*(1.-front)*(-.55+.12*sin(ph))+fl*.5));ry(n,s*-sw*.6);
  rz(p,s*(up*.42-.10*(1.-wa)+beat*(front>0.?1.05:.16)+fl*.7+dig*.3));p*=mix(1.,.55,dig);p+=o;
}
if(k>=5){vec3 o=vec3(0.,.16,-.34);
  if(k==6){float bl=step(.965,fract(uTime*.23+aTint.x*7.+aAt.w*13.))+.55*step(.2,mad)*0.;vec3 e=aPart.yzw;p.y=e.y+(p.y-e.y)*mix(1.+.25*mad,.12,bl);p.xz=e.xz+(p.xz-e.xz)*(1.+.2*mad);}
  p-=o;ry(p,(sin(ph*.5)*.16*go+.5*(smoothstep(.2,.5,sin(uTime*.9+aTint.y*20.))-smoothstep(.2,.5,-sin(uTime*.63+aTint.x*31.)))*(1.-go))*(1.-mad)+mad*sin(uTime*23.)*.2);rx(p,.10*sin(ph)*go*(1.-wa)+(.10-.09*sin(ph-.8)*go)*wa+(.14+.12*sin(uTime*1.1+aTint.z*9.))*(1.-go)*(1.-wa)*(1.-dig)+.35*mad);p.z+=dig*.18;p+=o;}
rz(p,sin(ph)*.13*go*(1.-wa));rz(n,sin(ph)*.13*go*(1.-wa));p.y+=abs(cos(ph))*.045*go*(1.-wa)-dig*.17;p.z+=sin(ph*2.)*.02*go;p.y-=(sin(ph)*.055*go+sin(uTime*1.3+aTint.y*11.)*.03)*wa;rx(p,sin(ph-.6)*.09*go*wa+sin(ph*2.)*.05*go*(1.-wa));`;
const TURTLESKIN = /* glsl */ `
int kd=int(vW.z+.5);float pat=mod(vT.w,4.);vec4 nn=texture2D(tN,vL.xz*2.3+vT.xy*3.);
if(kd==1){ // the plates of the shell, and the player's pattern on them
  vec2 q=vec2(abs(vL.x),vL.z+.02);float mid=smoothstep(.10,.125,q.x+.02*sin(q.y*40.)),row=q.y/.175+mid*.5;float f=abs(fract(row)-.5)*2.,line=smoothstep(.80,.97,f)*step(q.x,.30);line=max(line,(1.-smoothstep(.0,.016,abs(q.x-.115)))*step(abs(q.y),.42));
  float rings=.5+.5*sin((1.-f)*9.+q.x*60.);alb*=.74+.34*rings*(1.-line);alb*=1.-.62*line;
  if(pat>1.5)alb=mix(alb,vec3(.80,.74,.52),(1.-smoothstep(.055,.075,length(vec2(fract(vL.x*5.+.5)-.5,fract(vL.z*5.)-.5))/2.4))*.9);
  else if(pat>.5)alb=mix(alb,vec3(.80,.74,.52),smoothstep(.55,.75,sin(vL.z*26.+abs(vL.x)*16.))*.8);
  n=normalize(n+vec3(nn.z-.5,0.,nn.w-.5)*.35);wet=.55;
}else if(kd==2)alb*=.8+.4*nn.x;
else if(kd==4){float sc=texture2D(tN,vL.xz*9.+vW.xy).x;alb*=.7+.65*sc;wet=.4;thin=.5;}
else if(kd==5)wet=2.2;else if(kd==6)wet=0.;
wet+=vD.y*.7;float dust=(1.-vD.y)*.35*smoothstep(.45,.7,nn.x)*step(float(kd),4.);alb=mix(alb,vec3(.60,.50,.36),dust);`;

// A gull. Nothing about it is to scale with your nerves: from here its wings are twenty-six long. Parts: 1, 2 wings (y: how far out); 3 legs; 4 head; 5 lower beak.
function gull() {
  const c = new Clay(),
    W = [0.8, 0.8, 0.78, 0],
    G = [0.36, 0.39, 0.43, 0],
    BK = [0.03, 0.03, 0.035, 0],
    Y = [0.92, 0.56, 0.06, 0],
    P = [0.8, 0.5, 0.4, 0];
  c.tube(
    [
      [0, 0.1, 5.4, 0.05, 0.05],
      [0, 0.1, 4.2, 0.9, 0.5],
      [0, 0, 2, 1.55, 1.35],
      [0, -0.1, -0.6, 1.75, 1.7],
      [0, 0.15, -2.6, 1.4, 1.45],
      [0, 0.55, -3.9, 1.0, 1.05],
      [0, 0.7, -4.6, 0.6, 0.6],
    ],
    16,
    16,
    (u, v, p) => (p[1] > 0.75 - 0.1 * p[2] && p[2] > -2 ? G : W),
    [0, 0, 0, 0],
    1,
  );
  c.sheet(
    8,
    3,
    (u, v) => {
      const x = (u - 0.5) * 2;
      return [x * (0.7 + 1.5 * v), 0.15 - 0.15 * Math.abs(x), 4.2 + 2.9 * v - 0.6 * x * x * v];
    },
    (u, v) => (v > 0.93 ? [0.72, 0.72, 0.7, 0] : W),
    [0, 0, 0, 0],
    1,
  );
  // head, with the look it has
  const H = [4, 0, 0.7, -3.9];
  c.ball([0, 0.95, -4.75], [0.92, 0.95, 1.2], 16, W, H, 1);
  c.tube(
    [
      [0, 0.95, -5.6, 0.36, 0.42],
      [0, 0.88, -6.4, 0.27, 0.32],
      [0, 0.72, -7.05, 0.19, 0.24],
      [0, 0.36, -7.42, 0.04, 0.1],
    ],
    10,
    8,
    Y,
    H,
    2,
  );
  c.tube(
    [
      [0, 0.72, -5.55, 0.32, 0.22],
      [0, 0.56, -6.3, 0.24, 0.2],
      [0, 0.5, -6.85, 0.05, 0.08],
    ],
    8,
    6,
    (u, v) => (v > 0.45 && v < 0.8 ? [0.75, 0.05, 0.03, 0] : Y),
    [5, 0, 0.7, -5.3],
    2,
  );
  for (const s of [-1, 1]) {
    c.ball([s * 0.7, 1.12, -5.2], [0.17, 0.25, 0.25], 12, [0.95, 0.8, 0.25, 0], H, 3);
    c.ball([s * 0.8, 1.12, -5.27], [0.1, 0.13, 0.13], 8, [0.005, 0.005, 0.005, 0], H, 3);
    c.sheet(
      4,
      2,
      (u, v) => [s * (0.62 + 0.3 * v), 1.4 - 0.16 * u, -4.9 - 0.62 * u],
      [0.55, 0.55, 0.53, 0],
      H,
      1,
    );
  }
  for (const s of [-1, 1]) {
    const chord = k => [
      lerp(-1.5, -2.5, smooth(0, 0.45, k)) + 3.1 * smooth(0.45, 1, k),
      lerp(1.9, 1.3, smooth(0, 0.45, k)) + 1.75 * smooth(0.45, 1, k),
    ]; // leading and trailing edge, wing spread
    for (const top of [1, 0])
      c.sheet(
        26,
        6,
        (u, v) => {
          const [a, b] = chord(u),
            th = 0.22 * (1 - u) * Math.sin(Math.min(1, v * 1.7) * 3.14159) * (top ? 1 : -0.4);
          return [
            s * (0.9 + u * 12),
            0.55 + th - 0.12 * v,
            lerp(a, b, v) + (v > 0.9 && u > 0.35 ? 0.24 * Math.abs(Math.sin(u * 62)) : 0),
          ];
        },
        (u, v) =>
          u > 0.8
            ? Math.abs(u - 0.93) < 0.022 && v > 0.3
              ? W
              : BK
            : top
              ? v > 0.86
                ? W
                : G
              : [0.7, 0.71, 0.72, 0],
        (u, v) => [s < 0 ? 1 : 2, u, v, 0],
        1,
      );
    c.part = [3, s * 0.75, -1.1, 0.9];
    c.tube(
      [
        [s * 0.75, -0.9, 0.9, 0.3, 0.3],
        [s * 0.75, -2.2, 1.2, 0.15, 0.15],
        [s * 0.75, -4.4, 0.6, 0.12, 0.12],
      ],
      7,
      7,
      P,
      c.part,
      2,
    );
    c.sheet(
      6,
      2,
      (u, v) => {
        const a = (u - 0.5) * 1.5;
        return [
          s * 0.75 + Math.sin(a) * 1.7 * v,
          -4.45 + 0.12 * (1 - v) * Math.abs(Math.cos(u * 9.4248)),
          0.7 - Math.cos(a) * 1.75 * v * (1 - 0.13 * Math.abs(Math.sin(u * 6.2832))),
        ];
      },
      P,
      c.part,
      2,
    );
  }
  return c;
}
// aDo: folded 0..1, legs down 0..1, head down 0..1, beak open 0..1. aHow.w: the beat of its wings; aTint.w: how hard they beat.
const GULL = /* glsl */ `
int k=int(aPart.x+.5);float s=k==1?-1.:1.;
if(k==1||k==2){float u=aPart.y,b=sin(aHow.w)*.75*aTint.w+.10,b2=sin(aHow.w-.95)*.62*aTint.w-.20,m=min(u,.45)*12.,o=max(0.,u-.45)*12.;
  float tip=smoothstep(.72,1.,u);b2+=tip*(.22-.38*cos(aHow.w-.5)*aTint.w);vec3 w=p;w.x=s*(.9+m*cos(b)+o*cos(b+b2));w.y=p.y+m*sin(b)+o*sin(b+b2);w.z+=.8*max(0.,-cos(aHow.w))*u*aTint.w;
  float v=aPart.z;vec3 f=vec3(s*(1.45-.55*u+.35*sin(v*3.)),1.05-.55*v-.35*u*(1.-v)+.2*u,-1.5+u*7.6+v*(1.6-1.9*u));
  n=normalize(mix(vec3(-sin(b+b2*step(.45,u))*s,cos(b+b2*step(.45,u)),0.),vec3(s,.45,0.),aDo.x));p=mix(w,f,aDo.x);}
if(k==3){vec3 o=vec3(aPart.y,-1.,.9);float st=sin(aTint.y+(aPart.y>0.?0.:3.1416));p-=o;rx(p,(1.-aDo.y)*(1.45+.05*sin(uTime*2.+aPart.y))+st*.5*aDo.y*aTint.z);p.y+=max(0.,st)*.5*aDo.y*aTint.z;p.y+=(1.-aDo.y)*.5;p+=o;}
if(k==4||k==5){if(k==5){p.yz-=vec2(.7,-5.2);rx(p,-.55*aDo.w);p.yz+=vec2(.7,-5.2);}vec3 o=vec3(0.,.4,-3.4);p-=o;ry(p,aTint.x*(1.-.7*aDo.z));ry(n,aTint.x*(1.-.7*aDo.z));rz(p,-aTint.x*.25);rx(p,-1.0*aDo.z);p.y+=aDo.x*(1.-aDo.z)*1.6;p.z+=aDo.x*(1.-aDo.z)*.9;p+=o;}
if(k==0){float a=smoothstep(-2.4,-4.4,p.z)*aDo.x*(1.-aDo.z);p.y+=a*1.5;p.z+=a*.8;p.y-=smoothstep(-2.4,-4.4,p.z)*aDo.z*1.6;float tl=smoothstep(4.1,6.6,p.z);p.x*=1.+tl*(.55*aDo.y*(1.-aDo.x)+.12*sin(uTime*1.1+aTint.y));p.y+=tl*(.5*sin(uTime*1.7)*(1.-aDo.x)*.4-.9*aDo.y*(1.-aDo.x));p.xy*=1.+.05*aDo.x*pow(sat(sin(uTime*.8)),12.)*sin(uTime*46.);}`;
const GULLSKIN = /* glsl */ `
int kd=int(vW.z+.5);vec4 nn=texture2D(tN,vW.xy*vec2(3.,.6)+.2);
if(kd==1){float ft=texture2D(tN,vW.xy*vec2(5.,1.3)).x;alb*=.84+.28*ft;alb*=1.-.13*smoothstep(.86,1.,abs(sin(vW.x*62.)))*step(.3,vW.y);n=normalize(n+vec3(nn.z-.5,nn.w-.5,nn.z-.5)*.35);thin=.55;wet=.05;}
else if(kd==2)wet=.5;else wet=1.8;`;

function crab() {
  const c = new Clay(),
    A = [0.62, 0.19, 0.07, 0],
    B = [0.8, 0.42, 0.2, 0];
  c.sheet(
    18,
    9,
    (u, v) => {
      const a = u * 6.2832,
        b = v * 3.1416,
        s = Math.sin(b);
      return [
        1.25 * s * Math.sin(a) * (1 + 0.12 * Math.cos(a)),
        0.95 + 0.48 * Math.cos(b),
        -0.85 * s * Math.cos(a),
      ];
    },
    (u, v) => (v > 0.55 ? B : A),
    [0, 0, 0, 0],
    1,
  );
  for (const s of [-1, 1]) {
    c.tube(
      [
        [s * 0.35, 1.2, -0.7, 0.07, 0.07],
        [s * 0.4, 1.75, -0.85, 0.06, 0.06],
      ],
      6,
      2,
      A,
      [6, s, 0, 0],
      2,
    );
    c.ball([s * 0.41, 1.86, -0.87], [0.15, 0.19, 0.15], 8, [0.01, 0.01, 0.012, 0], [6, s, 0, 0], 3);
    for (let i = 0; i < 4; i++) {
      const z = -0.35 + i * 0.36,
        w = (i - 1.5) * 0.45;
      c.tube(
        [
          [s * 1.05, 0.85, z, 0.14, 0.14],
          [s * 1.75, 1.35, z + w * 0.5, 0.13, 0.13],
          [s * 2.25, 0.75, z + w * 0.9, 0.09, 0.09],
          [s * 2.55, 0.0, z + w * 1.1, 0.02, 0.02],
        ],
        6,
        7,
        (u, v) => (v > 0.7 ? B : A),
        [s < 0 ? 1 : 2, i, 0, 0],
        2,
      );
    }
    const big = s < 0 ? 1.25 : 0.9,
      P = [s < 0 ? 3 : 4, s * 1.0, 0.95, -0.55];
    c.tube(
      [
        [s * 1.0, 0.95, -0.55, 0.2, 0.2],
        [s * 1.75, 1.15, -1.0, 0.2, 0.2],
        [s * 1.45, 1.15, -1.55, 0.22, 0.22],
      ],
      7,
      6,
      A,
      P,
      2,
    );
    c.tube(
      [
        [s * 1.45, 1.15, -1.45, 0.15, 0.15],
        [s * 1.5, 1.2, -1.9, 0.36 * big, 0.44 * big],
        [s * 1.35, 1.3, -2.45, 0.22 * big, 0.26 * big],
        [s * 1.05, 1.42, -2.95, 0.02, 0.03],
      ],
      8,
      8,
      (u, v) => (v > 0.75 ? [0.85, 0.72, 0.55, 0] : A),
      P,
      2,
    );
    c.tube(
      [
        [s * 1.3, 0.98, -2.05, 0.16, 0.16],
        [s * 1.12, 0.95, -2.5, 0.12, 0.12],
        [s * 0.98, 1.15, -2.9, 0.02, 0.02],
      ],
      6,
      5,
      [0.85, 0.72, 0.55, 0],
      [P[0] + 4, ...P.slice(1)],
      2,
    );
  }
  return c;
}
// aDo: scuttling 0..1, claws up 0..1, holding 0..1, waving its big claw 0..1
const CRAB = /* glsl */ `
int k=int(aPart.x+.5);float ph=aHow.w;
if(k==1||k==2){float t=ph+aPart.y*3.1416+(k==1?0.:1.6)+aPart.y*.35,far=smoothstep(1.,2.5,abs(p.x));p.y+=max(0.,sin(t))*.75*far*aDo.x+far*.25*aDo.y*max(0.,sin(uTime*7.+aPart.y*1.9))*(1.-aDo.x);p.x+=cos(t)*.46*far*aDo.x;p.z+=cos(t)*.10*far*aDo.x*(aPart.y-1.5);}
if(k==3||k==4||k==7||k==8){vec3 o=aPart.yzw;p-=o;float big=k==3||k==7?1.:0.,wv=aDo.w*big;rx(p,(.75*aDo.y+.12*sin(uTime*2.+o.x))*(1.-aDo.z*.6)+wv*(.75+.65*sin(uTime*4.6)));ry(p,(o.x>0.?1.:-1.)*(wv*.5*cos(uTime*4.6)-.32*aDo.y*(1.-aDo.z)*sin(uTime*5.+o.x)-.12));rz(p,aDo.z*.10*sin(uTime*13.+o.x));if(k>6)p.y-=(.10+.22*max(0.,sin(uTime*(3.+9.*aDo.y))))*(1.-aDo.z)*smoothstep(-1.2,-2.2,p.z);p+=o;}
if(k==6){float h=max(0.,p.y-1.2),bl=smoothstep(.93,.97,sin(uTime*.9+aPart.y*.6));p.x+=h*(.22*sin(uTime*1.7+aPart.y)+.1*aPart.y*aDo.y);p.z-=h*.25*sin(uTime*1.1+aPart.y*2.);p.y-=h*.75*bl;}
if(k!=1&&k!=2){p.y+=.13*abs(sin(ph))*aDo.x+.28*aDo.y+.03*sin(uTime*2.3);rx(p,.20*aDo.y);rz(p,.09*sin(ph)*aDo.x);rx(n,.20*aDo.y);}`;
const CRABSKIN = /* glsl */ `int kd=int(vW.z+.5);vec4 nn=texture2D(tN,vL.xz*.45+.3);if(kd==1){alb*=.65+.75*nn.x;n=normalize(n+vec3(nn.z-.5,0.,nn.w-.5)*.9);}wet=kd==3?2.:.45;`;

function seal() {
  const c = new Clay(),
    D = [0.17, 0.175, 0.18, 0],
    L = [0.4, 0.39, 0.36, 0],
    col = (u, v, p) => (p[1] < -0.7 ? L : D);
  c.tube(
    [
      [0, 0, 9.5, 0.1, 0.1],
      [0, 0, 8, 0.8, 0.6],
      [0, 0, 5, 1.8, 1.6],
      [0, 0, 0, 2.7, 2.5],
      [0, 0.1, -4, 2.2, 2.1],
      [0, 0.5, -6.6, 1.45, 1.45],
      [0, 0.75, -8.2, 1.35, 1.3],
      [0, 0.55, -9.4, 0.85, 0.7],
      [0, 0.5, -9.95, 0.05, 0.05],
    ],
    16,
    26,
    col,
    [0, 0, 0, 0],
    1,
  );
  c.ball([0, 0.72, -9.75], [0.3, 0.2, 0.22], 8, [0.02, 0.02, 0.02, 0], [0, 0, 0, 0], 3);
  for (const s of [-1, 1]) {
    c.ball([s * 0.85, 1.3, -8.7], [0.3, 0.33, 0.33], 10, [0.012, 0.01, 0.01, 0], [0, 0, 0, 0], 3);
    c.sheet(
      6,
      4,
      (u, v) => [s * (2 + 3 * u), -1 - 0.7 * u, -2.6 + 2.2 * u + (v - 0.5) * 1.9 * (1 - 0.55 * u)],
      D,
      [1, s, 0, 0],
      1,
    );
    c.sheet(
      7,
      5,
      (u, v) => [
        s * (0.1 + (0.35 + 1.5 * v) * (0.35 + 0.9 * u)),
        0.1 * Math.sin(u * 3),
        8.4 + 3.3 * u - 0.9 * u * v * v,
      ],
      D,
      [2, s, 0, 0],
      1,
    );
    for (let i = 0; i < 4; i++)
      c.tube(
        [
          [s * 0.5, 0.45 - i * 0.12, -9.6, 0.025, 0.025],
          [s * 1.5, 0.3 - i * 0.25, -9.9 + i * 0.1, 0.012, 0.012],
        ],
        3,
        2,
        [0.75, 0.72, 0.65, 0],
        [0, 0, 0, 0],
        3,
      );
  }
  return c;
}
// aDo: how hard it swims 0..1, something in its teeth 0..1, how sharply it turns -1..1, mouth and fore flippers out 0..1.
// It swims as true seals do: the hind end and its two fans sweep from side to side, the fore flippers steer and lie flat at speed.
const SEAL = /* glsl */ `int k=int(aPart.x+.5);float ph=aHow.w,z0=p.z,b=max(0.,z0+2.)/11.,am=b*b*(.55+1.75*aDo.x),sw=sin(ph-z0*.26)*am;
if(k==1){vec3 o=vec3(aPart.y*2.,-1.,-2.6);p-=o;float tuck=(1.-aDo.w)*(.55+.45*aDo.x);rz(p,aPart.y*(-.55*tuck+.30*sin(ph*.5)*(1.-tuck)-.35*aDo.w));ry(p,-aPart.y*(.75*tuck)+aDo.z*.5);p+=o;}
if(k==2){float f=sin(ph-z0*.26-.9);p.x*=.75+.35*abs(f);p.y+=(aPart.y*f)*.28*(p.z-8.4);}
float fw=max(0.,-z0-4.)/6.;p.x+=sw-aDo.z*(b*b*3.2+fw*fw*2.2)-sin(ph+.6)*.28*fw*aDo.x;ry(n,-cos(ph-z0*.26)*.35*b*aDo.x);p.y+=sin(ph*.5)*.12*b;
if(z0<-4.){vec3 o=vec3(0.,.3,-4.5);p-=o;ry(p,sin(uTime*17.)*.13*aDo.y+sin(uTime*.7)*.16*(1.-aDo.x));rx(p,.22*aDo.y+.10*sin(uTime*.9)*(1.-aDo.x));rz(p,sin(uTime*17.+.8)*.25*aDo.y);p+=o;}
p.xy*=1.+.02*sin(uTime*1.4)*(1.-b);`;
const SEALSKIN = /* glsl */ `int kd=int(vW.z+.5);vec4 nn=texture2D(tN,vL.xz*.12+.3);if(kd==1){alb*=.75+.5*smoothstep(.42,.62,nn.x);alb=mix(alb,alb*.45,smoothstep(.60,.68,texture2D(tN,vL.xz*.31+vL.y*.2).y));n=normalize(n+vec3(nn.z-.5,0.,nn.w-.5)*.2);}wet=1.3;`;

// An egg waiting in the sand, and the half that is left. aDo.x: how wildly it rocks.
function egg() {
  const c = new Clay();
  c.sheet(
    14,
    10,
    (u, v) => {
      const a = u * 6.2832,
        b = v * 3.1416;
      return [0.62 * Math.sin(b) * Math.sin(a), 0.62 * Math.cos(b), -0.62 * Math.sin(b) * Math.cos(a)];
    },
    [0.86, 0.83, 0.75, 0],
  );
  return c;
}
function cup() {
  const c = new Clay();
  for (const k of [1, 0.95])
    c.sheet(
      18,
      5,
      (u, v) => {
        const a = u * 6.2832,
          b = 3.1416 - v * (1.35 + 0.22 * (Math.round(u * 18) % 2) + 0.2 * Math.sin(a * 2));
        return [
          0.62 * k * Math.sin(b) * Math.sin(a),
          0.62 * k * Math.cos(b),
          -0.62 * k * Math.sin(b) * Math.cos(a),
        ];
      },
      k < 1 ? [0.75, 0.68, 0.56, 0] : [0.86, 0.83, 0.75, 0],
    );
  return c;
}
const EGG = `rz(p,sin(uTime*21.+aTint.w*9.)*.12*aDo.x);rx(p,cos(uTime*17.+aTint.w*5.)*.10*aDo.x);`,
  EGGSKIN = `vec4 nn=texture2D(tN,vL.xy*.7+vT.w);alb*=.82+.3*nn.x;thin=.6;wet=.12;if(vD.x>.5){float k=abs(texture2D(tN,vL.xy*.5+vT.w).x-.5);alb*=1.-.75*(1.-smoothstep(.0,.02,k));}`;

export const bodies = (stage, most, close) => ({
  near: new Herd(stage, { clay: turtle(1), max: close, bend: TURTLE, skin: TURTLESKIN }),
  far: new Herd(stage, { clay: turtle(0.42), max: most, bend: TURTLE, skin: TURTLESKIN, shadow: false }),
  gulls: new Herd(stage, { clay: gull(), max: 6, bend: GULL, skin: GULLSKIN, shadow: 1 }),
  crabs: new Herd(stage, { clay: crab(), max: 20, bend: CRAB, skin: CRABSKIN }),
  seals: new Herd(stage, { clay: seal(), max: 10, bend: SEAL, skin: SEALSKIN, shadow: false }),
  eggs: new Herd(stage, { clay: egg(), max: most, bend: EGG, skin: EGGSKIN }),
  cups: new Herd(stage, { clay: cup(), max: most, skin: EGGSKIN }),
});
