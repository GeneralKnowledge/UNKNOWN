// What feet, hooves and wheels do to open sand: packed ground, two ruts where every cart has gone, and older ruts beside them.
// Give Stage `land: trodden()`, and call update() each frame with the pieces of road near by.
import * as THREE from 'base/vendor/three.module.min.js';
import { sandV, sandF } from './glsl.js';
const MOST = 22,
  FAR = 90;
export const trodden = () => ({
  v: sandV,
  f: sandF
    .replace(
      'varying vec3 vP;\nvoid main(){',
      `varying vec3 vP;
uniform vec4 uFire; // firelight on the ground, where the towns have one (homes.js)
uniform vec4 uWay[${MOST}],uWayHow[${MOST}]; // from, along | how wide, how worn, how far along the road it starts
void main(){`,
    )
    .replace(
      '  // swept ground, paved with stones',
      `
  float trod=0.,rut=0.;
  if(d<${FAR}.){float wd=99.,ws=0.,wu=0.;vec2 wv=vec2(1.,0.);vec4 H=vec4(0.);for(int i=0;i<${MOST};i++){vec4 W=uWay[i];float vv=dot(W.zw,W.zw);if(vv<=0.)break;vec2 p=rel-W.xy;float t=sat(dot(p,W.zw)/vv);vec2 q=p-W.zw*t;float e=length(q);vec4 K=uWayHow[i];trod=max(trod,(1.-smoothstep(K.x*.75,K.x*1.35,e+((n2.x-.5)*1.1+(n1.y-.5)*.8)*min(1.,K.x*.6)))*K.y);if(e<wd){wd=e;ws=W.z*q.y-W.w*q.x>0.?e:-e;wv=W.zw/sqrt(vv);wu=t*sqrt(vv);H=uWayHow[i];}}
    if(trod>0.||wd<H.x*3.+2.){float far1=1.-smoothstep(${FAR}.*.55,${FAR}.,d),u=wu+H.z,wander=.22*sin(u*.21)+.13*sin(u*.57+2.);trod*=far1;
      float a=ws+wander,b=ws-wander*2.1+.42,m=smoothstep(.15,.45,n2.y+.18),s1=(abs(a)-.70)/.12,s2=(abs(b)-.70)/.11,s0=a/.34;if(H.w>.5)m=0.;float r1=exp(-s1*s1),r2=exp(-s2*s2)*smoothstep(.45,.6,n1.w)*.7*step(H.w,.5);rut=max(r1*m,r2)*trod;
      float lip=(-2.*s1*r1/.12*sign(a)*m-2.*s2*r2/.11*sign(b))*.045*trod*(1.-smoothstep(12.,45.,d));vec2 side=vec2(-wv.y,wv.x);bump=bump*(1.-.92*trod)+side*lip;bump+=(g3.zw-.5)*.8*trod*exp(-s0*s0)*far1;
      sand=mix(sand,sand*vec3(.60,.545,.50)*(.76+.40*n3.x)*(.88+.30*g3.x)*(.85+.3*n1.x),trod*.92);sand*=1.-.40*rut;}}
  rock=max(rock-.2*trod,0.);
  // swept ground, paved with stones`,
    )
    .replace(
      '  gl_FragColor=vec4(film(air(c,vP)),1.);\n}',
      `  if(uFire.w>0.){vec3 q=uFire.xyz-vP;float r2=dot(q,q);vec3 g=alb*vec3(1.,.42,.12)*uFire.w*(.25+.75*sat(dot(n,q/sqrt(r2+.01))))/(1.+r2*.16)*exp(-r2*.004);float a=dot(g,vec3(1.));gBlue*=1.-a/(a+dot(c,vec3(1.))+1e-6);c+=g;}
  gl_FragColor=vec4(film(air(c,vP)),1.);
}`,
    ),
});
export class Ways {
  // find(x, z, r): pieces of road near there, as [x0, z0, x1, z1, half width, worn 0..1, how far along, 1 if only feet go there].
  // A place where people stand about is a road of no length.
  constructor(stage, find) {
    this.stage = stage;
    this.find = find;
    this.near = [];
    this.t = 0;
    const v = () => Array.from({ length: MOST }, () => new THREE.Vector4());
    stage.U.uWay.value = v();
    stage.U.uWayHow.value = v();
  }
  static uniforms() {
    return {
      uFire: { value: new THREE.Vector4() },
      uWay: { value: Array.from({ length: MOST }, () => new THREE.Vector4()) },
      uWayHow: { value: Array.from({ length: MOST }, () => new THREE.Vector4()) },
    };
  }
  update(dt, force) {
    const { eye, U } = this.stage;
    if ((this.t -= dt) < 0 || force) {
      this.t = 0.4;
      const d = s => {
        const vx = s[2] - s[0],
          vz = s[3] - s[1],
          t = Math.max(
            0,
            Math.min(1, ((eye.x - s[0]) * vx + (eye.z - s[1]) * vz) / (vx * vx + vz * vz || 1)),
          );
        return Math.hypot(eye.x - s[0] - vx * t, eye.z - s[1] - vz * t);
      };
      this.near = this.find(eye.x, eye.z, FAR + 10)
        .map(s => [d(s), s])
        .filter(s => s[0] < FAR + 10)
        .sort((a, b) => a[0] - b[0])
        .slice(0, MOST)
        .map(s => s[1]);
    }
    for (let i = 0; i < MOST; i++) {
      const s = this.near[i],
        A = U.uWay.value[i],
        B = U.uWayHow.value[i];
      if (!s) {
        A.set(0, 0, 0, 0);
        continue;
      }
      A.set(s[0] - eye.x, s[1] - eye.z, s[2] - s[0], s[3] - s[1]);
      B.set(s[4], s[5], s[6] % 1000, s[7] ?? 0);
    }
  }
}
