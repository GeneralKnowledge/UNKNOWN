// Everything the graphics card draws with.
import { LEVELS } from './clip.js';

export const COMMON = /* glsl */`
precision highp float; precision highp int; precision highp sampler2DArray; precision highp sampler2DShadow;
#define LV ${LEVELS}
uniform sampler2DArray tH, tA, tC;
uniform sampler2D tSky, tN;
uniform sampler2DShadow tS0, tS1, tS2;
uniform mat4 uSM[3]; uniform vec3 uSO[3]; uniform vec3 uSR;
uniform vec2 uO[LV]; uniform vec2 uCamMod;
uniform vec3 uCam, uSun, uLight, uLightCol, uAmbUp, uAmbSide, uDustCol, uSunDisc;
uniform float uExp, uHaze, uStorm, uTime, uNight, uFrost, uHeat, uGust;
uniform vec2 uWind;
float sat(float x){return clamp(x,0.,1.);}
float hash12(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float hash11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
vec3 cuv(vec2 rel,int l){float s=.25*float(1<<l);return vec3((rel/s+uO[l]+.5)/256.,float(l));}
float groundAt(vec2 rel,int l){
  float s=.25*float(1<<l);vec2 p=rel/s+uO[l];ivec2 i=ivec2(floor(p));vec2 f=p-floor(p);
  float a=texelFetch(tH,ivec3(i&255,l),0).r,b=texelFetch(tH,ivec3((i+ivec2(1,0))&255,l),0).r;
  float c=texelFetch(tH,ivec3((i+ivec2(0,1))&255,l),0).r,d=texelFetch(tH,ivec3((i+1)&255,l),0).r;
  return mix(mix(a,b,f.x),mix(c,d,f.x),f.y);
}
float lodAt(vec2 rel){return clamp(log2(max(abs(rel.x),abs(rel.y))/13.),0.,float(LV-1));}
vec4 clipTex(sampler2DArray t,vec2 rel){
  float l=lodAt(rel);int a=int(l);int b=min(a+1,LV-1);float f=smoothstep(.45,1.,fract(l));
  return mix(texture(t,cuv(rel,a)),texture(t,cuv(rel,b)),f);
}
float softSand(vec2 rel,float y){float s=.25*exp2(lodAt(rel));float c=clipTex(tC,rel).r;return smoothstep(-.10-.30*s,.06+.05*s,y-c);}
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
  float az=acos(clamp(dot(s,h),-1.,1.))/3.14159265,el=asin(clamp(d.y,0.,1.))/1.5707963;
  vec2 u=vec2(pow(az,1./1.5),sqrt(el));
  return texture2D(tSky,(u*39.+.5)/40.).rgb;
}
vec3 air(vec3 col,vec3 p){
  float d=length(p);vec3 v=p/max(d,1e-4);
  float low=exp(-max(p.y,0.)*.004);
  float f=1.-exp(-pow(d*uHaze,1.25)*mix(.55,1.,low));
  vec3 a=skyAt(normalize(vec3(v.x,max(v.y,.012),v.z)));
  a=mix(a,uDustCol,.12);
  col=mix(col,a,f);
  float g=1.-exp(-d*uStorm*(1.+.35*sin(p.x*.03+uTime*.9)*sin(p.z*.021-uTime*.6)));
  return mix(col,uDustCol,g);
}
`;
const FRAG = COMMON + /* glsl */`
vec3 film(vec3 c){
  c=max(c*uExp,0.);
  float l=dot(c,vec3(.25,.65,.1));
  c=mix(c,vec3(l),.25*smoothstep(1.5,8.,l));
  c=mix(c,vec3(.72,.92,1.35)*dot(c,vec3(.25,.55,.2)),uNight*.62);
  c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14);
  c=pow(clamp(c,0.,1.),vec3(1./2.2));
  return c+(hash12(gl_FragCoord.xy+fract(uTime)*61.)-.5)/200.;
}
`;
const heat = `gl_Position.x+=gl_Position.w*uHeat*.0011*smoothstep(250.,1800.,-mv.z)*sin(gl_Position.y/gl_Position.w*260.+uTime*5.)*smoothstep(.12,.0,abs(gl_Position.y/gl_Position.w-uHorizon));`;

