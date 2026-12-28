// Everything the graphics card draws with.
import { LEVELS } from './ground.js';

export const COMMON = /* glsl */ `
precision highp float; precision highp int; precision highp sampler2DArray; precision highp sampler2DShadow;
#define LV ${LEVELS}
uniform sampler2DArray tH, tA, tC, tM;
uniform sampler2D tSky, tN;
uniform sampler2DShadow tS0, tS1, tS2;
uniform mat4 uSM[3]; uniform vec3 uSO[3]; uniform vec3 uSR;
uniform vec2 uO[LV]; uniform vec2 uCamMod; uniform vec3 uLod; // the finest and the coarsest square of ground in use, and whether the eye is up in the air
uniform vec3 uCam, uSun, uLight, uLightCol, uAmbUp, uAmbSide, uDustCol, uSunDisc;
uniform float uExp, uHaze, uStorm, uTime, uNight, uFrost, uHeat, uGust;
uniform vec2 uWind;
uniform vec4 uWall;                 // a wall of dust: its front down the wind from here, depth, height, thickness
uniform vec4 uFlash; uniform vec3 uFlashCol; // lightning: which way, how bright
uniform vec3 uDim; uniform float uCloud,uStormy,uDusk;
uniform vec4 uCover;               // clouds that shade the ground: how much sky they take, how high they are, where the wind has carried them
uniform vec4 uMist;                // mist lying low: how thick, from what height, how deep, how bright towards the sun
uniform vec4 uUnder;               // the eye is under water: 1, how high the surface stands, how far one sees, how bright it is
uniform vec4 uMan;                  // where someone stands, and whether they are there to be seen: the ground under them is a little darker
float sat(float x){return clamp(x,0.,1.);}
float hash12(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float hash11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float under(vec3 p){vec3 q=p-uMan.xyz;return 1.-uMan.w*.62*exp(-dot(q.xz,q.xz)*6.5)*(1.-smoothstep(.15,1.1,abs(q.y)));}
vec3 cuv(vec2 rel,int l){float s=.25*float(1<<l);return vec3((rel/s+uO[l]+.5)/256.,float(l));}
float groundAt(vec2 rel,int l){
  float s=.25*float(1<<l);vec2 p=rel/s+uO[l];ivec2 i=ivec2(floor(p));vec2 f=p-floor(p);
  float a=texelFetch(tH,ivec3(i&255,l),0).r,b=texelFetch(tH,ivec3((i+ivec2(1,0))&255,l),0).r;
  float c=texelFetch(tH,ivec3((i+ivec2(0,1))&255,l),0).r,d=texelFetch(tH,ivec3((i+1)&255,l),0).r;
  return mix(mix(a,b,f.x),mix(c,d,f.x),f.y);
}
float lodAt(vec2 rel){return clamp(log2(max(abs(rel.x),abs(rel.y))/13.),uLod.x,uLod.y);}
vec4 clipTex(sampler2DArray t,vec2 rel){
  float l=lodAt(rel);int a=int(l);int b=min(a+1,int(uLod.y));float f=smoothstep(.45,1.,fract(l));
  return mix(texture(t,cuv(rel,a)),texture(t,cuv(rel,b)),f);
}
// How thick the clouds are over a place at cloud height. The sky draws them with the same words, so a shadow lies under its cloud.
float cloudAt(vec2 w){
  vec2 q=w/5200.+uCover.zw;float a=textureLod(tN,q,0.).x*.60+textureLod(tN,q*2.63+.31,0.).y*.27+textureLod(tN,q*7.7+.6,0.).x*.13;
  return smoothstep(.80-.62*uCover.x,.98-.50*uCover.x,a);
}
float cloudSun(vec2 rel,float y){if(uCover.x<=0.)return 1.;return 1.-.70*cloudAt(uCam.xz+rel+uLight.xz/max(uLight.y,.12)*(uCover.y-y));}
float softSand(vec2 rel,float y){float s=.25*exp2(lodAt(rel));float c=clipTex(tC,rel).r,h=smoothstep(-.10-.30*s,.06+.05*s,y-c);return h>0.?h*cloudSun(rel,y):h;}
float casc(sampler2DShadow t,mat4 m,vec3 p,out float edge){
  vec4 q=m*vec4(p,1.);vec3 u=q.xyz*.5+.5;vec2 e=abs(q.xy);edge=smoothstep(.9,1.,max(e.x,e.y));
  if(edge>=1.||u.z>=1.)return 1.;
  vec2 px=1./vec2(textureSize(t,0));float r=0.;
  r+=texture(t,vec3(u.xy+px*vec2(-.6,-.35),u.z));r+=texture(t,vec3(u.xy+px*vec2(.65,-.55),u.z));
  r+=texture(t,vec3(u.xy+px*vec2(.35,.7),u.z));r+=texture(t,vec3(u.xy+px*vec2(-.5,.6),u.z));
  return r*.25;
}
float builtShadow(vec3 p,vec3 n){
  float e0,e1,e2;float d=length(p);
  vec3 o=n*(.04+.0012*d);
  float a=1.;
  if(d<uSR.x*1.1){a=casc(tS0,uSM[0],p+o+uSO[0],e0);if(e0<=0.)return a;}else e0=1.;
  float b=casc(tS1,uSM[1],p+o*3.+uSO[1],e1);
  if(e1>0.){float c=casc(tS2,uSM[2],p+n*6.+uSO[2],e2);b=mix(b,c,e1);}
  return mix(a,b,e0);
}
vec3 skyAt(vec3 d){
  vec2 s=normalize(uSun.xz+vec2(1e-5,0.));vec2 h=normalize(d.xz+vec2(1e-6,0.));
  float az=max(acos(clamp(dot(s,h),-1.,1.)),0.)/3.14159265,el=max(asin(clamp(d.y,0.,1.)),0.)/1.5707963;
  vec2 u=vec2(pow(az,1./1.5),sqrt(el));
  vec3 c=texture2D(tSky,(u*39.+.5)/40.).rgb;
  // low sun: embers along the horizon towards it, rose above and behind
  float to=.5+.5*dot(s,h),lowd=exp(-max(d.y,0.)*5.5);
  c*=mix(vec3(1.),mix(vec3(1.04,.84,1.02),vec3(1.38,.74,.40),to*to*lowd+.25*lowd),uDusk*(.35+.65*lowd));
  // night keeps a little warmth low down
  c+=uNight*vec3(.0026,.0014,.0007)*exp(-max(d.y,0.)*9.);
  return c*uDim;
}
vec3 wallOf(vec3 col,vec3 v,float d){
  if(uWall.w<=0.)return col;
  float s=dot(v.xz,normalize(uWind));s=abs(s)<1e-3?1e-3:s;
  float az=atan(v.z,v.x)/6.2831853,away=smoothstep(60.,900.,abs(uWall.x));
  float wq=textureLod(tN,vec2(az*2.+.31,v.y*.33),0.).y-.5,b=textureLod(tN,vec2(az*3.+wq*.35,v.y*.62-uTime*.003+wq*.2),0.).x,b2=textureLod(tN,vec2(az*10.+b*.55+wq,v.y*1.9-uTime*.011+b*.4),0.).y,b3=textureLod(tN,vec2(az*29.+b2*.7,v.y*5.3-uTime*.03+b*.9),0.).x;
  float q=b*.55+b2*.32+b3*.13,F=uWall.x+(q-.5)*420.*away,a=uWall.x-uWall.y;
  float t0=max(min(a/s,F/s),0.),t1=max(a/s,F/s);
  if(v.y>0.)t1=min(t1,uWall.z*(.55+.9*q)/v.y);
  float L=max(0.,min(t1,d)-t0),g=1.-exp(-L*uWall.w);
  if(g<=0.)return col;
  float e=sat(v.y*max(t0,1.)/uWall.z),lit=mix(.42,1.2,e)+((b-.5)*.9+(b2-.5)*1.0+.45*(b3-.5))*away;
  float in1=step(uWall.x-uWall.y,0.)*step(0.,uWall.x);
  return mix(col,uDustCol*mix(max(lit,.2),.62+.25*sat(v.y),in1),g);
}
// Under water: which way the sun stands once its light is bent, the colour of the water itself that way, and what is left of
// a colour after its light has come down from the surface and across to the eye. Light dances on whatever is near the top.
vec3 sunBent(){return vec3(uLight.x*.75,sqrt(1.-.5625*dot(uLight.xz,uLight.xz)),uLight.z*.75);}
vec3 waterCol(vec3 v){
  float e=max(uUnder.y-uCam.y,0.),up=v.y*.5+.5,to=sat(dot(v,sunBent()));
  vec3 l=uAmbUp*.95+uAmbSide*.25+uLightCol*max(uLight.y,.10)*.62;
  return uUnder.w*l*mix(vec3(.012,.085,.125),vec3(.10,.40,.43),up*up*up)*(1.+.8*to*to*to*to+1.3*pow(to,24.))*exp(-e*vec3(.09,.030,.022));
}
vec3 inWater(vec3 col,vec3 p){
  float d=length(p),dp=max(uUnder.y-p.y-uCam.y,0.);vec3 v=p/max(d,1e-4),s=sunBent();
  vec2 w=uCamMod+p.xz+s.xz/s.y*dp;float near=exp(-d*.045-dp*.085)*smoothstep(0.,.6,dp);
  if(near>.02){float a=textureLod(tN,w/16.+uTime*vec2(.021,.013),0.).x+textureLod(tN,w/8.-uTime*vec2(.024,.017)+.3,0.).y-1.;col*=1.+uUnder.w*near*(3.4*pow(sat(1.-abs(a)*4.2),4.)-.22);}
  col*=exp(-dp*vec3(.115,.022,.016));
  return mix(waterCol(v),col,exp(-pow(d/uUnder.z,1.25)*vec3(2.1,1.05,.95)));
}
float gBlue=.86;                          // how far night takes colour away: the sky keeps more of its own
#ifdef TORCH
uniform vec4 uTorch; // a flame that is carried: where, how bright. What a place looks like in the light there is tells what it would look like in this one
vec3 flame(vec3 col,vec3 p,vec4 T){if(T.w<=0.)return col;vec3 q=p-T.xyz;float d=dot(q,q);if(d>400.)return col;gBlue*=1.-.92*exp(-d*.045);return col+col/(dot(uAmbUp*.75+uLightCol*.12+uFlashCol*uFlash.w*.8,vec3(.3,.55,.15))+.003)*vec3(1.,.46,.15)*T.w*(.88+.12*sin(uTime*11.+sin(uTime*7.3)*2.))/(1.+d*.30)*(1.-d/400.);}
uniform vec4 uEmber; // a fire that stays where it is, for what does not know of fires by itself: ground, grass, trunks
vec3 torch(vec3 col,vec3 p){return flame(flame(col,p,uTorch),p,uEmber);}
#endif
vec3 air(vec3 col,vec3 p){
  #ifdef TORCH
  col=torch(col,p);
  #endif
  if(uUnder.x>0.)return inWater(col,p);
  float d=length(p);vec3 v=p/max(d,1e-4);
  float low=exp(-max(p.y+uCam.y-8.,0.)*.016);   // haze lies in the hollows, so ridges stand one behind another
  float f=1.-exp(-pow(d*uHaze,1.25)*mix(.50,1.22,low));
  vec3 a=skyAt(normalize(vec3(v.x,max(v.y,.012),v.z)));
  a=mix(a,uDustCol,.12);
  col=mix(col,a,f);
  if(uMist.x>0.){ // thickness along the way, for mist that thins out upwards
    float y0=uCam.y-uMist.y,y1=p.y+uCam.y-uMist.y,H=uMist.z,dy=y1-y0,e0=exp(-max(y0,-H)/H),e1=exp(-max(y1,-H)/H);
    float m=abs(dy)<.5?.5*(e0+e1):H*(e0-e1)/dy;m*=.55+.9*textureLod(tN,(uCam.xz+p.xz*.7)/760.+uTime*vec2(.0011,.0007),0.).x;
    float t=1.-exp(-uMist.x*m*max(d-6.,0.)),to=pow(sat(dot(v,uLight)*.5+.5),6.);
    col=mix(col,uAmbUp*.42+uAmbSide*.20+uLightCol*(.030+uMist.w*to)*mix(1.,cloudSun(p.xz*.5,uCam.y),.6),t);
  }
  float g=1.-exp(-d*uStorm*(1.+.35*sin(p.x*.03+uTime*.9)*sin(p.z*.021-uTime*.6)));
  return wallOf(mix(col,uDustCol,g),v,d);
}
vec3 flash(vec3 n){return uFlashCol*uFlash.w*(.22+.9*sat(dot(n,uFlash.xyz)));}
`;
export const FRAG =
  COMMON +
  /* glsl */ `
vec3 film(vec3 c){
  c=max(c*uExp,0.);
  float l=dot(c,vec3(.25,.65,.1));
  c=mix(c,vec3(l),.25*smoothstep(1.5,8.,l));
  c=mix(c,vec3(.60,.90,1.42)*dot(c,vec3(.25,.55,.2)),uNight*uNight*gBlue);
  c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14);
  c=pow(clamp(c,0.,1.),vec3(1./2.2));
  return c+(hash12(gl_FragCoord.xy+fract(uTime)*61.)-.5)/200.;
}
`;
export const heat = `gl_Position.x+=gl_Position.w*uHeat*.0011*smoothstep(250.,1800.,-mv.z)*sin(gl_Position.y/gl_Position.w*260.+uTime*5.)*smoothstep(.12,.0,abs(gl_Position.y/gl_Position.w-uHorizon));`;

