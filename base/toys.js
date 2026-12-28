// Plain painted things for a Stage: simple shapes put together, each with its own colour, that take the same sun, shadow and
// haze as everything else and can glow. const thing = new Toy().ball(...).box(...); stage.put(toyMesh(stage, thing), at).
import * as THREE from 'base/vendor/three.module.min.js';
import { FRAG, builtV } from './glsl.js';

const toyV = builtV
  .replace('attribute vec4 aFace,aMat;', 'attribute vec4 aPaint;varying vec4 vC;')
  .replace('varying vec4 vF;flat varying vec4 vM;', '')
  .replace('vF=aFace;vM=aMat;', 'vC=aPaint;');
const toyF = /* glsl */ `
${FRAG}
varying vec3 vP,vN,vL;varying vec4 vC;uniform vec4 uTint;uniform float uGlow;
void main(){
  float d=length(vP);vec3 V=-vP/d,n=normalize(vN);if(dot(n,V)<0.)n=-n;
  vec3 alb=mix(vC.rgb,uTint.rgb,uTint.a),L=uLight;float nl=dot(n,L),sh=0.;if(nl>-.2){sh=softSand(vP.xz,vP.y+uCam.y);if(sh>0.)sh*=builtShadow(vP,n);}
  vec3 c=alb*uLightCol*sh*sat(nl*.85+.15)*.36;
  c+=alb*mix(uAmbSide,uAmbUp,sat(n.y*.5+.5))*.42*(.75+.25*n.y);c+=alb*uLightCol*max(L.y,0.)*.045*sat(.7-.5*n.y);c+=alb*flash(n);
  c+=uLightCol*sh*pow(sat(dot(n,normalize(L+V))),40.)*.05;
  c=air(c,vP);
  c=film(c);gl_FragColor=vec4(mix(c,min(vec3(1.),vC.rgb*(.85+.25*sat(dot(n,V)))),vC.a*uGlow),1.); // what glows keeps its own colour by day and by night
}`;
const m4 = new THREE.Matrix4(),
  q4 = new THREE.Quaternion(),
  e4 = new THREE.Euler(),
  a3 = new THREE.Vector3(),
  b3 = new THREE.Vector3(),
  c3 = new THREE.Color();

export class Toy {
  P = [];
  N = [];
  C = [];
  // Any three.js shape. at: [x, y, z]; size: a number or three; turn: [x, y, z] in radians; colour as in CSS; glow 0..1.
  add(shape, at, size, colour, { turn = [0, 0, 0], glow = 0, flat = false } = {}) {
    const g = shape.index ? shape.toNonIndexed() : shape;
    if (flat) g.computeVertexNormals();
    m4.compose(
      a3.fromArray(at),
      q4.setFromEuler(e4.set(...turn, 'YXZ')),
      Array.isArray(size) ? b3.fromArray(size) : b3.setScalar(size),
    );
    const nm = new THREE.Matrix3().getNormalMatrix(m4),
      p = g.attributes.position,
      n = g.attributes.normal,
      v = new THREE.Vector3();
    c3.set(colour);
    const col = glow ? c3.clone().convertLinearToSRGB() : c3;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m4);
      this.P.push(v.x, v.y, v.z);
      v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize();
      this.N.push(v.x, v.y, v.z);
      this.C.push(col.r, col.g, col.b, glow);
    }
    return this;
  }
  ball(at, size, colour, o) {
    return this.add(new THREE.SphereGeometry(1, 16, 12), at, size, colour, o);
  }
  box(at, size, colour, o) {
    return this.add(new THREE.BoxGeometry(1, 1, 1), at, size, colour, o);
  }
  tube(at, r0, r1, h, colour, o) {
    return this.add(new THREE.CylinderGeometry(r1, r0, h, 14), at, 1, colour, o);
  } // r0 below, r1 above
  ring(at, R, r, colour, o) {
    return this.add(new THREE.TorusGeometry(R, r, 8, 36, o?.arc ?? 6.2832), at, 1, colour, o);
  }
  gem(at, size, colour, o) {
    return this.add(new THREE.OctahedronGeometry(1), at, size, colour, { flat: true, ...o });
  }
  lump(at, size, colour, o) {
    return this.add(new THREE.IcosahedronGeometry(1, 1), at, size, colour, { flat: true, ...o });
  }
  geometry() {
    const g = new THREE.BufferGeometry(),
      f = (d, k) => new THREE.BufferAttribute(new Float32Array(d), k);
    g.setAttribute('position', f(this.P, 3));
    g.setAttribute('normal', f(this.N, 3));
    g.setAttribute('aPaint', f(this.C, 4));
    g.computeBoundingSphere();
    return g;
  }
}
// tint: [r, g, b, how much], to colour the same thing differently. Things without one share a material.
export function toyMat(stage, tint) {
  const make = t =>
    stage.mat(
      toyV,
      toyF,
      { uTint: { value: new THREE.Vector4(...t) }, uGlow: { value: 1 } },
      { side: THREE.DoubleSide },
    );
  return tint ? make(tint) : (stage.toyMat ??= make([0, 0, 0, 0]));
}
export function toyMesh(stage, toy, tint) {
  const m = new THREE.Mesh(toy instanceof Toy ? toy.geometry() : toy, toyMat(stage, tint));
  m.renderOrder = 1;
  return m;
}
// Many of one thing. list: [{ x, y, z, size, a }], a being which way it is turned.
export function toyCrowd(stage, toy, list) {
  const m = new THREE.InstancedMesh(toy.geometry(), toyMat(stage), list.length);
  m.frustumCulled = false;
  m.renderOrder = 1;
  list.forEach((o, i) =>
    m.setMatrixAt(
      i,
      m4.compose(a3.set(o.x, o.y, o.z), q4.setFromEuler(e4.set(0, o.a ?? 0, 0)), b3.setScalar(o.size ?? 1)),
    ),
  );
  return m;
}
