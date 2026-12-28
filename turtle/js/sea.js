// The sea and the pools, drawn with the same waves the server moves turtles with (shared/beach.js: change both).
import * as THREE from 'base/vendor/three.module.min.js';
import { COMMON, FRAG, sandF } from 'base/glsl.js';
import { beat, POOLS, PERIOD, LONG } from './shared/beach.js';

const WAVES = /* glsl */ `
uniform float uBeat;
float size1(float n){return .75+.30*sin(n*2.1)+.15*sin(n*.9+1.);}
float skew(float z){return .10*sin(z*.021)+.05*sin(z*.052+1.);}
float swash(float z){float f=uBeat+skew(z),n=floor(f),g=f-n;return .04+1.05*size1(mod(n,64.))*smoothstep(0.,.26,g)*(1.-smoothstep(.32,.96,g));}
vec2 crest(vec2 w){float f=uBeat+skew(w.y)+w.x/${LONG}.,n=floor(f+.5),c=f-n,p=.5+.5*cos(6.2831853*c),E=1.9*smoothstep(-3.,26.,w.x)*(1.-.62*smoothstep(60.,150.,w.x));float k=size1(mod(n,64.))*p*p*p*p;return vec2(E*k,c);}
float seaAt(vec2 w){return swash(w.y)*(1.-smoothstep(0.,40.,w.x))+crest(w).x;}`;
const V = /* glsl */ `
${COMMON}${WAVES}
varying vec3 vP;varying vec3 vK;
void main(){
  vec3 q=(modelMatrix*vec4(position,1.)).xyz;vec2 w=q.xz+uCam.xz;float d=length(q.xz);vK=vec3(0.);
  #ifndef POOL
  float a=1.-smoothstep(300.,900.,d);q.y=seaAt(w)*a-uCam.y;vec2 c=crest(w);float br=smoothstep(12.,34.,w.x)*(1.-smoothstep(58.,84.,w.x));
  q.x-=br*c.x*.9*a;vK=vec3(c.x*a,c.y,br);                                       // the top leans over as it breaks
  #endif
  vP=q;gl_Position=projectionMatrix*viewMatrix*vec4(q,1.);
}`;
const F = /* glsl */ `
${FRAG}${WAVES}
varying vec3 vP;varying vec3 vK;
void main(){
  float d=length(vP);vec3 V=-vP/d;vec2 rel=vP.xz,w=uCamMod+rel,W=uCam.xz+rel;float y=vP.y+uCam.y;
  float dep=y-groundAt(rel,int(lodAt(rel)));if(dep<-.25)discard;
  vec4 A=texture2D(tN,w/8.+uTime*vec2(-.055,.016)),B=texture2D(tN,w/4.+uTime*vec2(.035,-.07)),C=texture2D(tN,w/32.+uTime*vec2(-.02,.006)),D=texture2D(tN,w/128.+uTime*vec2(-.004,.002));
  float near=1.-smoothstep(8.,60.,d),mid=1.-smoothstep(60.,420.,d),shal=smoothstep(0.,1.2,dep);vec2 bp=((A.zw-.5)*near*.55+(B.zw-.5)*near*.4+(C.zw-.5)*mid*.62+(D.zw-.5)*.42)*mix(.35,1.,shal);
  vec3 g=vec3(0.,1.,0.);
  #ifndef POOL
  {float e=.8;g=normalize(vec3(-(seaAt(W+vec2(e,0.))-seaAt(W-vec2(e,0.)))/(2.*e),1.,-(seaAt(W+vec2(0.,e))-seaAt(W-vec2(0.,e)))/(2.*e)));g=normalize(mix(vec3(0.,1.,0.),g,mid));}
  #endif
  vec3 n=normalize(g+vec3(bp.x,0.,bp.y));float nv=max(dot(n,V),.03),fr=.022+.978*pow(1.-nv,5.);vec3 r=reflect(-V,n);r.y=abs(r.y)+.01;
  if(uUnder.x>0.){ // from below: a round window of sky, wobbling, and past its edge the water sees itself
    vec3 v=-V,m=-normalize(g*vec3(1.6,1.,1.6)+vec3(bp.x,0.,bp.y)*1.25);if(dot(m,v)>-.02)m=normalize(m-v*(dot(m,v)+.02));vec3 t=refract(v,m,1.333),b=reflect(v,m);b.y=-abs(b.y);
    float k=dot(t,t)>.5?1.-(.03+.97*pow(1.-sat(dot(t,-m)),4.)):0.;vec3 c=waterCol(normalize(b*vec3(1.,.35,1.)))*1.15;
    if(k>0.){t=normalize(vec3(t.x,abs(t.y)+.02,t.z));c=mix(c,skyAt(t)*vec3(.62,.95,.98)+uLightCol*(pow(sat(dot(t,uLight)),420.)*7.+pow(sat(dot(t,uLight)),24.)*.10),k);}
    #ifndef POOL
    float q=texture2D(tN,w/16.+bp*.06).x,fz=vK.z*smoothstep(-.12,-.02,vK.y)*(1.-smoothstep(.05,.3,vK.y))*smoothstep(.2,.9,vK.x);c=mix(c,uAmbUp*.8+uLightCol*.10,fz*smoothstep(.35,.7,q)*.8);
    #endif
    gl_FragColor=vec4(film(air(c,vP)),1.);return;
  }
  float s=softSand(rel,y);if(s>0.)s*=builtShadow(vP,g);
  // the bed under it, bright with sun, going green then blue as it deepens
  float thick=max(dep,0.)/max(nv,.3);vec3 tr=exp(-thick*vec3(.42,.10,.085));vec2 bw=w+V.xz/max(V.y,.2)*min(dep,4.)*.5;vec4 bn=texture2D(tN,bw/8.);
  float ca=pow(sat(1.-abs(texture2D(tN,bw/8.+uTime*.045).x+texture2D(tN,bw/4.-uTime*.05+.3).y-1.)*3.),3.)*near*smoothstep(.1,.7,dep);
  vec3 bed=vec3(.52,.42,.29)*(.55+.35*bn.x)*(uAmbUp*.42+uLightCol*s*(.19+.42*ca)*max(uLight.y,.14));
  vec3 deep=vec3(.012,.115,.135)*(uAmbUp*.9+uAmbSide*.3+uLightCol*s*.16*(max(uLight.y,.12)+.5*pow(sat(dot(-V,uLight)),3.)));
  float lip=vK.x*smoothstep(-.02,.16,vK.y+.06);vec3 c=mix(deep,bed,tr);
  c+=vec3(.05,.34,.30)*uLightCol*s*.10*sat(vK.x*.55)*pow(sat(dot(-V,normalize(uLight+vec3(0.,.15,0.)))*.5+.5),2.);          // light through the thin top of a wave
  c=mix(c,skyAt(normalize(r)),fr*mix(.55,1.,shal));c+=uLightCol*s*pow(sat(dot(r,uLight)),mix(260.,900.,near))*2.6*mix(1.4,1.,near);
  // foam: along the edge of the run-up, in lace behind it, and tumbling down the front of a breaker
  vec4 l1=texture2D(tN,w/16.+bp*.06+vec2(uTime*.012,0.)),l2=texture2D(tN,w/4.+bp*.1+.3);float lace=sat(1.-abs(l1.x-.5)*3.4)*.5+sat(1.-abs(l2.y-.5)*3.)*.32+l2.x*.18,fo=smoothstep(.16,.02,dep)*1.0;
  #ifndef POOL
  float g1=fract(uBeat+skew(W.y)),fresh=smoothstep(.0,.12,g1)*(1.-smoothstep(.45,.95,g1));fo=max(fo*.9,fresh*.62*(1.-smoothstep(2.,24.,W.x)));
  float face=smoothstep(-.15,-.05,vK.y)*(1.-smoothstep(.0,.035,vK.y)),tail=smoothstep(-.02,.05,vK.y)*(1.-smoothstep(.08,.42,vK.y));fo=max(fo,vK.z*(face*1.05*smoothstep(.35,1.1,vK.x)+tail*.55));
  fo=max(fo,.17*smoothstep(70.,20.,W.x)*smoothstep(-6.,8.,W.x));
  #endif
  float f=smoothstep(1.-fo*.80,1.18-fo*.62,lace+.18*fo);
  c=mix(c,vec3(.86,.89,.90)*(uAmbUp*.50+uAmbSide*.14+uLightCol*s*(.10+.26*sat(dot(normalize(g+vec3(0.,.5,0.)),uLight)))),f*.94);
  gl_FragColor=vec4(film(air(c,vP)),max(smoothstep(-.03,.10,dep),f*.8*step(.0,dep)));
}`;