export const sandV = /* glsl */ `
${COMMON}
uniform float uHorizon;
attribute vec4 aBlock; // where the block's corner is, its size, its level
varying vec3 vP;
void main(){
  int l=int(aBlock.w);float s=.25*float(1<<l);
  vec2 g=position.xz*16.,q=aBlock.xy+position.xz*aBlock.z;
  // Far from the walker, points slide on to the coarser grid so the seams close.
  float c=max(abs(q.x),abs(q.y)),m=l==int(uLod.y)?0.:smoothstep(81.,94.,c/s);
  vec2 odd=mod(g,2.);
  q-=odd*(aBlock.z/16.)*m;
  float h=groundAt(q,l);
  if(m>0.)h=mix(h,groundAt(q,min(l+1,int(uLod.y))),m);
  vP=vec3(q.x,h-uCam.y,q.y);
  vec4 mv=viewMatrix*vec4(vP,1.);gl_Position=projectionMatrix*mv;
  ${heat}
}`;

export const sandF = /* glsl */ `
${FRAG}
varying vec3 vP;
void main(){
  vec2 rel=vP.xz;float d=length(vP);vec3 V=-vP/d;
  vec4 a=clipTex(tA,rel);
  vec3 n=normalize(vec3(a.x,sqrt(max(.04,1.-a.x*a.x-a.y*a.y)),a.y));
  float rock=a.z,hue=a.w;
  vec2 w=uCamMod+rel;                       // steady to the ground, repeats every 512 m
  vec4 n1=texture2D(tN,w/64.),n2=texture2D(tN,w/8.),n3=texture2D(tN,w/2.);
  // sand from pale cream through apricot to iron red, by region
  vec3 sand=mix(vec3(.565,.335,.170),vec3(.61,.41,.245),smoothstep(.45,.05,hue));
  sand=mix(sand,vec3(.52,.225,.10),smoothstep(.5,.95,hue));
  sand*=.90+.2*n1.x;
  float slip=smoothstep(.48,.60,length(a.xy)/max(n.y,.1));
  vec4 n0=texture2D(tN,w/256.);
  vec4 g0=texture(tM,vec3(w/2.,0.)),g3=texture(tM,vec3(w/4.,3.)),g4=texture(tM,vec3(w.yx/16.+.37,3.));
  // hollows hold shade, crests catch light
  float lo=lodAt(rel),st0=.25*exp2(lo)*5.+.6;
  float dome=(clipTex(tA,rel+vec2(st0,0.)).x-clipTex(tA,rel-vec2(st0,0.)).x+clipTex(tA,rel+vec2(0.,st0)).y-clipTex(tA,rel-vec2(0.,st0)).y);
  float form=clamp(1.+dome*1.15,.62,1.28);
  // wind ripples: steep on the sheltered side, broken where the wind faltered
  float r1f=(1.-smoothstep(14.,46.,d))*(1.-slip)*(1.-smoothstep(.12,.3,rock)),r2f=(1.-smoothstep(90.,420.,d))*(1.-slip)*(1.-smoothstep(.2,.5,rock));
  const float K=6.2831853/512.;
  float ph=dot(w,vec2(2970.,2110.))*K+n1.y*26.+n2.y*7.;
  float ph2=dot(w,vec2(281.,163.))*K+n1.z*16.+n0.x*20.;
  float sk=ph+.62*sin(ph),sk2=ph2+.6*sin(ph2);
  vec2 rd=normalize(vec2(.815,.579));
  float calm=(.30+1.15*smoothstep(.2,.8,n1.w)*smoothstep(.05,.45,n2.x+.25))*mix(.30,1.25,smoothstep(.34,.62,n0.y+.22*(n1.x-.5))); // smooth reaches, and reaches the wind has combed
  vec2 bump=rd*cos(sk)*(1.+.62*cos(ph))*.24*r1f*calm+rd*cos(sk2)*(1.+.6*cos(ph2))*.14*r2f*(.4+n1.x);
  float close=1.-smoothstep(5.,34.,d);
  bump+=(g0.zw-.5)*.95*close*(1.-slip*.4);
  bump+=(n2.zw-.5)*(.18+.5*slip)*(1.-smoothstep(30.,140.,d))+(n1.zw-.5)*.34*(1.-smoothstep(150.,900.,d))+(n0.zw-.5)*.30;
  sand*=mix(1.,.62+.72*g0.y,close*.85);
  sand*=.82+.36*n0.x;sand*=1.-.20*smoothstep(.0,-1.,sin(ph))*r1f*calm;               // heavy dark grains settle in the troughs
  float vein=texture2D(tN,vec2(dot(w,rd)/128.,dot(w,vec2(-rd.y,rd.x))/16.)).x;sand=mix(sand,sand*vec3(.80,.72,.68),smoothstep(.52,.85,vein)*.55*(1.-slip));
  // swept ground, paved with stones
  float gr=smoothstep(.04,.26,rock+(g3.x-.35)*.16+(n2.x-.5)*.10);
  vec3 peb=mix(vec3(.30,.215,.155),vec3(.60,.47,.35),g3.y)*(.7+.6*g4.y);
  float far3=1.-smoothstep(50.,170.,d);sand=mix(sand,mix(sand*vec3(.66,.60,.57),peb*(.55+.75*g3.x),far3),gr);
  bump+=gr*((g3.zw-.5)*2.4*far3+(g4.zw-.5).yx*1.3*(1.-smoothstep(160.,500.,d)));
  // living rock, seen from whichever side it faces
  float cover=smoothstep(.36,.70,rock+(n2.x-.5)*.30+(1.-n.y)*.35-.08);
  vec3 alb=sand;
  vec3 wp=vec3(w.x,vP.y+uCam.y,w.y),dx=dFdx(vP),dy=dFdy(vP);vec3 nr=n;
  if(cover>.003){
    vec3 bl=pow(abs(n),vec3(3.));bl/=bl.x+bl.y+bl.z;
    vec4 X=textureGrad(tM,vec3(wp.zy/16.,2.),dx.zy/16.,dy.zy/16.),Z=textureGrad(tM,vec3(wp.xy/16.,2.),dx.xy/16.,dy.xy/16.),Y=textureGrad(tM,vec3(wp.xz/8.,3.),dx.xz/8.,dy.xz/8.);
    vec4 X2=textureGrad(tM,vec3(wp.zy/64.,2.),dx.zy/64.,dy.zy/64.),Z2=textureGrad(tM,vec3(wp.xy/64.,2.),dx.xy/64.,dy.xy/64.);
    float hh=X.x*bl.x+Z.x*bl.z+Y.x*bl.y,tt=X.y*bl.x+Z.y*bl.z+Y.y*bl.y,big=(X2.y*bl.x+Z2.y*bl.z)/max(bl.x+bl.z,.05);
    vec3 stone=mix(vec3(.25,.165,.115),vec3(.56,.40,.28),tt)*(.55+.75*hh)*(.72+.6*big);
    stone=mix(stone,stone*vec3(1.15,.74,.54),smoothstep(.45,.9,hue));
    alb=mix(sand,stone,cover);float k=1.45*(1.-smoothstep(120.,520.,d));
    nr=normalize(n+k*(vec3(0.,X.w-.5,X.z-.5)*bl.x+vec3(Z.z-.5,Z.w-.5,0.)*bl.z+vec3(Y.z-.5,0.,Y.w-.5)*bl.y)+.95*(vec3(0.,X2.w-.5,X2.z-.5)*bl.x+vec3(Z2.z-.5,Z2.w-.5,0.)*bl.z));
  }
  n=normalize(mix(normalize(n+vec3(bump.x,0.,bump.y)),nr,cover));
  // frost before dawn
  alb=mix(alb,vec3(.72,.80,.90),uFrost*(1.-slip)*(.25+.5*n2.x)*smoothstep(.80,.99,n.y)*.7);
  float y=vP.y+uCam.y;
  vec3 L=uLight;float nl=dot(n,L);
  float sh=softSand(rel,y);
  if(sh>0.)sh*=builtShadow(vP,vec3(a.x,n.y,a.y));
  // grains scatter light back and round: flatter than paint, brighter against the sun
  float nv=max(dot(n,V),.0);
  float dif=sat(nl);dif=mix(dif,sat((nl+.12)/1.12),.35);
  float graze=pow(1.-nv,4.)*sat(dot(-V,L)*.5+.5);
  vec3 c=alb*uLightCol*sh*(dif*.36*mix(1.,form,.5)+graze*sat(nl*4.)*.06);
  c+=alb*uLightCol*sh*smoothstep(.10,.55,dome)*sat(nl*3.)*.085*(1.-cover);                // the lip of a dune
  vec3 amb=mix(uAmbSide,uAmbUp,sat(n.y*.5+.5*n.y*n.y));
  c+=alb*amb*.37*form*form*under(vP);c+=alb*flash(n);
  c+=alb*alb*uLightCol*max(uLight.y,.04)*.10*form*(1.-.4*n.y);      // light coming up off other sand
  // grains that catch the light
  if(d<14.){float gl=hash12(floor(w*140.));vec3 h=normalize(L+V);
    float s=step(.9988,gl)*pow(sat(dot(n,h)+.12*hash11(gl*913.)),24.)*(1.-smoothstep(5.,14.,d));c+=uLightCol*s*sh*.35*(1.-cover)*(1.-uNight);}
  // sand running over the ground when the wind is up
  vec2 wd=normalize(uWind),q=vec2(dot(w,wd),dot(w,vec2(-wd.y,wd.x)));
  float sA=texture2D(tN,vec2(q.x/64.-uTime*.19,q.y/7.+.35*n1.y)).x*texture2D(tN,vec2(q.x/21.-uTime*.52,q.y/2.6)).x;
  float sB=texture2D(tN,vec2(q.x/128.-uTime*.13,q.y/19.+.3)).x*texture2D(tN,vec2(q.x/37.-uTime*.38,q.y/6.+.6)).x;
  float low=1.-nv,run=smoothstep(.20,.52,sA)*(1.-smoothstep(90.,300.,d))+smoothstep(.22,.55,sB)*smoothstep(25.,120.,d)*(1.-smoothstep(700.,2200.,d));
  run*=sat(uGust*1.35-.12)*(.25+.75*low)*smoothstep(1.5,9.,d);
  c=mix(c,vec3(.70,.50,.31)*(uLightCol*sh*(.10+.22*max(L.y,.1)+.10*pow(sat(dot(-V,L)),4.))+uAmbUp*.42)+flash(vec3(0.,1.,0.))*.4,sat(run*.72));
  gl_FragColor=vec4(film(air(c,vP)),1.);
}`;

