// The planet cut open. Three quarters of a ball, with its layers painted on the two cut faces.
import * as THREE from './vendor/three.module.min.js';

const NOISE = `
float hash(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float noise(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
 return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
 mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*noise(p);p=p*2.03+7.;a*=.5;}return s;}`;

export function createGlobe(box) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  box.append(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 50);
  const planet = new THREE.Group();
  scene.add(planet);

  const shared = {
    core: { value: 0.55 }, rock: { value: 0.9 }, bed: { value: 0.92 }, sea: { value: 0.95 },
    lid: { value: 0.03 }, heat: { value: 1 }, melt: { value: 0 }, frost: { value: 1 }, time: { value: 0 }, cover: { value: 1 }, land: { value: 0 }, steam: { value: 0 }, holes: { value: 0 },
    // For a planet with one face to its star: 1, and the way to the star as the planet sees it.
    oneFace: { value: 0 }, sunward: { value: new THREE.Vector3(0, 0, 1) },
  };
  const names = 'uniform float core,rock,bed,sea,lid,heat,melt,frost,time,cover,land,steam,holes,oneFace;uniform vec3 sunward;varying vec3 at;varying vec3 facing;';
  const vertexShader = `varying vec3 at;varying vec3 facing;void main(){at=position;facing=normalize(mat3(modelMatrix)*normal);
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;

  const shell = new THREE.ShaderMaterial({
    uniforms: shared, vertexShader,
    fragmentShader: names + NOISE + `void main(){
      vec3 p=normalize(at)+vec3(11.3,5.1,23.7);
      float big=fbm(p*2.2+3.),fine=fbm(p*9.);
      float crack=abs(fbm(p*3.1+fine*.35)-.47);
      float line=1.-smoothstep(.0,.018,crack);
      vec3 ice=mix(vec3(.53,.62,.70),vec3(.86,.91,.92),smoothstep(.3,.65,big+.25*fine));
      ice=mix(ice,vec3(.93,.88,.86),frost*.4*smoothstep(.45,.6,fine));
      ice=mix(ice,vec3(.36,.30,.42),line*.55);
      float melt_at=noise(p*6.5)+.12*(fine-.5),rim=.93-.13*holes;
      ice=mix(ice,vec3(.62,.80,.86),smoothstep(rim-.05,rim,melt_at)*step(.001,holes));
      ice=mix(ice,vec3(.05,.24,.36),smoothstep(rim,rim+.012,melt_at)*step(.001,holes));
      vec3 water=vec3(.07,.24,.40)+.06*fine;
      // Land where the noise is high; ice from the poles down to the latitude that gives the right share.
      float shore=smoothstep(-.012,.012,big-mix(.80,.34,land))*step(.001,land);
      vec3 ground=mix(vec3(.36,.30,.24),vec3(.50,.41,.31),smoothstep(.35,.65,fine));
      vec3 col=mix(water,ground,shore);
      float edge=1.-cover+.10*(fine-.47);
      col=mix(col,ice,max(step(.999,cover),smoothstep(edge-.02,edge+.02,mix(abs(normalize(at).y),.5-.5*dot(normalize(at),sunward),oneFace))*step(.001,cover)));
      float cloud=smoothstep(.50,.72,fbm(vec3(p.x*2.6,p.y*6.,p.z*2.6)+fine*.8+time*.004));
      col=mix(col,vec3(.93,.94,.95),cloud*.75*(1.-frost));
      col=mix(col,mix(vec3(.80,.72,.60),vec3(.96,.92,.84),fbm(vec3(p.x*1.6,p.y*7.,p.z*1.6)+fine*.4)),steam);
      float light=max(0.,mix(dot(facing,normalize(vec3(-.55,.6,.65))),dot(normalize(at),sunward),oneFace));
      col*=mix(.10,.20,oneFace)+1.0*pow(light,.85);
      gl_FragColor=vec4(pow(col,vec3(.95)),1.);}`,
  });
  const cut = new THREE.ShaderMaterial({
    uniforms: shared, vertexShader, side: THREE.DoubleSide,
    fragmentShader: names + NOISE + `void main(){
      float r=length(at),e=fwidth(r);
      vec3 way=normalize(at+1e-5)+vec3(11.3,5.1,23.7);
      float n=fbm(at*5.+vec3(7.1,3.3,9.7+time*.05)),plume=fbm(way*6.+vec3(0.,0.,r*1.5-time*.04));
      vec3 inner=mix(vec3(.80,.42,.28),vec3(1.,.80,.55),1.-r/core)*(.55+.45*heat);
      float depth=(rock-r)/(rock-core);
      vec3 warm=mix(vec3(.36,.15,.14),vec3(.86,.38,.24),clamp(heat*(.45+.75*plume),0.,1.));
      vec3 mantle=warm*(.80+.3*n);
      vec3 stiff=vec3(.30,.21,.20)*(.8+.5*n);
      stiff+=vec3(.95,.4,.15)*melt*smoothstep(.62,.74,fbm(way*22.))*.9;
      mantle=mix(stiff,mantle,smoothstep(lid*.8,lid*1.2+.004,rock-r));
      vec3 dense=vec3(.616,.525,.847)*(.85+.2*n),ocean=vec3(.31,.62,.82)*(.72+.2*n),ice=vec3(.86,.915,.935);
      vec3 col=mix(inner,mantle,smoothstep(core-e,core+e,r));
      col=mix(col,dense,smoothstep(rock-e,rock+e,r));
      col=mix(col,ocean,smoothstep(bed-e,bed+e,r));
      col=mix(col,ice,smoothstep(sea-e,sea+e,r));
      gl_FragColor=vec4(col,1.);}`,
  });
  shared.sunward.value.set(-0.9, 0.35, 0.25).normalize().applyQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(0.32, Math.PI * 0.25, 0)).invert());
  const gap = Math.PI / 2;
  const segments = 96;
  planet.add(new THREE.Mesh(new THREE.SphereGeometry(1, segments, segments, gap, 2 * Math.PI - gap), shell));
  for (const side of [0, 1]) {
    const face = new THREE.Mesh(new THREE.CircleGeometry(1, segments, -Math.PI / 2, Math.PI), cut);
    face.rotation.y = side ? -Math.PI / 2 : Math.PI;
    planet.add(face);
  }
  // The giant that a moon circles, far behind it.
  const giant = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 48), new THREE.ShaderMaterial({ vertexShader, uniforms: shared,
    fragmentShader: names + NOISE + `void main(){
      vec3 p=normalize(at);float wave=fbm(vec3(p.x*2.,p.y*9.,p.z*2.)+time*.003);
      float band=.5+.5*sin(p.y*19.+wave*3.2);
      vec3 col=mix(vec3(.55,.33,.30),vec3(.87,.71,.58),band);col=mix(col,vec3(.93,.84,.76),smoothstep(.55,.75,wave)*.6);
      float light=max(0.,dot(facing,normalize(vec3(-.55,.6,.65))));
      gl_FragColor=vec4(col*(.03+.62*pow(light,.9)),1.);}` }));
  giant.scale.setScalar(1.15); giant.rotation.z = 0.2; giant.visible = false;
  scene.add(giant);
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let turn = 0, tilt = 0.32, size = 1, drag = null, dirty = true;

  box.addEventListener('pointerdown', (e) => { drag = [e.clientX, turn]; box.setPointerCapture(e.pointerId); });
  box.addEventListener('pointermove', (e) => { if (drag) { turn = drag[1] + (e.clientX - drag[0]) * 0.006; dirty = true; } });
  for (const kind of ['pointerup', 'pointercancel']) box.addEventListener(kind, () => { drag = null; });

  const sized = new ResizeObserver(() => {
    const { clientWidth: w, clientHeight: h } = box;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.position.set(0, 0, 4.9 / Math.min(1, camera.aspect));
    camera.updateProjectionMatrix();
    const beside = (camera.position.z + 4.2) * Math.tan(Math.PI * 14 / 180) * camera.aspect;
    giant.position.set(Math.min(1.7, beside - 1.25), 0.95, -4.2);
    dirty = true;
  });
  sized.observe(box);

  let visible = true;
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; }).observe(box);

  function draw(now) {
    if (!box.isConnected) { renderer.dispose(); renderer.forceContextLoss(); return; }
    if (visible && (dirty || !still)) {
      shared.time.value = still ? 0 : now / 1000;
      // The cut stays turned towards the viewer and sways a little.
      planet.rotation.set(tilt, Math.PI * 0.25 + turn + (still || drag ? 0 : Math.sin(now / 9000) * 0.12), 0);
      planet.scale.setScalar(size);
      renderer.render(scene, camera);
      dirty = false;
    }
    requestAnimationFrame(draw);
  }
  requestAnimationFrame(draw);

  return {
    // Layer boundaries as shares of the drawn radius, from the core outwards.
    set(v) { for (const key in v) { if (key === 'size') size = v.size; else if (key === 'giant') giant.visible = !!v.giant; else shared[key].value = v[key]; } dirty = true; },
  };
}
