// A flame on the end of something that is carried: a torch, an arrow, an axe. One small square that always faces the eye, with tongues,
// a glow round them and a few sparks. It throws light on everything about it in a game whose stage was made with torch: true.
import * as THREE from './vendor/three.module.min.js';
import { COMMON, FRAG } from './glsl.js';

const V = `${COMMON}
uniform vec3 uAt,uLean;uniform vec2 uSize;varying vec2 vQ;
void main(){vQ=position.xy;vec3 s=normalize(vec3(-uAt.z,0.,uAt.x)+vec3(1e-4,0.,0.));float h=max(position.y,0.);vec3 p=uAt+s*position.x*uSize.x+vec3(0.,position.y*uSize.y,0.)+uLean*h*h;p-=normalize(uAt)*.06;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`;
const F = `${FRAG}
uniform float uPower;varying vec2 vQ;
void main(){
  float y=vQ.y*1.25+.2,t=uTime;vec2 q=vec2(vQ.x*1.9,y);
  float n=texture2D(tN,vec2(q.x*.13,q.y*.16-t*.36)).x-.5,m=texture2D(tN,vec2(q.x*.3+.4,q.y*.34-t*.62)).y-.5;
  q.x+=(n*1.5+m*.8)*smoothstep(-.05,.9,y);
  float w=.44*pow(max(1.-y,0.),.75)*smoothstep(-.12,.16,y),d=abs(q.x)/max(w,.001),a=(1.-smoothstep(.45,1.1,d+max(0.,y-.45)*(1.2+3.*m)))*step(-.1,y)*step(y,1.);
  float core=a*(1.-smoothstep(.0,.75,d+y*.75));vec3 c=mix(vec3(.93,.27,.03),vec3(1.,.62,.13),smoothstep(.15,.7,a))*a;c=mix(c,vec3(1.,.93,.62),core);
  float glow=exp(-dot(vQ-vec2(0.,.1),vQ-vec2(0.,.1))*6.)*(1.-smoothstep(.7,1.,max(abs(vQ.x),abs(vQ.y))));
  for(int i=0;i<4;i++){float k=float(i),g=fract(t*(.55+.13*k)+k*.27);vec2 e=vec2(.42*g*sin(k*2.4+t*1.7+floor(t*(.55+.13*k)+k*.27)*1.9),-.1+g*1.02);c+=vec3(1.,.5,.12)*(1.-g)*smoothstep(.026,.008,length(vQ-e));}
  gl_FragColor=vec4(c+vec3(1.,.42,.1)*glow*mix(.10,.30,uNight),a*.85)*uPower;}`;
export class Flame {
  // size: how wide and how tall the whole square is, in metres.
  constructor(stage, size = [0.62, 0.62]) {
    this.stage = stage;
    this.at = { x: 0, y: 0, z: 0 };
    this.power = 0;
    this.was = null;
    this.u = {
      uAt: { value: new THREE.Vector3(0, 0, -1) },
      uLean: { value: new THREE.Vector3() },
      uSize: { value: new THREE.Vector2(...size) },
      uPower: { value: 1 },
    };
    const g = new THREE.PlaneGeometry(2, 2),
      m = (this.mesh = new THREE.Mesh(
        g,
        stage.mat(V, F, this.u, {
          transparent: true,
          depthWrite: false,
          premultipliedAlpha: true,
          side: THREE.DoubleSide,
        }),
      ));
    m.frustumCulled = false;
    m.renderOrder = 12;
    m.visible = false;
    stage.scene.add(m);
    stage.flames.push(this);
  }
  // Where it burns now, power 0..1 (0 is out), and light: how brightly it lights what is round it. It trails behind when it is moved.
  burn(x, y, z, dt, power = 1, light = 1) {
    const { at, was, u } = this,
      L = u.uLean.value;
    if (was && dt > 0) {
      const k = 1 - Math.exp(-dt * 9),
        p = v => Math.max(-0.55, Math.min(0.55, v * -0.11));
      L.x += (p((x - was.x) / dt) - L.x) * k;
      L.y += (Math.min(0, p((y - was.y) / dt)) - L.y) * k;
      L.z += (p((z - was.z) / dt) - L.z) * k;
    }
    this.was = { x, y, z };
    Object.assign(at, { x, y, z });
    this.power = power;
    this.light = light;
  }
  out() {
    this.power = 0;
    this.was = null;
  }
  // Called by the stage before each picture. Returns whether it is to be seen.
  place(eye) {
    const { u, at, mesh } = this;
    mesh.visible = this.power > 0.01 && !this.hidden;
    u.uAt.value.set(at.x - eye.x, at.y - eye.y, at.z - eye.z);
    u.uPower.value = this.power;
    return this.power > 0.01;
  }
}