// Writing of the ones who built the ruins.
export const SIGNS = /* glsl */ `
float ringSdf(vec2 p,float r,float w){float d=abs(length(p)-r)-w;float gap=abs(p.x)-w*1.7;return p.y<0.?max(d,-gap):d;}
// Their writing: broken rings, with strokes and dots counted round them.
float sign1(vec2 p,float h){
  float n=floor(h*7.)+1.,m=floor(fract(h*13.7)*4.);
  float d=ringSdf(p,.27+.05*fract(h*5.3),.032);
  float a=atan(p.x,p.y),k=6.2831853/7.,i=floor(a/k+.5);
  if(mod(i+7.,7.)<n){vec2 q=vec2(cos(i*k)*p.x-sin(i*k)*p.y,sin(i*k)*p.x+cos(i*k)*p.y);vec2 b=abs(q-vec2(0.,.42))-vec2(.022,.055);d=min(d,max(b.x,b.y));}
  if(m<1.)d=min(d,length(p)-.07);else if(m<2.)d=min(d,max(abs(p.x)-.022,abs(p.y)-.17));
  else if(m<3.)d=min(d,ringSdf(p*vec2(1.,-1.),.13,.026));
  return d;
}
float carve(vec2 uv,float size,float seed){
  vec2 q=uv/size,i=floor(q);float h=hash12(i+seed*91.7);
  if(h<.12)return 0.;
  return 1.-smoothstep(-.012,.016,sign1(fract(q)-.5,fract(h*7.77)));
}`;
export const builtV = /* glsl */ `
${COMMON}
uniform float uHorizon;
#ifdef LIVE
attribute float aLive;uniform vec3 uStir; // what bends (above 0) and what breathes (below)
#endif
attribute vec4 aFace,aMat; // across, up, half width, height | stuff, course, seed, carving
varying vec3 vP,vN,vL;varying vec4 vF;flat varying vec4 vM;
void main(){
  vec3 lp=position,ln=normal;
  #ifdef USE_INSTANCING
  lp=(instanceMatrix*vec4(position,1.)).xyz;ln=normalize(mat3(instanceMatrix)*normal);
  #endif
  vL=lp;
  #ifdef LIVE
  float bent=max(aLive,0.);lp.y+=bent*uStir.x*(1.2-.5*bent)*(.62+.38*sin(uStir.z-lp.x*.13))+max(-aLive,0.)*uStir.y;lp.z-=bent*bent*uStir.x*.9;
  #endif
  vec4 wp=modelMatrix*vec4(lp,1.);vP=wp.xyz;vN=mat3(modelMatrix)*ln;vF=aFace;vM=aMat;
  vec4 mv=viewMatrix*wp;gl_Position=projectionMatrix*mv;
  ${heat}
}`;

