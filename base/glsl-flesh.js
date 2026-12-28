// Skin, and the arms, hands and heads that wear it. Lit out of doors by sun, sky and fire as people are, and with DEEP by the lamps of a room.
import { COMMON, FRAG } from './glsl.js';
import { HAND } from './glsl-folk.js';

const VARY = `varying vec3 vP,vN,vL;varying vec4 vS;`; // vL: where on the body; vS: seed, how open to the air, how far down it is, what it is
// GLOW: light that was worked out beforehand, for every point or for every copy: its colour, where most of it comes from, and how much of it does.
const LENT = /* glsl */ `
#ifdef GLOW
attribute vec3 aGlow;attribute vec4 aFrom;varying vec3 vG;varying vec4 vD;
#define LEND vG=aGlow;vD=vec4(mat3(modelMatrix)*aFrom.xyz,aFrom.w);
#else
#define LEND
#endif
`;
export const limbV = /* glsl */ `
${COMMON}
${LENT}
attribute vec4 aT,aN; // 0, along (0 shoulder, 1 elbow, 2 wrist), round, girth | 1 or 2, a place on a hand or a foot. aN: its normal, how open
attribute vec4 iA,iB,iC,iU,iF; // shoulder, size | elbow, side | wrist, seed | back of the hand, how much it stirs | fingers, curl
${VARY}
void main(){
  vec3 A=iA.xyz,B=iB.xyz,C=iC.xyz,p,n;float s=iA.w;vS=vec4(iC.w,1.,0.,0.);
  if(aT.x<.5){
    vec3 a=B-A,b=C-B,K=cross(a,b);if(dot(K,K)<1e-6*s*s)K=cross(C-A,iU.xyz);if(dot(K,K)<1e-9)K=cross(C-A,vec3(.31,.2,.9));K=normalize(K);
    float t=aT.y,j=.20;vec3 c,T;if(t<1.-j){c=A+a*t;T=a;}else if(t>1.+j){c=B+b*(t-1.);T=b;}else{float u=(t-1.+j)/(2.*j);vec3 p0=B-a*j,p2=B+b*j;c=mix(mix(p0,B,u),mix(B,p2,u),u);T=mix(normalize(a),normalize(b),u);}
    T=normalize(T);vec3 S=cross(T,K);n=K*cos(aT.z)+S*sin(aT.z);float r=aT.w*s;r*=1.+.10*sin(aT.z*2.+t*3.);p=c+n*r;vL=vec3(cos(aT.z)*aT.w,t*.29,sin(aT.z)*aT.w)+iC.w*3.;vS.y=.45+.55*smoothstep(0.,.22,t);
  }else{
    vec3 F=normalize(iF.xyz),U=normalize(iU.xyz-F*dot(iU.xyz,F)),X=cross(F,U)*iB.w,q=aT.yzw,m=aN.xyz;
    if(aT.x<1.5){float k=max(.01,(iF.w+iU.w*.35*sin(uTime*(iU.w>.5?21.:2.1)+q.x*70.+iC.w*50.))*15.),l=max(0.,q.y-.080),f=k*l;if(l>0.){float cs=cos(f),sn=sin(f);q=vec3(q.x,.080+sn/k-q.z*-sn,-(1.-cs)/k+q.z*cs);m=vec3(m.x,m.y*cs+m.z*sn,m.z*cs-m.y*sn);}}
    p=C+(X*q.x+F*q.y+U*q.z)*s;n=normalize(X*m.x+F*m.y+U*m.z);vL=aT.yzw+iC.w*3.;vS.y=aN.w;vS.w=1.;
  }
  vec4 w=modelMatrix*vec4(p,1.);vP=w.xyz;vN=mat3(modelMatrix)*n;LEND gl_Position=projectionMatrix*viewMatrix*w;
}`;
export const partV = /* glsl */ `
${COMMON}
${LENT}
attribute vec2 aLook;${VARY}
#ifdef BREATHE
uniform vec3 uBreath; // how far, how fast, where in it
#endif
void main(){
  vec3 p=position,n=normal;vL=p;vS=vec4(0.,aLook.x,0.,0.);
  #ifdef BREATHE
  p+=n*uBreath.x*(sin(uTime*uBreath.y-p.y*.35+uBreath.z)*.6+.4*sin(uTime*uBreath.y*.53+p.x*.4))*aLook.y;
  #endif
  #ifdef SWAY
  { float k=p.y*p.y*SWAY,t=uTime*.62+instanceMatrix[3].z*.35;p.x+=k*sin(t);p.z+=k*.6*sin(t*.5+1.); }
  #endif
  #ifdef USE_INSTANCING
  vS.x=fract(instanceMatrix[3].x*3.17+instanceMatrix[3].z*1.31);vL+=vS.x*3.;p=(instanceMatrix*vec4(p,1.)).xyz;n=normalize(mat3(instanceMatrix)*n);
  #endif
  vec4 w=modelMatrix*vec4(p,1.);vP=w.xyz;vN=mat3(modelMatrix)*n;LEND gl_Position=projectionMatrix*viewMatrix*w;
}`;
// The light of a room by its lamps, for anything soft. The third lamp may be what somebody carries.
export const DEEPLIT = /* glsl */ `
uniform vec3 uDeepAmb,uLampP[3];uniform vec4 uDeepFog,uLampC[3];
vec3 deepLit(vec3 alb,vec3 n,vec3 V,float open,float wrap,float wet,float from){
  vec3 c=alb*uDeepAmb*(.65+.35*n.y)*open;gBlue=0.;
  for(int i=0;i<3;i++){if(float(i)<from)continue;vec3 q=uLampP[i]-vP;float r2=dot(q,q),r=uLampC[i].w,f=1./(1.+r2/(r*r));vec3 l=q/sqrt(r2+1e-4);float k=dot(n,l);
    c+=alb*uLampC[i].rgb*f*(mix(sat(k),sat(k*(1.-wrap)+wrap),.8)*mix(open,1.,.35)+.05*open);
    c+=uLampC[i].rgb*vec3(.9,.95,1.)*pow(sat(dot(n,normalize(l+V))),28.)*wet*f*open*.30;}
  return c;}
vec3 deepAir(vec3 c){return mix(uDeepFog.rgb,c,exp(-length(vP)*uDeepFog.w));}`;
export const fleshF = /* glsl */ `
${FRAG}
#ifndef WET
#define WET 1.
#endif
#ifndef COLD
#define COLD vec3(.70,1.02,1.04) // what PALE turns it towards
#endif
#ifndef LAMPS
#define LAMPS 2. // which lamps count besides: from this one on
#endif
${VARY}
#ifdef GLOW
varying vec3 vG;varying vec4 vD;uniform float uKindle; // how high the candles burn
#endif
#ifdef EYE
uniform float uEye; // 0 shut, 1 open
#endif
#ifdef ROBE
${HAND}
#endif
uniform float uSkin; // 0 as it is out in the world, 1 gilded, as it is painted
#ifdef DEEP
${DEEPLIT}
#endif
void main(){
  float d=length(vP),near=1.-smoothstep(5.,26.,d),open=vS.y;vec3 V=-vP/d,g=normalize(vN),n=g;
  #ifdef GRAIN
  vec3 q=vL/GRAIN;if(abs(g.y)>.75)q=q.xzy;
  #else
  vec3 q=vL;
  #endif
  vec4 n1=texture2D(tN,q.xy*1.9+q.z*vec2(1.3,.7)),n2=texture2D(tN,q.yz*5.3+q.x*vec2(2.1,3.7)),n3=texture2D(tN,q.xy*17.+q.z*vec2(9.,13.));
  vec3 alb=mix(vec3(.30,.235,.205),vec3(.50,.43,.375),n1.x*.8+.2*n2.x);
  alb=mix(alb,vec3(.33,.19,.23),smoothstep(.50,.72,n1.y*.75+n2.y*.25)*.60); // where blood has settled
  alb=mix(alb,vec3(.40,.13,.09),(1.-smoothstep(.15,.75,open))*.8);
  float vein=abs(n2.x-.5+.35*(n1.x-.5));alb=mix(alb,vec3(.24,.17,.24),smoothstep(.020,.0,vein)*smoothstep(.45,.6,n1.w)*.55*near);
  alb*=.86+.28*n3.x;alb=mix(alb,mix(vec3(.62,.43,.20),vec3(.80,.62,.36),n1.x)*(.7+.5*n2.x),uSkin*.72);
  #ifdef PALE
  alb=mix(alb,dot(alb,vec3(.3,.5,.2))*COLD,PALE*(1.-.45*smoothstep(.60,.80,n1.y))); // cold, and in places not
  #endif
  #ifdef TINT
  alb=TINT*(.62+.55*n1.x)*(.85+.3*n2.x);
  #endif
  #ifdef ROBE
  { vec3 w=vL-vS.x*3.;if(w.z<-.02&&w.y>.36){float s=handSign(vec2(w.x,w.y-ROBE)/.15);alb=mix(alb,vec3(.55,.50,.36)*(.7+.5*n1.x),(1.-smoothstep(-.03,.03,s))*.9);} }
  #endif
  #ifdef EYE
  { vec3 e=normalize(vL-vS.x*3.);float lid=e.y-(-.16+.10*e.x*e.x);float o=uEye;float up=lid-o*.85*(1.-1.1*e.x*e.x),lo=lid+o*.10;
    if(o>.01&&up<0.&&lo>0.){float r=length(e.xy-vec2(0.,.10));vec3 w=mix(vec3(1.,.80,.46),vec3(1.,.93,.75),smoothstep(.50,.30,r));w=mix(w,vec3(.95,.52,.14),smoothstep(.40,.36,r)*(.6+.8*n2.x));w=mix(w,vec3(.02,.012,.01),smoothstep(.17,.14,r));
      gl_FragColor=vec4(film(w*(.10+.45*o)*smoothstep(0.,.10,-up)),1.);return;}
    alb*=1.-.55*smoothstep(.05,.0,abs(o>.01?min(abs(up),abs(lo)):lid)); }
  #endif
  vec3 t=normalize(cross(g,vec3(.13,.95,.28))),b=cross(g,t);n=normalize(g+(t*(n2.z-.5)+b*(n2.w-.5))*.55*near+(t*(n3.z-.5)+b*(n3.w-.5))*.45*near);
  #ifdef DEEP
  #ifdef GLOW
  vec3 c=deepLit(alb,n,V,open,.38,WET*(.55+.5*n2.y),LAMPS);
  { float k=dot(n,vD.xyz);c+=alb*vG*uKindle*open*(1.-vD.w+vD.w*(1.7*sat(k*.8+.2)));c+=vG*uKindle*open*vD.w*pow(sat(dot(n,normalize(vD.xyz+V))),24.)*WET*.35*(.4+n2.y); }
  #else
  vec3 c=deepLit(alb,n,V,open,.38,WET*(.55+.5*n2.y),0.);
  #endif
  #ifndef TINT
  c+=uLampC[1].rgb*vec3(.55,.13,.05)*pow(1.-sat(dot(g,V)),3.)*.10*open/(1.+dot(uLampP[1]-vP,uLampP[1]-vP)*.02);
  #endif
  gl_FragColor=vec4(film(deepAir(c)),1.);
  #else
  float sh=softSand(vP.xz,vP.y+uCam.y);if(sh>0.)sh*=builtShadow(vP,g);float nl=dot(n,uLight);
  vec3 c=alb*uLightCol*sh*(sat(nl)*.33+vec3(.10,.03,.015)*sat(.35-abs(nl)))+alb*mix(uAmbSide,uAmbUp,n.y*.5+.5)*.40*open+alb*flash(n);
  c+=(uLightCol*sh*pow(sat(dot(n,normalize(uLight+V))),30.)*.20+skyAt(reflect(-V,n))*.06)*(.5+.5*n2.y)*open;
  gl_FragColor=vec4(film(air(c,vP)),1.);
  #endif
}`;
