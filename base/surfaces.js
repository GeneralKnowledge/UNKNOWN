// Close-up surfaces, painted once by the graphics card when a game starts, so
// nothing has to be downloaded. Each layer holds height, stain, and slope.
import * as THREE from 'base/vendor/three.module.min.js';

export const SAND = 0,
  DRESSED = 1,
  CLIFF = 2,
  GRAVEL = 3;
const F = /* glsl */ `
precision highp float;uniform int uL;uniform float uN;varying vec2 vU;
float h2(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float vn(vec2 u,vec2 per,float s){vec2 p=u*per,i=floor(p),f=p-i;f=f*f*(3.-2.*f);
  #define H(o) h2(mod(i+o,per)+s*17.3)
  return mix(mix(H(vec2(0,0)),H(vec2(1,0)),f.x),mix(H(vec2(0,1)),H(vec2(1,1)),f.x),f.y);}
float fb(vec2 u,vec2 per,float s){float a=0.,w=.5;for(int i=0;i<6;i++){a+=vn(u,per,s+float(i))*w;per*=2.;w*=.5;}return a;}
// nearest and second nearest of a scatter of points, and which one
vec3 cells(vec2 u,float n,float s){vec2 p=u*n,i=floor(p),f=p-i;float a=9.,b=9.,id=0.;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 o=vec2(x,y),c=mod(i+o,n)+s*31.7;vec2 q=o+vec2(h2(c),h2(c+7.7))*.86+.07-f;float d=dot(q,q);if(d<a){b=a;a=d;id=h2(c+3.1);}else if(d<b)b=d;}
  return vec3(sqrt(a),sqrt(b),id);}
float dome(vec3 c,float r){return sqrt(max(0.,1.-c.x*c.x/(r*r)))*r;}
vec2 surf(vec2 u){
  if(uL==0){ // sand from above: grains, small hummocks, a few pebbles
    vec3 g=cells(u,128.,1.),p=cells(u,17.,2.);float h=fb(u,vec2(6.),1.)*.55+(1.-g.x)*.16+vn(u,vec2(300.),3.)*.10;
    float peb=p.z>.92?dome(p,.10+.16*fract(p.z*37.)):0.;return vec2(h+peb*1.7,.42+.34*fb(u,vec2(10.),7.)+.26*g.z*g.z-(p.z>.92&&peb>0.?.32:0.));}
  if(uL==1){ // cut stone, long weathered
    vec2 w=u+(vec2(fb(u,vec2(5.),3.),fb(u,vec2(5.),4.))-.5)*.05;
    float bed=fb(w,vec2(3.,34.),5.),h=fb(u,vec2(4.),6.)*.75+bed*.34;
    vec3 a=cells(w,15.,1.),b=cells(w,46.,2.);
    float pit=(a.z>.62?smoothstep(.42,.08,a.x)*(.3+.7*fract(a.z*19.)):0.)+.45*(b.z>.5?smoothstep(.4,.1,b.x):0.);
    float k=abs(fb(w,vec2(5.),9.)-.5),crack=smoothstep(.018,.0,k)*smoothstep(.45,.62,vn(u,vec2(6.),11.));
    float tool=(sin((u.x*61.+u.y*37.)*6.2831853+vn(u,vec2(12.),12.)*7.)*.5+.5)*smoothstep(.5,.75,vn(u,vec2(4.),13.));
    h+=-pit*.36-crack*.42+tool*.055+vn(u,vec2(180.),14.)*.07;return vec2(h,.62+.42*(bed-.5)*1.6-.34*pit-.45*crack+.22*(fb(u,vec2(7.),15.)-.5));}
  if(uL==2){ // living rock: beds, ledges, upright breaks
    float y=u.y+(fb(u,vec2(3.),1.)-.5)*.13;float q=y*11.,s=floor(q),f=q-s;float r=h2(vec2(mod(s,11.),5.));
    float led=smoothstep(0.,.14+.3*r,f)*(1.-smoothstep(.86,1.,f))*(.45+.55*r);
    vec3 c=cells(u*vec2(1.,1.)+vec2(0.,.03*r),9.,3.);float br=smoothstep(.0,.16,c.y-c.x);
    float n=fb(u,vec2(8.),6.);return vec2(led*.62+n*.62+br*.26+vn(u,vec2(9.,140.),8.)*.10,.36+.5*r*led+.3*n-.25*(1.-br));}
  // stones lying close on swept ground
  vec3 a=cells(u,15.,1.),b=cells(u,38.,2.),c=cells(u,90.,3.);float n=fb(u,vec2(5.),4.);
  float A=a.z>.45?dome(a,.22+.24*fract(a.z*23.)):0.,B=b.z>.3?dome(b,.30+.16*fract(b.z*29.))*.42:0.,C=dome(c,.42)*.16;float h=max(max(A,B),C)+n*.12;
  float id=A>=B&&A>=C?a.z:B>=C?b.z:c.z;return vec2(h*1.35,(.24+.55*fract(id*51.))*step(.03,max(A,max(B,C)))+.62*(1.-step(.03,max(A,max(B,C)))));
}
void main(){float e=1.4/uN;vec2 s=surf(vU);float x=surf(vU+vec2(e,0.)).x-surf(vU-vec2(e,0.)).x,y=surf(vU+vec2(0.,e)).x-surf(vU-vec2(0.,e)).x;
  gl_FragColor=vec4(clamp(s.x,0.,1.),clamp(s.y,0.,1.),clamp(.5-vec2(x,y)/(4.*e)*.045,0.,1.));}`;

export function paintSurfaces(renderer, n) {
  const rt = new THREE.WebGLArrayRenderTarget(n, n, 4, {
    depthBuffer: false,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
    magFilter: THREE.LinearFilter,
    anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()),
  });
  rt.texture.wrapS = rt.texture.wrapT = THREE.RepeatWrapping;
  const m = new THREE.ShaderMaterial({
    vertexShader: 'varying vec2 vU;void main(){vU=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: F,
    uniforms: { uL: { value: 0 }, uN: { value: n } },
    depthTest: false,
  });
  const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m),
    c = new THREE.Camera();
  q.frustumCulled = false;
  for (let l = 0; l < 4; l++) {
    m.uniforms.uL.value = l;
    m.uniformsNeedUpdate = true;
    renderer.setRenderTarget(rt, l);
    renderer.render(q, c);
  }
  renderer.setRenderTarget(null);
  m.dispose();
  q.geometry.dispose();
  return rt.texture;
}