export const builtF = /* glsl */ `
${FRAG}
uniform vec4 uRoomA[2],uRoomB[2],uDoor[2]; uniform float uSeen,uCarve;
#ifdef GLYPHS
uniform float uGlow[16];float lit1=0.; // carvings that shine, each block by the pillar it stands in: GLYPHS of them in a ring round the middle
#endif
#ifdef WEAR
uniform vec4 uWear; // damp, rust, cracks, dust
#endif
#ifdef DEEP
uniform vec3 uDeepAmb,uLampP[3];uniform vec4 uDeepFog,uLampC[3];
precision highp sampler3D;uniform sampler3D tLit,tBack;uniform vec3 uBakeAt,uBakeSize,uBake; // light worked out by roomlight.js. uBake: whether there is any, its scale, its cell
// How much of a lamp gets past whoever is standing there: they are taken as an upright post.
float hidden(vec3 p,vec3 lamp){
  if(uMan.w<=0.)return 1.;
  vec3 d=lamp-p,e=vec3(0.,1.35,0.),w=p-uMan.xyz-vec3(0.,.2,0.);
  float a=dot(d,d),b=dot(d,e),c=dot(e,e),f=dot(d,w),g=dot(e,w),den=a*c-b*b;
  float s=den>1e-5?clamp((b*g-c*f)/den,0.,1.):0.,t=clamp((b*s+g)/c,0.,1.);s=clamp((b*t-f)/a,0.,1.);
  float gap=length(w+d*s-e*t),soft=.03+.30*s;
  return mix(1.,smoothstep(.17-soft*.5,.17+soft,gap),smoothstep(.0,.02,s));
}
#endif
varying vec3 vP,vN,vL;varying vec4 vF;flat varying vec4 vM;
${SIGNS}
void main(){
  float d=length(vP);vec3 V=-vP/d,n=normalize(vN),g=n;
  if(uSeen<1.&&hash12(gl_FragCoord.xy+.5)>uSeen)discard;
  float id=vM.x;
  if(id>1.5&&id<2.5){
  #ifdef DEEP
  gl_FragColor=vec4(0.,0.,0.,1.);return;
  #endif
  gl_FragColor=vec4(film(air(vec3(.0004),vP*.6)),1.);return;}
  vec3 t=normalize(abs(g.y)>.9?vec3(1.,0.,0.):cross(vec3(0.,1.,0.),g)),b=cross(g,t);
  vec2 uv=vF.xy;float fw=max(length(fwidth(uv)),1e-4);
  vec4 n1=texture2D(tN,uv/31.+vM.z*7.),n2=texture2D(tN,uv/5.3+vM.z*3.),n3=texture2D(tN,uv/1.1);
  float stain=texture2D(tN,vec2((vL.x-vL.z)/19.,vL.y/130.)).x,layer=texture2D(tN,vec2(vL.y/23.+vM.z*.2,.13)).x;
  vec3 pale=mix(vec3(.47,.335,.215),vec3(.58,.44,.30),n1.x),dark=mix(vec3(.105,.098,.10),vec3(.17,.155,.15),n1.x),green=mix(vec3(.16,.33,.28),vec3(.30,.42,.33),n1.x);
  vec3 alb=id<.5?pale:id<1.5?dark:id<3.5?green:mix(vec3(.44,.29,.19),vec3(.56,.40,.27),n1.x)*(.65+.6*layer);
  #ifdef MOSS
  float damp=1.;
  #ifdef MIXED
  damp=1.-sat(-clipTex(tA,vP.xz).w); // on a map with sand and woods, stone is overgrown where there is no sand
  #endif
  if(id<.5)pale=alb=mix(alb,mix(vec3(.165,.155,.130),vec3(.330,.310,.262),n1.x),damp);else if(id>3.5&&id<4.5)alb*=mix(vec3(1.),vec3(.62,.70,.72),damp);
  #endif
  vec2 bump=(n1.zw-.5)*.35*(1.-smoothstep(300.,900.,d))+(n2.zw-.5)*.42*(1.-smoothstep(50.,170.,d))+(n3.zw-.5)*.25*(1.-smoothstep(8.,30.,d));
  // the stone itself: pits, beds, cracks
  vec2 su=uv/3.+vM.z*vec2(3.1,5.3);
  if(vM.y>0.){float r=floor(uv.y/vM.y);su+=vec2(hash11(r*3.7+vM.z*9.),hash11(r*5.1+vM.z*4.));}
  vec4 s1=texture(tM,vec3(su,1.)),s2=texture(tM,vec3(uv/13.+vM.z*2.,2.));vec3 rn=vec3(0.);
  if(id<3.5){float k=(id>.5&&id<1.5?.7:1.)*(1.-smoothstep(45.,190.,d));bump+=(s1.zw-.5)*1.25*k+(s2.zw-.5)*.38*(1.-smoothstep(250.,900.,d));alb*=mix(1.,(.52+.85*s1.y)*(.72+.42*s1.x),k)*(.84+.3*s2.y);}
  else if(id<4.5){vec3 bl=pow(abs(g),vec3(3.));bl/=bl.x+bl.y+bl.z;
    vec4 X=texture(tM,vec3(vL.zy/7.,2.)),Z=texture(tM,vec3(vL.xy/7.,2.)),Y=texture(tM,vec3(vL.xz/7.,3.)),q=X*bl.x+Z*bl.z+Y*bl.y;
    alb=mix(vec3(.27,.18,.125),vec3(.60,.43,.30),q.y)*(.5+.8*q.x);
    #ifdef MOSS
    alb=mix(alb,mix(vec3(.115,.108,.092),vec3(.34,.32,.275),q.y)*(.5+.8*q.x),damp);
    #endif
    rn=1.5*(vec3(0.,X.w-.5,X.z-.5)*bl.x+vec3(Z.z-.5,Z.w-.5,0.)*bl.z+vec3(Y.z-.5,0.,Y.w-.5)*bl.y)*(1.-smoothstep(100.,400.,d));bump*=.4;}
  #ifdef DEEP
  else if(id>5.5&&id<6.5){alb=mix(vec3(.60,.40,.22),vec3(.70,.50,.30),n2.x);bump=(n3.zw-.5)*.10;}
  #endif
  else if(id>6.5)alb=mix(vec3(.10,.10,.105),vec3(.17,.165,.16),n2.x)*(.8+.4*s1.x); // iron
  else{gl_FragColor=vec4(film(air(mix(vec3(.30,.22,.10),vec3(.62,.50,.27),vM.z)*(uLightCol*softSand(vP.xz,vP.y+uCam.y)*.13+uAmbUp*.3+flash(vec3(0.,1.,0.))),vP)),1.);return;}
  // courses of stone, no two lengths alike
  float ch=vM.y;
  if(ch>0.){
    float r=floor(uv.y/ch),o=hash11(r*7.3+vM.z*50.),bw=ch*(1.7+.9*hash11(r+vM.z*31.));
    float cx=uv.x/bw+o,ix=floor(cx);vec2 e=vec2(min(fract(cx),1.-fract(cx))*bw,min(fract(uv.y/ch),1.-fract(uv.y/ch))*ch);
    vec2 sgn=vec2(fract(cx)<.5?-1.:1.,fract(uv.y/ch)<.5?-1.:1.);
    float h=hash12(vec2(ix,r)+vM.z*17.),jw=.018*ch+.012+.03*n2.x*ch*.5;
    float vis=1.-smoothstep(.12,.55,fw/jw*.25);
    float jx=1.-smoothstep(0.,jw+fw,e.x),jy=1.-smoothstep(0.,jw+fw,e.y),j=max(jx,jy);
    alb*=mix(1.,.80+.36*h,.75*(1.-smoothstep(.1,.6,fw/ch)));
    alb*=1.-.55*j*vis;
    bump+=vec2(sgn.x*jx,sgn.y*jy)*.55*vis+(vec2(hash11(h*77.),hash11(h*177.))-.5)*.09;
  }
  if(ch>5.)alb*=vec3(.74,.66,.62);
  // each block weathered in its own way; long cracks; the wind has scoured the lowest courses
  #ifdef DEEP
  float y=vP.y+uCam.y,gy=60.;
  #else
  float y=vP.y+uCam.y,gy=y-groundAt(vP.xz,int(lodAt(vP.xz)));
  #endif
  if(id<1.5){
    float near=1.-smoothstep(90.,320.,d),ck=abs(n2.x-.5+.10*(n3.x-.5)),cr=smoothstep(.016+fw*.12,0.,ck)*smoothstep(.56,.74,n1.y)*near;
    alb*=1.-.62*cr;bump+=(n2.zw-.5)*2.2*cr;
    float sc=(1.-smoothstep(.6,5.5,gy+3.*(n1.x-.5)))*step(.5,1.-abs(g.y));
    bump+=(s1.zw-.5)*.9*sc*near;alb*=mix(vec3(1.),vec3(1.10,.98,.84)*(.80+.34*s1.x),sc);
    alb*=mix(vec3(1.),mix(vec3(1.08,.95,.82),vec3(.90,.98,1.05),hash11(vM.z*63.)),.45);
  }
  // worn and chipped edges
  vec2 ed=vec2(vF.z-abs(uv.x),min(uv.y,vF.w-uv.y));float ew=.05+.16*n2.x+.42*smoothstep(.60,.78,n3.x*.55+n2.y*.5);
  float ex=1.-smoothstep(0.,ew,ed.x),ey=1.-smoothstep(0.,ew,ed.y),ek=1.-smoothstep(.05,.4,fw);
  bump+=vec2(sign(uv.x)*ex,(uv.y<vF.w*.5?-1.:1.)*ey)*.5*ek;alb*=1.+.18*max(ex,ey)*ek;
  if(abs(g.y)<.7&&id<3.)alb*=.62+.62*stain;
  #ifdef WEAR
  float wet=0.;
  if(id<1.5||id>6.5){ // what years of water, iron and neglect do. No new pictures: the ones above, read again
    float wall=1.-smoothstep(.35,.7,abs(g.y)),up=smoothstep(.7,.95,g.y),top=vF.w-uv.y,far1=1.-smoothstep(60.,200.,d);
    vec4 w1=texture2D(tN,(vL.xz+vL.y*vec2(.37,.61))/9.+.17),w2=texture2D(tN,vec2((vL.x+vL.z)/3.1,vL.y/41.)); // w2: runs down the wall
    float old=(w1.x-.5)*1.6,run=w2.x*.7+w2.y*.3;
    // skin of the stone gone in patches, with a lit lip round each
    float gone=w1.y*.62+n2.x*.38,lim=.86-.34*uWear.z,m=smoothstep(lim,lim+.018+fw*.2,gone)*step(.01,uWear.z)*(1.-up),lip=m*(1.-smoothstep(lim+.018,lim+.055,gone));
    alb=mix(alb,alb*vec3(.60,.55,.52)*(.7+.7*s1.x),m*.85);bump+=((n2.zw-.5)*2.6*lip+(s1.zw-.5)*1.1*m)*far1;
    // damp: up from the foot, down from the head, and lying on floors; a pale tide line where it dries
    float rise=uWear.x*1.5+old*.9+(n2.x-.5)*.5-uv.y*.95,leak=(run-.74+.26*uWear.x)*5.-top*.20,pool=(n1.y-.80+.30*uWear.x)*5.;
    float a=max(max(rise,leak)*wall,pool*up)*step(.01,uWear.x),tide=smoothstep(-.16,-.02,a)*(1.-smoothstep(-.02,.10,a))*wall;wet=smoothstep(0.,.35,a);
    alb*=mix(vec3(1.),vec3(.43,.46,.45),wet);alb=mix(alb,vec3(.55,.53,.47),tide*.28);
    float mould=smoothstep(.56,.70,n3.x*.6+n2.y*.4)*wet*wall;alb=mix(alb,vec3(.045,.06,.04),mould*.6);bump*=1.-.45*wet;
    // rust let down by something iron
    float rs=smoothstep(.70-.20*uWear.y,.90-.20*uWear.y,w2.y*.65+n3.x*.12+w1.x*.23)*wall*step(.01,uWear.y)*(.45+.55*exp(-top*.35));
    if(id>6.5)rs=max(rs,smoothstep(.72-.45*uWear.y,.95-.45*uWear.y,n2.x*.6+n3.y*.4));
    alb=mix(alb,mix(vec3(.30,.115,.035),vec3(.46,.21,.07),n3.x)*(.6+.6*s1.x),rs*.72);
    // dust on whatever faces up
    alb=mix(alb,vec3(.40,.37,.32),up*uWear.w*(1.-wet)*(.30+.5*smoothstep(.35,.65,n1.x)));
  }
  #endif
  // carving, cut shallow: it reads when the light comes along the wall
  if(vM.w>0.){
    float s=vM.w,f=1.-smoothstep(.05,.22,fw/s);
    #ifdef GLYPHS
    uv.x+=s*.5;f*=step(abs(uv.x-s*.5),s*.5); // one row of signs, up the middle
    { int k=int(mod(floor(atan(vL.z,vL.x)/6.2831853*float(GLYPHS)+.5),float(GLYPHS)));float g1=uGlow[k];vec2 q=fract(uv/s)-.5;
      lit1=g1*(carve(uv,s,vM.z)*(1.-smoothstep(.2,.7,fw/s))+.10*exp(-dot(q,q)*9.)*step(abs(uv.x-s*.5),s*.5)); }
    #endif
    if(f>0.){float e=s*.02+fw*.6,c=carve(uv,s,vM.z),cx=carve(uv+vec2(e,0.),s,vM.z),cy=carve(uv+vec2(0.,e),s,vM.z);
      float in1=step(.3,ed.x)*step(.3,ed.y);bump+=vec2(cx-c,cy-c)*1.1*f*in1;alb*=1.-.33*c*f*in1;
      if(uCarve>0.)alb=mix(alb,vec3(.25,.75,.62),c*f*in1*uCarve);}
  }
  n=normalize(g+t*bump.x+b*bump.y+rn);
  #ifdef DEEP
  { vec4 see=vec4(1.),back=vec4(0.,0.,0.,1.);
    if(uBake.x>0.){vec3 q=(vP-uBakeAt+g*uBake.z*.8)/uBakeSize;see=mix(see,texture(tLit,q),uBake.x);back=texture(tBack,q);back.rgb*=back.rgb*uBake.y*.95*uBake.x;back.a=min(1.,back.a*1.35);back.a=mix(1.,back.a*back.a,uBake.x);}
    for(int i=1;i<3;i++)if(uLampC[i].w<0.){see[i]=1.;vec3 q=uLampP[i]-vP;gBlue*=1.-.92*exp(-dot(q,q)*.045);} // carried about, so nothing was worked out for it
    vec3 c=alb*(uDeepAmb*(.6+.4*n.y)*back.a+back.rgb*mix(1.,back.a,.8))*under(vP);float fill=.10-.08*uBake.x;
    for(int i=0;i<3;i++){vec3 q=uLampP[i]-vP;float r2=dot(q,q);vec3 l=q/sqrt(r2+1e-4);float r=uLampC[i].w,k=(fill+.90*sat(dot(n,l)*.85+.15)*hidden(vP,uLampP[i])*see[i])/(1.+r2/(r*r));c+=alb*uLampC[i].rgb*k;
      if(id>.5&&id<1.5)c+=uLampC[i].rgb*pow(sat(dot(n,normalize(l+V))),36.)*.10*see[i]/(1.+r2/(r*r));
      #ifdef WEAR
      if(wet>.01)c+=uLampC[i].rgb*pow(sat(dot(normalize(mix(g,n,.6)),normalize(l+V))),60.)*.22*wet*see[i]/(1.+r2/(r*r));
      #endif
    }
    if(id>2.5&&id<3.5)c+=vec3(.10,.62,.50)*(.30+.30*n1.x)*(.6+.4*sin(uTime*.35));
    c=mix(uDeepFog.rgb,c,exp(-d*uDeepFog.w));gl_FragColor=vec4(film(c),1.);return; }
  #endif
  // sand lying on ledges and drifted against the foot
  float sd=max(smoothstep(.75,.95,g.y)*smoothstep(.42,.72,n1.x+.35*n2.x),1.-smoothstep(.05,.9+1.6*n1.y,gy+n2.x*.5))*step(id,4.5);
  #ifdef GLYPHS
  sd*=.16+.5*smoothstep(.52,.68,n1.y); // swept by the wind: what sand there is lies in patches
  #endif
  float inA=0.,amb=1.;
  for(int i=0;i<2;i++){vec3 q=abs(vL-uRoomA[i].xyz)-uRoomB[i].xyz;float in1=1.-smoothstep(-.02,.25,max(q.x,max(q.y,q.z)));
    if(uRoomA[i].w>0.&&in1>0.){float dd=length(vL-uDoor[i].xyz);amb=mix(amb,.09+.8/(1.+dd*dd/uDoor[i].w),in1);inA=max(inA,in1);}}
  #ifdef MIXED
  if(damp<1.){float q=1.-damp;alb=mix(alb,vec3(.63,.46,.29),sd*.85*(1.-inA*.6)*q);if(sd*q>.5)n=normalize(mix(n,g,.6));}
  if(damp>0.)
  #endif
  #ifdef MOSS
  { // moss on whatever faces up or away from the sun, damp and darker near the ground, black streaks under every edge
    float wetf=exp(-max(gy,0.)*.16),shy=.5-.5*dot(g.xz,normalize(vec2(.35,.93))),grow1=n1.x*.42+n2.x*.33+n3.y*.25;
    float ms=smoothstep(.50,.68,grow1*.62+.17*smoothstep(.2,.95,g.y)+.26*wetf*(1.-.75*sat(g.y))+.15*shy-.06*smoothstep(20.,60.,gy)+.10*(s1.x<.4?1.:0.));
    alb*=1.-.40*damp*wetf*(.5+.5*n1.y);alb*=mix(1.,.50+.70*stain,step(abs(g.y),.6)*.7*damp);ms*=damp;
    vec3 moss=mix(vec3(.036,.066,.012),vec3(.110,.150,.030),n3.x*.6+n2.y*.4);alb=mix(alb,moss,ms*(1.-inA*.75));n=normalize(mix(n,normalize(g+vec3(n3.z-.5,.2,n3.w-.5)*.9),ms*.6));
    alb=mix(alb,vec3(.42,.43,.33),smoothstep(.70,.80,n2.y*.7+n3.y*.35)*.30*(1.-ms)*(1.-wetf)*damp); // pale rounds of lichen
  }
  #else
  alb=mix(alb,vec3(.63,.46,.29),sd*.85*(1.-inA*.6));if(sd>.5)n=normalize(mix(n,g,.6));
  #endif
  vec3 L=uLight;float nl=sat(dot(n,L)),sh=0.;
  if(nl>0.&&dot(g,L)>-.05){sh=softSand(vP.xz,y);if(sh>0.)sh*=builtShadow(vP,g);}
  vec3 c=alb*uLightCol*nl*sh*.34;
  vec3 am=mix(uAmbSide*vec3(1.05,.97,.88),uAmbUp,sat(n.y*.5+.5)*sat(n.y+.6));
  float occ=(.55+.45*smoothstep(0.,5.,gy))*under(vP);
  c+=alb*am*.36*amb*occ;c+=alb*flash(n)*amb;
  #ifdef MOSS
  c+=alb*mix(vec3(.63,.46,.30),vec3(.20,.26,.10),damp)*uLightCol*max(uLight.y,0.)*.16*sat(.62-.5*n.y)*mix(1.,amb*.5,inA);
  #else
  c+=alb*vec3(.63,.46,.30)*uLightCol*max(uLight.y,0.)*.11*sat(.62-.5*n.y)*mix(1.,amb*.5,inA);
  #endif
  if(id>.5&&id<1.5){vec3 h=normalize(L+V);c+=uLightCol*sh*pow(sat(dot(n,h)),40.)*.10;c+=skyAt(reflect(-V,n))*pow(1.-sat(dot(n,V)),4.)*.16*amb;}
  #ifdef GLYPHS
  if(lit1>.001){c+=mix(vec3(.10,.62,.85),vec3(.75,.92,1.),sat(lit1-.6))*lit1*1.5/uExp;gBlue*=1.-sat(lit1*2.);}
  #endif
  gl_FragColor=vec4(film(air(c,vP)),1.);
}`;