export const sandV = /* glsl */`
${COMMON}
uniform float uHorizon;
attribute vec4 aBlock; // where the block's corner is, its size, its level
varying vec3 vP;
void main(){
  int l=int(aBlock.w);float s=.25*float(1<<l);
  vec2 g=position.xz*16.,q=aBlock.xy+position.xz*aBlock.z;
  // Far from the walker, points slide on to the coarser grid so the seams close.
  float c=max(abs(q.x),abs(q.y)),m=l==LV-1?0.:smoothstep(81.,94.,c/s);
  vec2 odd=mod(g,2.);
  q-=odd*(aBlock.z/16.)*m;
  float h=groundAt(q,l);
  if(m>0.)h=mix(h,groundAt(q,min(l+1,LV-1)),m);
  vP=vec3(q.x,h-uCam.y,q.y);
  vec4 mv=viewMatrix*vec4(vP,1.);gl_Position=projectionMatrix*mv;
  ${heat}
}`;

export const sandF = /* glsl */`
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
  vec3 sand=mix(vec3(.62,.385,.205),vec3(.67,.47,.29),smoothstep(.45,.05,hue));
  sand=mix(sand,vec3(.56,.25,.115),smoothstep(.5,.95,hue));
  sand*=.90+.2*n1.x;
  float slip=smoothstep(.48,.60,length(a.xy)/max(n.y,.1));
  // wind ripples, dying out with distance before they can shimmer
  float r1f=(1.-smoothstep(9.,30.,d))*(1.-slip)*(1.-rock),r2f=(1.-smoothstep(60.,240.,d))*(1.-slip)*(1.-rock);
  const float K=6.2831853/512.;
  float ph=dot(w,vec2(2970.,2110.))*K+n1.y*26.+n2.y*6.;
  float ph2=dot(w,vec2(281.,163.))*K+n1.z*16.;
  float c1=cos(ph),c2=cos(ph2);
  vec2 rd=normalize(vec2(.815,.579));
  float calm=.45+.9*n1.w;
  vec2 bump=rd*(c1+.35*cos(ph*2.+.6))*.17*r1f*calm+rd*c2*.075*r2f*calm;
  bump+=(n3.zw-.5)*.22*(1.-smoothstep(4.,16.,d));
  bump+=(n2.zw-.5)*slip*.16*(1.-smoothstep(20.,90.,d));
  // stone: layered, broken, darker
  vec3 stone=mix(vec3(.36,.25,.18),vec3(.50,.36,.26),n1.x);
  float strat=texture2D(tN,vec2((vP.y+uCam.y)/7.+n1.y*.15,.37)).x;
  stone*=.72+.55*strat;stone=mix(stone,stone*vec3(1.1,.72,.52),smoothstep(.5,.9,hue));
  stone*=.8+.4*n2.x;
  bump+=rock*((n1.zw-.5)*1.1*(1.-smoothstep(300.,1200.,d))+(n2.zw-.5)*.9*(1.-smoothstep(40.,160.,d)));
  float cover=smoothstep(.35,.75,rock+(n2.x-.5)*.6+(1.-n.y)*.5-.1);
  n=normalize(n+vec3(bump.x,0.,bump.y));
  vec3 alb=mix(sand,stone,cover);
  alb=mix(alb,alb*.93,sat(-sin(ph)*r1f)*(1.-cover));
  // frost before dawn
  alb=mix(alb,vec3(.72,.80,.90),uFrost*(1.-slip)*(.25+.5*n2.x)*smoothstep(.86,.99,n.y)*.7);
  float y=vP.y+uCam.y;
  vec3 L=uLight;float nl=dot(n,L);
  float sh=softSand(rel,y);
  if(sh>0.)sh*=builtShadow(vP,vec3(a.x,n.y,a.y));
  // grains scatter light back and round: flatter than paint, brighter against the sun
  float nv=max(dot(n,V),.0);
  float dif=sat(nl);dif=mix(dif,sat((nl+.12)/1.12),.35);
  float graze=pow(1.-nv,4.)*sat(dot(-V,L)*.5+.5);
  vec3 c=alb*uLightCol*sh*(dif*.34+graze*sat(nl*4.)*.06);
  vec3 amb=mix(uAmbSide,uAmbUp,sat(n.y*.5+.5*n.y*n.y));
  c+=alb*amb*.30;
  c+=alb*alb*uLightCol*max(uLight.y,.04)*.10*(1.-.4*n.y);      // light coming up off other sand
  // grains that catch the light
  if(d<14.){float gl=hash12(floor(w*140.));vec3 h=normalize(L+V);
    float s=step(.9988,gl)*pow(sat(dot(n,h)+.12*hash11(gl*913.)),24.)*(1.-smoothstep(5.,14.,d));c+=uLightCol*s*sh*.35*(1.-cover)*(1.-uNight);}
  // sand running over the ground when the wind is up
  vec2 wd=normalize(uWind),q=vec2(dot(w,wd),dot(w,vec2(-wd.y,wd.x)));
  float st=texture2D(tN,vec2(q.x/64.-uTime*.17,q.y/6.+.35*n1.y)).x*texture2D(tN,vec2(q.x/23.-uTime*.36,q.y/2.7)).x;
  st=smoothstep(.27,.62,st)*uGust*smoothstep(3.,14.,d)*(1.-smoothstep(120.,420.,d))*(1.-slip);
  c=mix(c,sand*(uLightCol*sh*.24*max(L.y,.15)+uAmbUp*.42),st*.55);
  gl_FragColor=vec4(film(air(c,vP)),1.);
}`;