export class Sea {
  constructor(stage) {
    this.stage = stage;
    this.beat = { value: 0 };
    const U = { uBeat: this.beat },
      o = { transparent: true, depthWrite: true, side: THREE.DoubleSide };
    // close rows near the shore and near the eye, wider ones out to the horizon
    const X = [],
      Z = [];
    for (let x = -48; x < 110; x += 1.25) X.push(x);
    for (let x = 110, d = 2; x < 24000; x += d, d *= 1.16) X.push(x);
    for (let z = 0, d = 2.2; z < 24000; z += d, d *= 1.105) {
      Z.push(z);
      if (z) Z.unshift(-z);
    }
    const P = [],
      I = [],
      n = X.length;
    for (const z of Z) for (const x of X) P.push(x, 0, z);
    for (let j = 0; j < Z.length - 1; j++)
      for (let i = 0; i < n - 1; i++) {
        const a = j * n + i;
        I.push(a, a + n, a + 1, a + 1, a + n, a + n + 1);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3));
    g.setIndex(I);
    this.mesh = new THREE.Mesh(g, stage.mat(V, F, U, o));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
    this.at = { x: 0, y: 0, z: 0 };
    stage.put(this.mesh, this.at, false);
    const pool = stage.mat(V, F, U, { ...o, defines: { POOL: 1 } });
    for (const p of POOLS) {
      const m = new THREE.Mesh(new THREE.CircleGeometry(p.r * 1.25, 28).rotateX(-Math.PI / 2), pool);
      m.renderOrder = 6;
      stage.put(m, p, false);
    }
  }
  update(now) {
    this.beat.value = beat(now);
    this.at.z = Math.round(this.stage.eye.z / 4) * 4;
  }
}