export const depthV = `void main(){vec4 p=vec4(position,1.);
#ifdef USE_INSTANCING
p=instanceMatrix*p;
#endif
gl_Position=projectionMatrix*viewMatrix*modelMatrix*p;}`;
export const depthF = `void main(){gl_FragColor=vec4(1.);}`;

// For each patch of ground: the height below which the sun is hidden by dunes.
export const ceilV = `varying vec2 vU;void main(){vU=uv;gl_Position=vec4(position.xy,0.,1.);}`;
export const ceilF = /* glsl */ `
precision highp float;precision highp int;precision highp sampler2DArray;
#define LV ${LEVELS}
uniform sampler2DArray tH;uniform vec2 uO[LV];uniform vec3 uLight,uLod;uniform int uL;uniform float uHard,uTall;
varying vec2 vU;
float gAt(vec2 rel,int l){
  float s=.25*float(1<<l);vec2 p=rel/s+uO[l];ivec2 i=ivec2(floor(p));vec2 f=p-floor(p);
  float a=texelFetch(tH,ivec3(i&255,l),0).r,b=texelFetch(tH,ivec3((i+ivec2(1,0))&255,l),0).r;
  float c=texelFetch(tH,ivec3((i+ivec2(0,1))&255,l),0).r,d=texelFetch(tH,ivec3((i+1)&255,l),0).r;
  return mix(mix(a,b,f.x),mix(c,d,f.x),f.y);
}
void main(){
  float s=.25*float(1<<uL);
  vec2 t=floor(vU*256.)-uO[uL];t=mod(t+128.,256.)-128.;vec2 p=t*s;
  float lh=length(uLight.xz);vec2 dir=uLight.xz/max(lh,1e-4);float tn=uLight.y/max(lh,1e-4);
  float h=gAt(p,uL),c=-1e4,d=s*1.6;
  for(int i=0;i<46;i++){
    vec2 q=p+dir*d;float r=max(abs(q.x),abs(q.y));
    int l=max(uL,int(ceil(log2(r/28.))));l=max(l,int(floor(log2(d*.05/.25+1e-3))));
    if(l>int(uLod.y)||d*tn>uTall)break;
    c=max(c,gAt(q,l)-d*tn);
    d*=1.0+uHard;d+=s*.5;
  }
  gl_FragColor=vec4(c,0.,0.,1.);
}`;