export const builtV = /* glsl */`
${COMMON}
uniform float uHorizon;
attribute vec4 aFace,aMat; // across, up, half width, height | stuff, course, seed, carving
varying vec3 vP,vN,vL;varying vec4 vF;flat varying vec4 vM;
void main(){
  vec4 wp=modelMatrix*vec4(position,1.);vP=wp.xyz;vL=position;vN=mat3(modelMatrix)*normal;vF=aFace;vM=aMat;
  vec4 mv=viewMatrix*wp;gl_Position=projectionMatrix*mv;
  ${heat}
}`;

export const builtF = /* glsl */`
${FRAG}
uniform vec4 uRoomA[2],uRoomB[2],uDoor[2]; uniform float uSeen,uCarve;
varying vec3 vP,vN,vL;varying vec4 vF;flat varying vec4 vM;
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
}
void main(){
  float d=length(vP);vec3 V=-vP/d,n=normalize(vN),g=n;
  if(uSeen<1.&&hash12(gl_FragCoord.xy+.5)>uSeen)discard;
  float id=vM.x;
  if(id>1.5&&id<2.5){gl_FragColor=vec4(film(air(vec3(.0004),vP*.6)),1.);return;}
  vec3 t=normalize(abs(g.y)>.9?vec3(1.,0.,0.):cross(vec3(0.,1.,0.),g)),b=cross(g,t);
  vec2 uv=vF.xy;float fw=max(length(fwidth(uv)),1e-4);
  vec4 n1=texture2D(tN,uv/31.+vM.z*7.),n2=texture2D(tN,uv/5.3+vM.z*3.),n3=texture2D(tN,uv/1.1);
  float stain=texture2D(tN,vec2((vL.x-vL.z)/19.,vL.y/130.)).x,layer=texture2D(tN,vec2(vL.y/23.+vM.z*.2,.13)).x;
  vec3 pale=mix(vec3(.47,.335,.215),vec3(.58,.44,.30),n1.x),dark=mix(vec3(.105,.098,.10),vec3(.17,.155,.15),n1.x),green=mix(vec3(.16,.33,.28),vec3(.30,.42,.33),n1.x);
  vec3 alb=id<.5?pale:id<1.5?dark:id<3.5?green:mix(vec3(.44,.29,.19),vec3(.56,.40,.27),n1.x)*(.65+.6*layer);
  vec2 bump=(n1.zw-.5)*.35*(1.-smoothstep(300.,900.,d))+(n2.zw-.5)*.42*(1.-smoothstep(50.,170.,d))+(n3.zw-.5)*.25*(1.-smoothstep(8.,30.,d));
  if(id>3.5)bump*=2.2;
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
  // worn edges
  vec2 ed=vec2(vF.z-abs(uv.x),min(uv.y,vF.w-uv.y));float ew=.05+.16*n2.x;
  float ex=1.-smoothstep(0.,ew,ed.x),ey=1.-smoothstep(0.,ew,ed.y),ek=1.-smoothstep(.05,.4,fw);
  bump+=vec2(sign(uv.x)*ex,(uv.y<vF.w*.5?-1.:1.)*ey)*.5*ek;alb*=1.+.18*max(ex,ey)*ek;
  if(abs(g.y)<.7&&id<3.)alb*=.70+.46*stain;
  // carving, cut shallow: it reads when the light comes along the wall
  if(vM.w>0.){
    float s=vM.w,f=1.-smoothstep(.05,.22,fw/s);
    if(f>0.){float e=s*.02+fw*.6,c=carve(uv,s,vM.z),cx=carve(uv+vec2(e,0.),s,vM.z),cy=carve(uv+vec2(0.,e),s,vM.z);
      float in1=step(.3,ed.x)*step(.3,ed.y);bump+=vec2(cx-c,cy-c)*1.1*f*in1;alb*=1.-.33*c*f*in1;
      if(uCarve>0.)alb=mix(alb,vec3(.25,.75,.62),c*f*in1*uCarve);}
  }
  n=normalize(g+t*bump.x+b*bump.y);
  // sand lying on ledges and drifted against the foot
  float y=vP.y+uCam.y,gy=y-groundAt(vP.xz,int(lodAt(vP.xz)));
  float sd=max(smoothstep(.75,.95,g.y)*smoothstep(.42,.72,n1.x+.35*n2.x),1.-smoothstep(.05,.9+1.6*n1.y,gy+n2.x*.5))*step(id,4.5);
  float inA=0.,amb=1.;
  for(int i=0;i<2;i++){vec3 q=abs(vL-uRoomA[i].xyz)-uRoomB[i].xyz;float in1=1.-smoothstep(-.02,.25,max(q.x,max(q.y,q.z)));
    if(uRoomA[i].w>0.&&in1>0.){float dd=length(vL-uDoor[i].xyz);amb=mix(amb,.09+.8/(1.+dd*dd/uDoor[i].w),in1);inA=max(inA,in1);}}
  alb=mix(alb,vec3(.63,.46,.29),sd*.85*(1.-inA*.6));if(sd>.5)n=normalize(mix(n,g,.6));
  vec3 L=uLight;float nl=sat(dot(n,L)),sh=0.;
  if(nl>0.&&dot(g,L)>-.05){sh=softSand(vP.xz,y);if(sh>0.)sh*=builtShadow(vP,g);}
  vec3 c=alb*uLightCol*nl*sh*.34;
  vec3 am=mix(uAmbSide*vec3(1.05,.97,.88),uAmbUp,sat(n.y*.5+.5)*sat(n.y+.6));
  float occ=.55+.45*smoothstep(0.,5.,gy);
  c+=alb*am*.40*amb*occ;
  c+=alb*vec3(.63,.46,.30)*uLightCol*max(uLight.y,0.)*.11*sat(.62-.5*n.y)*mix(1.,amb*.5,inA);
  if(id>.5&&id<1.5){vec3 h=normalize(L+V);c+=uLightCol*sh*pow(sat(dot(n,h)),40.)*.10;c+=skyAt(reflect(-V,n))*pow(1.-sat(dot(n,V)),4.)*.16*amb;}
  gl_FragColor=vec4(film(air(c,vP)),1.);
}`;