// The base's sand, paler, and dark and shining where the sea has been. swap() makes sure the base still has the words it looks for.
const swap = (s, a, b) => {
  if (!s.includes(a)) throw Error(`base sand has changed: ${a}`);
  return s.replace(a, () => b);
};
export function beachF() {
  let s = sandF;
  s = swap(s, 'varying vec3 vP;', 'varying vec3 vP;uniform float uBeat;');
  s = swap(
    s,
    'vec3 sand=mix(vec3(.565,.335,.170),vec3(.61,.41,.245),smoothstep(.45,.05,hue));',
    'float gy=vP.y+uCam.y,wx=uCam.x+rel.x,wet=(1.-uUnder.x)*smoothstep(-54.,-40.,wx)*(1.-smoothstep(.95,1.5,gy+(n2.x-.5)*.35+(n1.x-.5)*.5));vec3 sand=mix(vec3(.50,.36,.215),vec3(.62,.485,.325),smoothstep(.0,.12,hue+.06*n1.y));',
  );
  s = swap(s, '*calm+rd*cos(sk2)', '*calm*(1.-max(wet,uUnder.x))*.8+rd*(1.-.8*uUnder.x)*cos(sk2)');
  s = swap(s, 'vec3 alb=sand;', 'sand*=mix(vec3(1.),vec3(.50,.46,.44),wet);bump*=1.-.72*wet;vec3 alb=sand;');
  s = swap(s, 'float cover=smoothstep(', 'float cover=(1.-0.*wet)*smoothstep(');
  s = swap(s, 'vec3(.25,.165,.115),vec3(.56,.40,.28)', 'vec3(.13,.115,.105),vec3(.40,.355,.31)');
  // a film of water left by the last wave mirrors the sky
  return swap(
    s,
    '// grains that catch the light',
    'if(wet>0.){float g1=fract(uBeat+.10*sin((uCam.z+rel.y)*.021)+.05*sin((uCam.z+rel.y)*.052+1.)),film1=wet*(.35+.65*smoothstep(.25,.4,g1)*(1.-smoothstep(.75,1.,g1)))*(1.-cover);vec3 rr=reflect(-V,normalize(mix(n,vec3(0.,1.,0.),.8)));rr.y=abs(rr.y)+.01;c=mix(c,skyAt(normalize(rr)),film1*(.03+.80*pow(1.-nv,4.)));c+=uLightCol*sh*film1*pow(sat(dot(rr,L)),180.)*1.2;}\n  // grains that catch the light',
  );
}