// One triangle over the whole screen, a safe step inside the far limit. As a box right at the limit it lost
// whole faces, and left black squares, on chips that round the other way.
export const skyV = `varying vec3 vD;void main(){vD=vec3(position.x/projectionMatrix[0][0],position.y/projectionMatrix[1][1],-1.)*mat3(viewMatrix);gl_Position=vec4(position.xy,.999998,1.);}`;
export const skyF = /* glsl */ `
${FRAG}
uniform sampler2D tMilky;uniform mat3 uTurn;uniform vec3 uMoon;uniform float uMoonB,uEcl,uAur,uHalo;
varying vec3 vD;
void main(){
  vec3 v=normalize(vD);if(uUnder.x>0.){gl_FragColor=vec4(film(waterCol(v)),1.);return;}gBlue=.18;
  vec3 c=skyAt(vec3(v.x,max(v.y,0.),v.z));
  float cs=dot(v,uSun);
  c+=uSunDisc*(1.-uEcl)*(smoothstep(.99994,.99997,cs)*220.+pow(sat(cs),2200.)*9.*(1.-.6*uDusk)+pow(sat(cs),240.)*1.1*(1.-.55*uDusk))*mix(vec3(1.),vec3(1.25,.70,.34),uDusk);
  // the river of stars
  vec3 s=uTurn*v;vec2 e=vec2(atan(s.z,s.x)/6.2831853+.5,acos(clamp(s.y,-1.,1.))/3.14159265);
  vec3 mw=textureLod(tMilky,e,0.).rgb;
  c+=pow(mw,vec3(2.5))*vec3(.92,.96,1.12)*.20*(1.-.45*uMoonB*smoothstep(-.05,.3,uMoon.y))*uNight*smoothstep(-.02,.20,v.y);
  // the moon, lit from where the sun is
  float cm=dot(v,uMoon);
  if(cm>.9993&&uNight>0.){
    vec3 x=normalize(cross(vec3(0.,1.,0.),uMoon)),y=cross(uMoon,x);const float R=.034;
    vec2 q=vec2(dot(v,x),dot(v,y))/R;float r2=dot(q,q);
    if(r2<1.){vec3 n=x*q.x+y*q.y-uMoon*sqrt(1.-r2);vec4 k=texture(tM,vec3(q*.23+.31,3.)),k2=texture(tM,vec3(q*.61+.12,3.));n=normalize(n-x*(k.z-.5)*.55-y*(k.w-.5)*.55-x*(k2.z-.5)*.35-y*(k2.w-.5)*.35);float li=sat(dot(n,uSun)*1.5)+.012;
      float m=smoothstep(.30,.68,texture2D(tN,q*.10+.4).x*.7+texture2D(tN,q*.33).x*.3)*.85+.15*k.y;
      float a=smoothstep(1.,.95,r2);c=mix(c,c*.35+vec3(1.,.95,.86)*mix(.30,.075,uMoonB)*li*(.26+1.05*m),a*uNight);}
  }
  c+=vec3(.6,.74,1.)*.012*pow(sat(cm),420.)*uMoonB*uNight+vec3(.42,.60,1.)*.0045*pow(sat(cm),26.)*uMoonB*uNight;
  if(uHalo>0.&&cs>0.){float a=acos(clamp(cs,-1.,1.));c+=uSunDisc*uHalo*(.34*exp(-pow((a-.384)/.014,2.))+.10*exp(-pow((a-.41)/.05,2.)))*vec3(1.1,1.,.92)*step(.0,v.y);}
  // the sun put out, and a broken ring where it was
  if(uEcl>0.&&cs>.9){vec3 x=normalize(cross(vec3(0.,1.,0.),uSun)),y=cross(uSun,x);vec2 q=vec2(dot(v,x),dot(v,y));float r=length(q);
    float gap=smoothstep(.10,.34,abs(atan(q.x,-q.y)));float ray=textureLod(tN,vec2(atan(q.y,q.x)/6.2831853*3.,.3+uTime*.002),0.).x;
    c+=uEcl*vec3(1.,.93,.82)*(gap*(2.6*exp(-pow((r-.034)/.0028,2.))+.55*exp(-max(r-.034,0.)*(26.+60.*ray))*step(.034,r)));c*=1.-uEcl*smoothstep(.0325,.0315,r);}
  if(uAur>0.&&v.y>.03){float az=atan(v.z,v.x)/6.2831853;vec3 au=vec3(0.);
    for(int i=0;i<3;i++){float f=float(i),w0=textureLod(tN,vec2(az*(2.+f)+f*.31,uTime*.0016+f*.2),0.).x,base=.10+.16*f+.30*(w0-.5);
      float k=v.y-base,cur=smoothstep(0.,.03,k)*exp(-max(k,0.)*(6.-f))*(.35+.9*textureLod(tN,vec2(az*24.+w0*2.,uTime*.006),0.).x)*smoothstep(.35,.6,textureLod(tN,vec2(az*3.+f*.4,.7+uTime*.002),0.).x);
      au+=cur*mix(vec3(.12,1.,.52),vec3(.62,.22,.95),smoothstep(.0,.35,k));}
    c+=au*.085*uAur*uNight;}
  // clouds: thin and high on most days, a lid when a storm is coming
  if(uCloud>0.&&v.y>.0){
    vec2 q=v.xz/(v.y+.07)*.16+uWind*uTime*.0011;float hi=1.-uStormy;
    vec2 qs=mix(q,vec2(dot(q,vec2(.81,.58))*.45,dot(q,vec2(-.58,.81))*2.2),hi);
    float m=texture2D(tN,qs).x*.52+texture2D(tN,qs*2.7+.3).x*.29+texture2D(tN,qs*7.1+.6).x*.19;
    float m2=texture2D(tN,qs+normalize(uLight.xz)*.02).x*.52+texture2D(tN,(qs+normalize(uLight.xz)*.02)*2.7+.3).x*.29+texture2D(tN,qs*7.1+.6).x*.19;
    float den=smoothstep(.72-.62*uCloud,1.02-.42*uCloud,m)*smoothstep(.0,.10,v.y)*mix(.62,1.,uStormy);den=mix(den,1.,uStormy*(.86+.14*smoothstep(0.,.2,v.y)));
    vec3 cl=uAmbUp*1.15+uLightCol*(.045+.09*pow(sat(cs*.5+.5),6.))*max(1.+(m-m2)*9.,.15);
    cl=mix(cl,vec3(dot(cl,vec3(.3,.55,.15)))*vec3(.96,.90,.83)*(.26+.42*smoothstep(.72,.34,m)+.25*(1.-smoothstep(0.,.16,v.y))),uStormy);
    float near1=pow(sat(dot(normalize(vec3(uFlash.x,.18,uFlash.z)),v)),7.);cl+=uFlashCol*uFlash.w*(near1*.40+.02)*(.4+m);
    c=mix(c,cl,den);}
  // heaped clouds, lit from the side the sun is on, in the same places as the shadows they throw
  if(uCover.x>0.&&v.y>.012){
    float H=uCover.y-uCam.y;vec2 w=uCam.xz+v.xz/v.y*H;float den=cloudAt(w),edge=smoothstep(.012,.11,v.y);
    if(den*edge>.003){vec2 l=normalize(uLight.xz+1e-4);float up=cloudAt(w+l*260.)*.6+cloudAt(w+l*620.)*.4,fine=textureLod(tN,w/900.+uCover.zw*3.,0.).x;
      float lit=sat(1.05-.80*up+.35*(fine-.5)),thin=1.-smoothstep(.25,.95,den),to=pow(sat(cs*.5+.5),8.);
      vec3 cl=vec3(.90,.92,.96)*(uAmbUp*.50+uAmbSide*.20+uLightCol*(.050+.155*lit+to*(.06+.42*thin)));float far=v.y>.0?H/v.y:0.;cl=mix(cl,skyAt(normalize(vec3(v.x,.015,v.z))),1.-exp(-far/26000.));
      c=mix(c,cl,sat(den*1.25+.10*(fine-.5)*den)*edge);}
  }
  float g=1.-exp(-uStorm*(v.y>0.?240./(v.y*3.+.10):2400.));
  c=mix(c,uDustCol,g);c=wallOf(c,v,3e4);
  gl_FragColor=vec4(film(c),1.);
}`;