export const depthV = `void main(){gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.);}`;
export const depthF = `void main(){gl_FragColor=vec4(1.);}`;

// For each patch of ground: the height below which the sun is hidden by dunes.
export const ceilV = `varying vec2 vU;void main(){vU=uv;gl_Position=vec4(position.xy,0.,1.);}`;
export const ceilF = /* glsl */`
precision highp float;precision highp int;precision highp sampler2DArray;
#define LV ${LEVELS}
uniform sampler2DArray tH;uniform vec2 uO[LV];uniform vec3 uLight;uniform int uL;uniform float uHard;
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
    if(l>=LV||d*tn>260.)break;
    c=max(c,gAt(q,l)-d*tn);
    d*=1.0+uHard;d+=s*.5;
  }
  gl_FragColor=vec4(c,0.,0.,1.);
}`;

export const skyV = `varying vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position=p.xyww;gl_Position.z=p.w*.9999999;}`;
export const skyF = /* glsl */`
${FRAG}
uniform sampler2D tMilky;uniform mat3 uTurn;uniform vec3 uMoon;uniform float uMoonB;
varying vec3 vD;
void main(){
  vec3 v=normalize(vD);
  vec3 c=skyAt(vec3(v.x,max(v.y,0.),v.z));
  float cs=dot(v,uSun);
  c+=uSunDisc*(smoothstep(.99994,.99997,cs)*220.+pow(sat(cs),2200.)*9.+pow(sat(cs),240.)*1.1);
  // the river of stars
  vec3 s=uTurn*v;vec2 e=vec2(atan(s.z,s.x)/6.2831853+.5,acos(clamp(s.y,-1.,1.))/3.14159265);
  vec3 mw=textureLod(tMilky,e,0.).rgb;
  c+=mw*mw*.055*uNight*smoothstep(-.02,.22,v.y);
  // the moon, lit from where the sun is
  float cm=dot(v,uMoon);
  if(cm>.99985&&uNight>0.){
    vec3 x=normalize(cross(vec3(0.,1.,0.),uMoon)),y=cross(uMoon,x);const float R=.0135;
    vec2 q=vec2(dot(v,x),dot(v,y))/R;float r2=dot(q,q);
    if(r2<1.){vec3 n=x*q.x+y*q.y-uMoon*sqrt(1.-r2);float li=sat(dot(n,uSun)*1.4+.03);
      float m=texture2D(tN,q*.11+.4).x*.6+texture2D(tN,q*.31).x*.4;
      float a=smoothstep(1.,.95,r2);c=mix(c,c*.2+vec3(1.,.96,.88)*.42*li*(.45+.8*m),a*uNight);}
  }
  c+=vec3(.55,.7,1.)*.010*pow(sat(cm),700.)*uMoonB*uNight+vec3(.5,.66,1.)*.004*pow(sat(cm),40.)*uMoonB*uNight;
  float g=1.-exp(-uStorm*(v.y>0.?240./(v.y*3.+.10):2400.));
  c=mix(c,uDustCol,g);
  gl_FragColor=vec4(film(c),1.);
}`;