export const starV = /* glsl */ `
attribute vec4 aC;uniform mat3 uBack;uniform vec3 uMoon;uniform float uPx,uNight,uTime,uStorm,uGone,uVeil;varying vec4 vC;
void main(){
  vec3 d=uBack*position;vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*d,1.);gl_Position=p.xyww;gl_Position.z=p.w*.999996;
  float tw=1.+.35*sin(uTime*(3.+7.*fract(aC.a*91.))+aC.a*700.)*smoothstep(.5,.05,d.y);
  // later on, there are fewer of them than there were
  float gone=step(uGone,fract(aC.a*517.3+aC.r));
  float b=(aC.a*.9+.12)*uNight*smoothstep(.0,.16,d.y)*tw*exp(-uStorm*400.)*gone*(1.-uVeil)*step(dot(d,uMoon),.99943);
  gl_PointSize=uPx*(1.15+3.4*aC.a*aC.a);vC=vec4(aC.rgb,b);
}`;
export const starF = `varying vec4 vC;void main(){vec2 p=gl_PointCoord-.5;float a=exp(-dot(p,p)*14.)-.03;gl_FragColor=vec4(vC.rgb*vC.a*max(a,0.)*1.9,1.);}`;

// The river of stars, painted once.
export const milkyF = /* glsl */ `
precision highp float;uniform vec3 uPole;varying vec2 vU;
float h3(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fb(vec3 p){float a=0.,w=.5;for(int i=0;i<6;i++){a+=n3(p)*w;p=p*2.03+7.1;w*=.52;}return a;}
void main(){
  float a=(vU.x-.5)*6.2831853,t=vU.y*3.14159265;vec3 d=vec3(cos(a)*sin(t),cos(t),sin(a)*sin(t));
  float l=dot(d,uPole)+(fb(d*2.2)-.5)*.16;
  vec3 c0=normalize(cross(uPole,vec3(.2,1.,.1)));float core=pow(clamp(dot(d,c0)*.5+.5,0.,1.),3.);
  float band=exp(-l*l*(26.-12.*core)),dust=smoothstep(.42,.68,fb(d*5.+3.))*exp(-pow(l+.02,2.)*130.);
  float cl=fb(d*7.);
  float b=band*(.28+.62*core)*(.45+1.1*cl)*(1.-.85*dust);
  b+=.05*smoothstep(.45,.75,fb(d*3.+9.));
  float st=pow(h3(floor(d*420.)),90.)*(.25+band);
  vec3 c=mix(vec3(.55,.68,1.),vec3(1.,.82,.66),core*.7+.3*cl)*b+st*.6;
  gl_FragColor=vec4(sqrt(clamp(c,0.,1.)),1.);
}`;

// Whoever is walking: cloth, wrappings, leather and skin. Cloth lets a low sun through a little.
export const figF = /* glsl */ `
${FRAG}
varying vec3 vP,vN,vL;varying vec4 vF;flat varying vec4 vM;
uniform float uShade;uniform vec3 uCloth,uDust;
#ifdef DEEP
uniform vec3 uDeepAmb,uLampP[3];uniform vec4 uDeepFog,uLampC[3];precision highp sampler3D;uniform sampler3D tLit,tBack;uniform vec3 uBakeAt,uBakeSize,uBake;
#endif
void main(){
  float d=length(vP),id=vM.x;vec3 V=-vP/d,n=normalize(vN);if(dot(n,V)<0.)n=-n;vec3 g=n;
  vec2 uv=vF.xy;vec4 n1=texture2D(tN,uv*1.3+vM.z),n2=texture2D(tN,uv*5.+vM.z*3.);
  vec3 alb=id<.5?uCloth:id<1.5?vec3(.36,.285,.20):id<2.5?vec3(.30,.245,.185):id<3.5?vec3(.095,.060,.040):vec3(.27,.155,.095);
  alb*=.72+.56*n1.x;alb*=.86+.28*n2.y;
  float hem=smoothstep(.75,.0,vL.y);alb=mix(alb,uDust,hem*(.30+.35*n1.y)*step(id,3.5)); // sand, or mud, gets into everything low down
  if(id>1.5&&id<2.5){float b=fract(uv.y*13.+uv.x*1.6);alb*=.62+.38*smoothstep(0.,.22,b);}
  float weave=(1.-smoothstep(2.,7.,d))*step(id,2.5);alb*=1.+weave*.10*(sin(uv.x*900.)*sin(uv.y*900.));
  vec3 t=normalize(cross(vec3(0.,1.,.01),g)),b=cross(g,t);n=normalize(n+(t*(n1.z-.5)+b*(n1.w-.5))*.9+(t*(n2.z-.5)+b*(n2.w-.5))*.35);
  float cloth=step(id,1.5);
  #ifdef DEEP
  vec4 see=vec4(1.),back=vec4(0.);if(uBake.x>0.){vec3 q=(vP-uBakeAt)/uBakeSize;see=mix(see,texture(tLit,q),uBake.x);back=texture(tBack,q);back.rgb*=back.rgb*uBake.y*.7*uBake.x;}for(int i=1;i<3;i++)if(uLampC[i].w<0.){see[i]=1.;vec3 q=uLampP[i]-vP;gBlue*=1.-.92*exp(-dot(q,q)*.045);}
  vec3 c=alb*(uDeepAmb*(.7+.3*n.y)+back.rgb);
  for(int i=0;i<3;i++){vec3 q=uLampP[i]-vP;float r2=dot(q,q);vec3 l=q/sqrt(r2+1e-4);float r=uLampC[i].w;c+=alb*uLampC[i].rgb*(.08+.92*sat(dot(n,l))+cloth*.10*sat(-dot(n,l)))*see[i]/(1.+r2/(r*r));}
  c=mix(uDeepFog.rgb,c,exp(-d*uDeepFog.w));gl_FragColor=vec4(film(c),1.);
  #else
  vec3 L=uLight;float nl=dot(n,L),sh=softSand(vP.xz,vP.y+uCam.y);if(sh>0.)sh*=builtShadow(vP,g);
  vec3 c=alb*uLightCol*sh*(sat(nl)*.34+cloth*sat(-nl)*.055);
  c+=uLightCol*sh*alb*pow(1.-sat(dot(n,V)),3.)*sat(dot(-V,L)*.5+.5)*.20;
  vec3 am=mix(uAmbSide*vec3(1.05,.97,.88),uAmbUp,sat(n.y*.5+.5));
  c+=alb*am*.36*uShade*(.62+.38*smoothstep(0.,1.1,vL.y));c+=alb*flash(n)*uShade;
  c+=alb*vec3(.63,.46,.30)*uLightCol*max(uLight.y,0.)*.12*sat(.6-.5*n.y)*uShade;
  gl_FragColor=vec4(film(air(c,vP)),1.);
  #endif
}`;
export const footV = /* glsl */ `
${COMMON}
attribute vec4 aAt;attribute vec4 aHow; // place | heading, side, age, bare
uniform vec3 uFootO;uniform vec2 uFootS;varying vec2 vQ;varying float vA,vB;varying vec3 vP,vT;
void main(){
  vec2 q=position.xz;float c=cos(aHow.x),s=sin(aHow.x);vec2 o=vec2(c*q.x*uFootS.x+s*q.y*uFootS.y,-s*q.x*uFootS.x+c*q.y*uFootS.y);
  vec3 p=aAt.xyz+uFootO;vec2 r=p.xz+o;float d=length(p);
  float l=d<60.?groundAt(r,0)-uCam.y:p.y;
  vP=vec3(r.x,l+.012,r.y);vQ=vec2(q.x*aHow.y,q.y);vA=aHow.z;vB=aHow.w;vT=vec3(c,0.,-s);
  vec4 mv=viewMatrix*vec4(vP,1.);mv.xyz*=1.-.004-.00002*d;gl_Position=projectionMatrix*mv;
}`;
export const footF = /* glsl */ `
${FRAG}
varying vec2 vQ;varying float vA,vB;varying vec3 vP,vT;
float shape(vec2 p){
  float a=length((p-vec2(.06,.36))*vec2(1.5,1.35)),b=length((p-vec2(-.02,-.52))*vec2(1.85,1.9)),m=length((p-vec2(.1,-.1))*vec2(2.3,1.1));
  float d=min(min(a,b),m)-.55;
  if(vB>.5){for(int i=0;i<5;i++){float f=float(i);d=min(d,(length(p-vec2(-.36+.19*f,.86-.05*f*f*.6))-.10+.008*f)*1.6);}d+=.1;}
  return smoothstep(.12,-.16,d);
}
void main(){
  float e=.06,h=shape(vQ);vec2 g=vec2(shape(vQ+vec2(e,0.))-h,shape(vQ+vec2(0.,e))-h)/e;
  vec3 z=vec3(-vT.z,0.,vT.x);
  vec3 n=normalize(vec3(0.,1.,0.)+(vT*g.x+z*g.y)*.34*vA);
  float L=dot(n,uLight)-uLight.y,sh=softSand(vP.xz,vP.y+uCam.y);
  float k=clamp(L*1.25*sh-h*.13*vA,-.42,.4)*min(1.,vA*1.4);
  float a=abs(k)*exp(-length(vP)*uHaze*2.)*exp(-length(vP)*uStorm);
  gl_FragColor=vec4(k>0.?film(uLightCol*vec3(.3,.21,.14)*.5):vec3(.05,.03,.02)*(1.-uNight*.8),a*.75);
}`;

export const dustV = /* glsl */ `
${COMMON}
attribute vec4 aR;uniform float uDust;uniform vec2 uDrift;varying float vA;varying vec3 vP;
void main(){
  const float B=26.;vec3 p=aR.xyz*vec3(B*2.,1.,B*2.);
  p.xz+=uDrift*(.7+.6*aR.w);p.xz=mod(p.xz,B*2.)-B;
  float lift=aR.y*aR.y*(1.2+7.*uStorm*30.);
  float g=groundAt(p.xz,0);p.y=max(g,uCam.y-6.)+.05+lift-uCam.y;
  if(uStorm>.004)p.y=mix(p.y,(aR.y-.5)*14.,.6);
  vec3 w=vec3(normalize(uWind).x,0.,normalize(uWind).y),v=normalize(p),s=normalize(cross(v,w));
  p+=w*position.x*(.03+.30*uGust)+s*position.y*(.0025+.0009*length(p));
  vP=p;vA=uDust*(1.-smoothstep(B*.6,B,length(p.xz)))*smoothstep(.4,2.,length(p));
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`;
export const dustF = /* glsl */ `
${FRAG}
varying float vA;varying vec3 vP;
void main(){float sh=.35+.65*softSand(vP.xz,vP.y+uCam.y);gl_FragColor=vec4(film(vec3(.7,.5,.32)*(uLightCol*sh*.2+uAmbUp*.4)),vA*.34);}`;

// Sand smoking off the crests, and dust running low.
export const plumeV = /* glsl */ `
${COMMON}
attribute vec4 aAt,aHow;uniform vec3 uFrom;varying vec2 vQ;varying vec3 vP;varying vec4 vH; // place, size | age, seed, height, strength
void main(){
  vec3 c=aAt.xyz+uFrom,v=normalize(c),r=normalize(vec3(-v.z,0.,v.x));vec2 w=normalize(uWind);float al=dot(r.xz,w);
  float wd=aAt.w*mix(.45,1.,abs(al)),h=aHow.z;vQ=position.xy;vH=vec4(aHow.xy,al,aHow.w);
  vP=c+r*position.x*wd+vec3(0.,position.y*h,0.);gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);
}`;
export const plumeF = /* glsl */ `
${FRAG}
varying vec2 vQ;varying vec3 vP;varying vec4 vH;
void main(){
  vec2 q=vQ;q.x*=vH.z<0.?-1.:1.;
  float n=texture2D(tN,vec2(q.x*.21-uTime*.16+vH.y*7.,q.y*.17+vH.y*3.)).x,m=texture2D(tN,vec2(q.x*.7-uTime*.5+vH.y,q.y*.55+vH.y*5.)).x;
  float e=smoothstep(1.,.25,length(q*vec2(1.,1.15))+(n-.5)*.9),a=e*smoothstep(.30,.78,n*.6+m*.5)*sin(3.14159*vH.x)*vH.w;
  float d=length(vP),gy=vP.y+uCam.y-groundAt(vP.xz,int(lodAt(vP.xz)));a*=smoothstep(-.1,.9,gy)*smoothstep(2.,11.,d);
  if(a<.004)discard;
  float sh=softSand(vP.xz,vP.y+uCam.y),to=pow(sat(dot(vP/d,uLight)),5.);
  vec3 c=vec3(.72,.53,.34)*(uLightCol*sh*(.13+.16*max(uLight.y,.1)+.30*to)+uAmbUp*.42)+flash(vec3(0.,1.,0.))*.10;
  gl_FragColor=vec4(film(air(c,vP)),a*.72);
}`;

// A turning column of sand, from a dust devil to a tornado.
export const twistV = /* glsl */ `
${COMMON}
varying vec3 vP;void main(){vec4 p=modelMatrix*vec4(position,1.);vP=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}`;
export const twistF = /* glsl */ `
${FRAG}
varying vec3 vP;uniform vec3 uFoot;uniform vec4 uTw; // radius, height, strength, seed
vec2 axis(float y){float k=y/uTw.y;return uTw.x*k*vec2(sin(y*.9/uTw.x*.16+uTime*.7+uTw.w)*1.3+sin(uTime*.23+uTw.w)*2.2*k,cos(y*.13/uTw.x+uTime*.5)*1.3);}
void main(){
  vec3 rd=normalize(vP);float t0=length(vP),R=uTw.x*(4.3+7.*sat((vP.y-uFoot.y)/uTw.y));
  vec2 o=-uFoot.xz,dxz=rd.xz;float a=dot(dxz,dxz),b=dot(o,dxz),disc=b*b-a*(dot(o,o)-R*R);
  float t1=(-b+sqrt(max(disc,0.)))/a;t1=min(t1,t0+R*2.4);float dt=(t1-t0)/22.,al=0.;vec3 col=vec3(0.);
  float j=hash12(gl_FragCoord.xy+fract(uTime));
  for(int i=0;i<22;i++){
    vec3 p=rd*(t0+dt*(float(i)+j))-uFoot;if(p.y<-3.||p.y>uTw.y)continue;
    vec2 q=p.xz-axis(max(p.y,0.));float k=max(p.y,0.)/uTw.y,r=length(q),an=atan(q.y,q.x)/6.2831853;
    float f=uTw.x*(.34+1.3*k+5.6*pow(k,2.4)*smoothstep(90.,320.,uTw.y)),sk=uTw.x*3.1*exp(-max(p.y,0.)/(uTw.x*.8));
    float tw=an*2.+uTime*(.9+.9/(.5+k*3.))*.55-p.y/uTw.x*.10;
    float n=textureLod(tN,vec2(tw,p.y/uTw.x*.07-uTime*.05+uTw.w),2.).x*.65+textureLod(tN,vec2(tw*3.,p.y/uTw.x*.13-uTime*.12),3.).x*.35;
    float g=exp(-pow((r-f*.72)/(f*.34+.2),2.))+.45*smoothstep(f,f*.4,r);
    float s=smoothstep(f+sk,f*.5,r)*exp(-max(p.y,0.)/(uTw.x*.95));
    float den=(g*smoothstep(.22,.62,n)*(1.-smoothstep(mix(.25,.82,smoothstep(90.,320.,uTw.y)),1.,k))*1.5+s*smoothstep(.30,.70,n)*1.7)*uTw.z;
    float x=1.-exp(-den*dt/uTw.x*2.3);
    vec3 nn=normalize(vec3(q.x,.2*uTw.x,q.y));
    vec3 c=mix(vec3(.60,.43,.27),vec3(.24,.18,.125),uStormy)*(uLightCol*(.05+.24*sat(dot(nn,uLight)*.6+.4))+uAmbUp*.42*(.55+.6*n))+flash(nn)*.4;
    col+=(1.-al)*x*c;al+=(1.-al)*x;if(al>.97)break;
  }
  if(al<.006)discard;
  gl_FragColor=vec4(film(air(col/al,vP)),al);
}`;

export const boltV = `attribute float aU;attribute float aB;varying float vU,vB;void main(){vU=aU;vB=aB;gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.);}`;
export const boltF = `varying float vU,vB;uniform float uB;void main(){float a=1.-abs(vU);gl_FragColor=vec4((vec3(1.)*smoothstep(.80,.93,a)+vec3(.35,.45,1.)*a*a*a*.55)*uB*vB,1.);}`;

// A shooting star: a thread of light between two places in the sky.
export const meteorV = /* glsl */ `
uniform vec3 uA,uB;uniform float uAge,uPx;varying vec2 vQ;
void main(){
  float head=min(1.,uAge*1.5),tail=max(0.,head-.42);vec3 d=normalize(mix(uA,uB,mix(tail,head,position.x)));
  vec4 a=projectionMatrix*vec4(mat3(viewMatrix)*normalize(uA),1.),b=projectionMatrix*vec4(mat3(viewMatrix)*normalize(uB),1.);
  vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*d,1.);vec2 s=normalize(b.xy/b.w-a.xy/a.w+1e-5);
  p.xy+=vec2(-s.y,s.x)*position.y*uPx*p.w;gl_Position=p.xyww;gl_Position.z=p.w*.999996;if(a.w<=0.||b.w<=0.)gl_Position=vec4(2.,2.,2.,1.);
  vQ=position.xy;
}`;
export const meteorF = `varying vec2 vQ;uniform float uAge,uGlow;void main(){float a=(1.-abs(vQ.y))*pow(vQ.x,2.2)*smoothstep(1.,.62,uAge)*uGlow;gl_FragColor=vec4(mix(vec3(.55,.75,1.),vec3(1.,.97,.9),vQ.x)*a,1.);}`;