export const starV = /* glsl */`
attribute vec4 aC;uniform mat3 uBack;uniform float uPx,uNight,uTime,uStorm,uGone;varying vec4 vC;
void main(){
  vec3 d=uBack*position;vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*d,1.);gl_Position=p.xyww;gl_Position.z=p.w*.999999;
  float tw=1.+.35*sin(uTime*(3.+7.*fract(aC.a*91.))+aC.a*700.)*smoothstep(.5,.05,d.y);
  // later on, there are fewer of them than there were
  float gone=step(uGone,fract(aC.a*517.3+aC.r));
  float b=(aC.a*.9+.12)*uNight*smoothstep(.0,.16,d.y)*tw*exp(-uStorm*400.)*gone;
  gl_PointSize=uPx*(1.1+2.3*aC.a);vC=vec4(aC.rgb,b);
}`;
export const starF = `varying vec4 vC;void main(){vec2 p=gl_PointCoord-.5;float a=exp(-dot(p,p)*14.)-.03;gl_FragColor=vec4(vC.rgb*vC.a*max(a,0.)*1.25,1.);}`;

// The river of stars, painted once.
export const milkyF = /* glsl */`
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

export const footV = /* glsl */`
${COMMON}
attribute vec4 aAt;attribute vec4 aHow; // place | heading, side, age, bare
uniform vec3 uFootO;varying vec2 vQ;varying float vA,vB;varying vec3 vP,vT;
void main(){
  vec2 q=position.xz;float c=cos(aHow.x),s=sin(aHow.x);vec2 o=vec2(c*q.x*.19+s*q.y*.32,-s*q.x*.19+c*q.y*.32);
  vec3 p=aAt.xyz+uFootO;vec2 r=p.xz+o;float d=length(p);
  float l=d<60.?groundAt(r,0)-uCam.y:p.y;
  vP=vec3(r.x,l+.012,r.y);vQ=vec2(q.x*aHow.y,q.y);vA=aHow.z;vB=aHow.w;vT=vec3(c,0.,-s);
  vec4 mv=viewMatrix*vec4(vP,1.);mv.xyz*=1.-.004-.00002*d;gl_Position=projectionMatrix*mv;
}`;
export const footF = /* glsl */`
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
  float k=clamp(L*2.2*sh-h*.16*vA,-.6,.5)*min(1.,vA*1.4);
  float a=abs(k)*exp(-length(vP)*uHaze*2.)*exp(-length(vP)*uStorm);
  gl_FragColor=vec4(k>0.?film(uLightCol*vec3(.3,.21,.14)*.5):vec3(.05,.03,.02)*(1.-uNight*.8),a*.75);
}`;

export const dustV = /* glsl */`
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
export const dustF = /* glsl */`
${FRAG}
varying float vA;varying vec3 vP;
void main(){float sh=.35+.65*softSand(vP.xz,vP.y+uCam.y);gl_FragColor=vec4(film(vec3(.7,.5,.32)*(uLightCol*sh*.2+uAmbUp*.4)),vA*.34);}`;
