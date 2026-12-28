// What living ground is drawn with: turf, forest floor and wet banks; leaves, blades and bark; water; mist and shafts of sun.
import { COMMON, FRAG, heat } from './glsl.js';

// The wind over a field: gusts travel, and everything that grows reads the same ones.
export const WIND = /* glsl */ `
uniform vec4 uBreeze; // which way, how strong, how far it has blown
float gustAt(vec2 w){return textureLod(tN,(w-uBreeze.xy*uBreeze.w)/97.,0.).x*.7+textureLod(tN,(w-uBreeze.xy*uBreeze.w*1.35)/31.,0.).y*.5;}
`;
// Light on a leaf: it is thin, so half of what falls on the far side comes through, greener.
const LEAF = /* glsl */ `
vec3 leafLight(vec3 alb,vec3 n,vec3 V,float sun,float ao,float thin){
  vec3 L=uLight;float nl=dot(n,L),wrap=sat((nl+.35)/1.35),back=sat(-nl*.8+.25)*thin;
  float through=pow(sat(dot(-V,L)),5.)*thin;
  alb=mix(vec3(dot(alb,vec3(.3,.6,.1))),alb,.84);vec3 c=alb*uLightCol*sun*(wrap*.34+back*.07)+alb*alb*vec3(3.0,2.4,.6)*uLightCol*sun*(back*.14+through*.60);
  vec3 am=mix(uAmbSide*vec3(.80,1.,.62),uAmbUp,sat(n.y*.5+.5));
  return c+alb*(am*.52+uLightCol*vec3(.060,.080,.026)*max(uLight.y,.05))*ao+alb*flash(n)*ao;
}`;

export const turfF = /* glsl */ `
${FRAG}
uniform vec4 uTurf; // plants drawn on top this far out; snow line; how wet everything is; how far the crops are: 0 bare, 1 green, above 1 ripe
varying vec3 vP;
void main(){
  vec2 rel=vP.xz;float d=length(vP);vec3 V=-vP/d;vec4 a=clipTex(tA,rel);
  vec3 n=normalize(vec3(a.x,sqrt(max(.04,1.-a.x*a.x-a.y*a.y)),a.y));
  float wet=sat(-a.z),bare1=sat(a.z),wood=a.w,y=vP.y+uCam.y;vec2 w=uCamMod+rel,W=uCam.xz+rel;
  vec4 n0=texture2D(tN,w/256.),n1=texture2D(tN,w/64.),n2=texture2D(tN,w/8.),n3=texture2D(tN,w/2.);vec4 big=texture2D(tN,W/1900.);
  n1=mix(n1,texture2D(tN,W/870.),smoothstep(250.,1300.,d));n2=mix(n2,texture2D(tN,W/210.+.2),smoothstep(90.,600.,d)); // nothing repeats in sight
  // meadow: from blue green in the hollows to straw on the dry rises
  vec3 mead=mix(vec3(.052,.092,.026),vec3(.125,.150,.042),smoothstep(.25,.8,n0.x*.6+n1.y*.4));mead=mix(mead,vec3(.205,.190,.070),smoothstep(.62,.95,n1.x*.55+big.x*.5)*.55);
  mead*=.70+.60*n2.x;mead*=mix(1.,.62+.76*n3.y,1.-smoothstep(10.,60.,d));
  // forest floor: litter, moss and earth
  vec4 g4=texture(tM,vec3(w/2.6,3.));
  vec3 litter=mix(vec3(.060,.040,.022),vec3(.125,.080,.038),g4.y)*(.6+.8*g4.x),moss=mix(vec3(.045,.085,.014),vec3(.095,.150,.024),n2.y*.6+n3.x*.4);
  float ms=smoothstep(.40,.62,n1.y*.55+n2.x*.45);vec3 woodland=mix(litter,moss,ms);
  // a far forest is drawn as its canopy: round crowns, lit on one side
  float crowns=smoothstep(uTurf.x*.72,uTurf.x,d);
  float shadeW=smoothstep(.18,.55,wood);
  vec3 alb=mix(mead,woodland,shadeW*(1.-crowns));
  vec2 bump=((n2.zw-.5)*.55+(n3.zw-.5)*.45*(1.-smoothstep(8.,40.,d)))*(1.-smoothstep(40.,220.,d))+(n1.zw-.5)*.30*(1.-smoothstep(300.,1500.,d));
  if(crowns*wood>0.){
    vec4 c1=texture2D(tN,W/71.),c2=texture2D(tN,W/29.+.3);
    if(uLod.z>0.){vec2 q=mat2(.8,-.6,.6,.8)*W;float h=smoothstep(500.,1500.,d);vec4 e1=texture2D(tN,q/173.),e2=texture2D(tN,q.yx/613.);c1=mix(c1,mix(e1,e2,smoothstep(1500.,6000.,d)),h);c2=mix(c2,mix(e2,texture2D(tN,q/2300.),.5),h);} // from the air the same patch of leaves would be seen over and over
    float k=crowns*smoothstep(.10,.42,wood+(c2.x-.5)*.35);
    vec3 can=mix(vec3(.026,.058,.014),vec3(.075,.112,.026),c1.y*.5+c2.x*.5)*(.55+.8*c2.x);alb=mix(alb,can,k);bump=mix(bump,(c1.zw-.5)*1.5+(c2.zw-.5)*1.9*(1.-smoothstep(900.,3000.,d)),k);
  }
  // soil shows where it is steep or worn
  float steep=smoothstep(.80,.66,n.y+(n2.x-.5)*.12);
  vec3 soil=mix(vec3(.085,.058,.034),vec3(.150,.105,.062),n2.y)*(.6+.8*g4.x);alb=mix(alb,soil,steep*.55);
  // earth that people keep bare: dug fields, which show their crop from far off, and trodden ways
  float dug=smoothstep(.05,.13,bare1)*(1.-smoothstep(.27,.36,bare1))*smoothstep(.72,.9,n.y);
  if(dug>0.){float path=smoothstep(.17,.21,bare1);vec3 e=mix(vec3(.095,.066,.040),vec3(.185,.140,.090),n2.x*.5+n3.x*.5)*(.65+.7*g4.x);
    vec3 crop=uTurf.w<1.?mix(vec3(.060,.110,.026),vec3(.115,.150,.040),n2.y):mix(vec3(.30,.225,.075),vec3(.42,.32,.12),n2.y);alb=mix(alb,mix(mix(e,crop,min(uTurf.w,1.)*.8*smoothstep(12.,60.,d)+min(uTurf.w,1.)*.15),e*1.25,path),dug);shadeW*=1.-dug;}
  // living rock, seen from whichever side it faces, with green on its ledges
  float cover=max(smoothstep(.22,.55,bare1+(n2.x-.5)*.35),smoothstep(.70,.52,n.y+(n1.x-.5)*.16));vec3 nr=n;
  float snow=smoothstep(uTurf.y,uTurf.y+260.,y+(n1.x-.5)*160.)*smoothstep(.52,.74,n.y);cover=max(cover,smoothstep(uTurf.y-260.,uTurf.y,y+(n0.x-.5)*240.));
  if(cover>.003){
    vec3 dx=dFdx(vP),dy=dFdy(vP),wp=vec3(w.x,y,w.y),bl=pow(abs(n),vec3(3.));bl/=bl.x+bl.y+bl.z;
    vec4 X=textureGrad(tM,vec3(wp.zy/14.,2.),dx.zy/14.,dy.zy/14.),Z=textureGrad(tM,vec3(wp.xy/14.,2.),dx.xy/14.,dy.xy/14.),Y=textureGrad(tM,vec3(wp.xz/8.,3.),dx.xz/8.,dy.xz/8.);
    vec4 X2=textureGrad(tM,vec3(wp.zy/61.,2.),dx.zy/61.,dy.zy/61.),Z2=textureGrad(tM,vec3(wp.xy/61.,2.),dx.xy/61.,dy.xy/61.);
    float fa=smoothstep(500.,2600.,d);X=mix(X,vec4(.5),fa*.7);Z=mix(Z,vec4(.5),fa*.7);X2=mix(X2,texture2D(tN,vec2(W.y/900.,y/310.)).xyzw*vec4(1.,1.,1.,1.),fa);Z2=mix(Z2,texture2D(tN,vec2(W.x/900.,y/310.)),fa);
    float hh=X.x*bl.x+Z.x*bl.z+Y.x*bl.y,tt=X.y*bl.x+Z.y*bl.z+Y.y*bl.y,b2=(X2.y*bl.x+Z2.y*bl.z)/max(bl.x+bl.z,.05);
    vec3 stone=mix(vec3(.105,.098,.088),vec3(.335,.315,.275),tt)*(.45+.8*hh)*(.62+.7*b2);
    float streak=mix(texture2D(tN,vec2((W.x-W.y)/37.,y/210.)).x,texture2D(tN,vec2((W.x-W.y)/690.+n1.x*.12,y/1500.)).x,smoothstep(200.,1100.,d));stone*=.55+.70*streak;
    float ms2=smoothstep(.42,.72,n.y*.75+hh*.30+(n1.y-.5)*.55)*(1.-smoothstep(uTurf.y-300.,uTurf.y,y));stone=mix(stone,mix(moss,mead,.5)*1.1,ms2);
    alb=mix(alb,stone,cover);float k=1.5*(1.-smoothstep(160.,900.,d))*(1.-.75*ms2);
    nr=normalize(n+k*(vec3(0.,X.w-.5,X.z-.5)*bl.x+vec3(Z.z-.5,Z.w-.5,0.)*bl.z+vec3(Y.z-.5,0.,Y.w-.5)*bl.y)+1.1*(vec3(0.,X2.w-.5,X2.z-.5)*bl.x+vec3(Z2.z-.5,Z2.w-.5,0.)*bl.z)*(1.-smoothstep(1200.,5000.,d)));
  }
  alb=mix(alb,vec3(.78,.82,.88),snow);
  // banks: stones and dark mud
  float gloss=0.;
  if(wet>.01){vec4 g3=texture(tM,vec3(w/4.,3.));float k=smoothstep(.05,.45,wet+(g3.x-.4)*.3);
    vec3 peb=mix(vec3(.10,.095,.085),vec3(.30,.28,.24),g3.y)*(.35+.9*g3.x);alb=mix(alb,peb*mix(1.,.55,smoothstep(.3,.9,wet)),k);bump=mix(bump,(g3.zw-.5)*2.2*(1.-smoothstep(50.,170.,d)),k);gloss=k*.6;}
  gloss=max(gloss,uTurf.z*.5);alb*=1.-.30*uTurf.z;
  n=normalize(mix(normalize(n+vec3(bump.x,0.,bump.y)),nr,cover*(1.-snow*.7)));
  vec3 L=uLight;float nl=dot(n,L),sh=softSand(rel,y);if(sh>0.)sh*=builtShadow(vP,vec3(a.x,n.y,a.y));
  // under trees the sky is mostly leaves
  float roof=1.-.62*shadeW*(1.-crowns)*(1.-cover*.5);
  vec3 c=alb*uLightCol*sh*(sat(nl)*.30+sat((nl+.3)/1.3)*.06);
  float gz=pow(1.-max(dot(n,V),0.),4.)*sat(dot(-V,L)*.5+.5);c+=alb*vec3(1.5,1.4,.6)*uLightCol*sh*gz*.16*(1.-cover);
  vec3 am=mix(uAmbSide*mix(vec3(1.),vec3(.8,1.,.62),1.-cover),uAmbUp,sat(n.y*.5+.5*n.y*n.y));
  c+=alb*(am*.44*roof+uLightCol*vec3(.045,.060,.020)*max(uLight.y,.05))*under(vP);c+=alb*flash(n);
  if(gloss>0.){vec3 h=normalize(L+V);c+=uLightCol*sh*pow(sat(dot(n,h)),50.)*gloss*.12;c+=skyAt(reflect(-V,n))*pow(1.-sat(dot(n,V)),4.)*gloss*.25;}
  gl_FragColor=vec4(film(air(c,vP)),1.);
}`;

// Plants that the graphics card puts out by itself: tiles of ground round the eye, each with so many plants at places
// worked out from the tile and a number, standing at the height and in the density the ground says.
export const coverV = /* glsl */ `
${COMMON}
${WIND}
uniform float uHorizon,uCell,uTell;uniform int uPer;uniform vec4 uReach,uSize; // reach: gone before, full from, thinning from, gone | size: least, most, width, lift
uniform sampler2D tTile;
attribute vec4 aBlade; // how much it bends, how light it is, which way out of the middle it leans, layer
varying vec3 vP,vN;varying vec4 vU;varying vec4 vC;
uint mixi(uint h){h=(h^(h>>13u))*1274126177u;h=(h^(h>>15u))*2246822519u;return h^(h>>16u);}
vec4 rnd(ivec2 c,int k){uint h=uint(c.x)*374761393u^uint(c.y)*668265263u^uint(k)*1442695041u;uint a=mixi(h),b=mixi(h+977u);return vec4(a&65535u,a>>16u,b&65535u,b>>16u)/65535.;}
void main(){
  int t=gl_InstanceID/uPer,k=gl_InstanceID-t*uPer;vec4 T=texelFetch(tTile,ivec2(t,0),0);
  vec4 r=rnd(ivec2(T.zw),k);vec2 rel=T.xy+r.xy*uCell;float d=length(rel);
  vec4 r2=rnd(ivec2(T.zw)+77,k);
  float g=groundAt(rel,int(lodAt(rel)))-uCam.y;vec4 a=clipTex(tA,rel);float ny=sqrt(max(0.,1.-a.x*a.x-a.y*a.y));
  float wood=max(a.w,0.),wet=max(0.,-a.z),rock=max(0.,a.z);vec2 w=uCamMod+rel,W=uCam.xz+rel; // below 0 is sand, on a map that has both
  float want=1.,tint=.5,tall=1.;
  vec4 m=textureLod(tN,w/64.,0.),m2=textureLod(tN,w/16.,0.);
  GROWS
  want*=1.-sat(-a.w*1.6);
  float fade=smoothstep(uReach.x,uReach.y+.001,d)*(1.-smoothstep(uReach.z,uReach.w,d*(.86+.28*r2.w)));
  float s=mix(uSize.x,uSize.y,r.z*r.z*.6+r.z*.4)*tall*fade;
  if(r.w>want||s<.03){gl_Position=vec4(0.,0.,2.,1.);vP=vN=vec3(0.);vU=vC=vec4(0.);return;}
  float an=r2.x*6.2831853,c=cos(an),q=sin(an);vec3 p=position*vec3(uSize.z*s,s,uSize.z*s);p.xz=mat2(c,-q,q,c)*p.xz;
  vec3 nn=normal;nn.xz=mat2(c,-q,q,c)*nn.xz;
  // slope, wind, and whoever pushes through
  vec3 up=normalize(vec3(a.x,ny,a.y));p.xz+=up.xz*p.y*.5;p.y-=dot(position.xz*uSize.z*s,a.xy)*.0;
  float gu=gustAt(w),b=aBlade.x*s;vec2 lean=uBreeze.xy*(gu*1.1-.12)*uBreeze.z+vec2(sin(uTime*(2.1+r2.y)+r.x*40.),cos(uTime*(1.7+r2.z)+r.y*40.))*.07*(.4+uBreeze.z);
  vec2 off=rel-uMan.xz;float dm=length(off);if(uMan.w>0.&&dm<1.1)lean+=off/max(dm,.05)*1.5*(1.-smoothstep(.15,1.1,dm))*step(abs(g-uMan.y),1.5);
  p.xz+=lean*b;p.y-=dot(lean,lean)*b*.35;
  vP=vec3(rel.x,g+uSize.w*s,rel.y)+p;vN=normalize(mix(up,nn,uTell));vU=vec4(uv,aBlade.w,aBlade.y);vC=vec4(tint,wood,mix(1.,.5,smoothstep(.2,.6,wood)),wet);
  vec4 mv=viewMatrix*vec4(vP,1.);gl_Position=projectionMatrix*mv;
}`;
// Blades and flowers have no picture on them; the sun is looked up once a corner, not once a dot.
const cheapSun = /* glsl */ `float s0=softSand(vP.xz,vP.y+uCam.y);if(s0>0.)s0*=builtShadow(vP,vec3(0.,1.,0.));vS=s0;`;
export const bladeV = coverV
  .replace('varying vec4 vC;', 'varying vec4 vC;varying float vS;')
  .replace(/\}$/, cheapSun + '}');
export const bladeF = /* glsl */ `
${FRAG}
${LEAF}
varying vec3 vP,vN;varying vec4 vU,vC;varying float vS;
void main(){
  vec3 V=-normalize(vP),n=normalize(vN);float h=vU.w;
  vec3 lo=mix(vec3(.022,.042,.012),vec3(.042,.055,.018),vC.x),hi=mix(vec3(.076,.132,.036),vec3(.205,.200,.080),vC.x);
  vec3 alb=mix(lo,hi,h);alb=mix(alb,mix(vec3(.05,.10,.03),vec3(.16,.21,.07),h),vC.w);
  PETAL
  gl_FragColor=vec4(film(air(leafLight(alb,n,V,vS,(.35+.65*h)*vC.z,.9),vP)),1.);
}`;

// Anything with leaves painted on it. The paint: r light and dark, g towards yellow, a the shape.
export const LEAVES = /* glsl */ `
uniform sampler2DArray tL;
// The shape keeps its size however far away it is, and its edge is one dot wide.
float cut(vec4 t,vec2 uv){vec2 dx=dFdx(uv*512.),dy=dFdy(uv*512.);float lod=max(0.,.5*log2(max(dot(dx,dx),dot(dy,dy))+1e-6));float a=t.a*(1.+lod*.22);return a;}
`;
export const frondF = /* glsl */ `
${FRAG}
${LEAF}
${LEAVES}
varying vec3 vP,vN;varying vec4 vU,vC;
void main(){
  vec4 t=texture(tL,vU.xyz);float d=length(vP);if(cut(t,vU.xy)<.45||d<3.&&hash12(gl_FragCoord.xy+3.)>smoothstep(1.3,3.,d))discard;
  vec3 V=-normalize(vP),n=normalize(vN);n=normalize(n+vec3(t.g-.5,0.,t.r-.5)*.5);
  float s=softSand(vP.xz,vP.y+uCam.y);if(s>0.)s*=builtShadow(vP,vec3(0.,1.,0.));
  vec3 alb=mix(vec3(.012,.030,.008),vec3(.080,.128,.036),t.r)*mix(vec3(.85,.95,1.1),vec3(1.45,1.1,.7),t.g*vC.x)*(.7+.6*vC.x);
  gl_FragColor=vec4(film(air(leafLight(alb,n,V,s,(.4+.6*vU.w)*vC.z,.8),vP)),1.);
}`;

// Trees, bushes and climbers: bark and leaves in one mesh. aLeaf: picture x, y, which picture (below 0: bark), how much it sways.
const TREEHEAD = /* glsl */ `
${COMMON}
${WIND}
uniform float uHorizon;
#ifdef FOREST
uniform vec3 uFrom;attribute vec4 aAt,aHow; // where, how big | which way, colour, near edge, far edge of where this one is drawn
#endif
attribute vec4 aLeaf;attribute vec2 aTone; // how deep inside the crown, how old
varying vec3 vP,vN;varying vec4 vL;varying vec4 vT;
vec3 stand(out float tone){
  vec3 p=position,n=normal;tone=.5;float s=1.;
  #ifdef FOREST
  s=aAt.w;float c=cos(aHow.x),q=sin(aHow.x);p.xz=mat2(c,-q,q,c)*p.xz;n.xz=mat2(c,-q,q,c)*n.xz;vec3 at=aAt.xyz+uFrom;tone=aHow.y;p=p*s+at;vec2 w=uCamMod+at.xz;
  #else
  vec4 wp=modelMatrix*vec4(p,1.);p=wp.xyz;n=mat3(modelMatrix)*n;vec2 w=uCamMod+p.xz;
  #endif
  float g=gustAt(w+position.y*.8),f=aLeaf.w;
  p.xz+=uBreeze.xy*(g-.25)*uBreeze.z*f*s*.9;p+=vec3(sin(uTime*2.3+position.x*2.1+position.y),sin(uTime*3.1+position.z*2.7)*.6,cos(uTime*2.6+position.z*1.9))*.045*step(0.,aLeaf.z)*(.25+g*uBreeze.z)*s;
  vN=n;return p;
}`;
export const treeV = /* glsl */ `
${TREEHEAD}
void main(){
  float tone;vP=stand(tone);vL=aLeaf;vT=vec4(aTone,tone,1.);
  #ifdef FOREST
  vec3 at=aAt.xyz+uFrom;float d=length(at*vec3(1.,uLod.z,1.));vT.w=min(smoothstep(aHow.z,aHow.z+6.,d)+step(aHow.z,0.),1.-smoothstep(aHow.w-6.,aHow.w,d));
  if(vT.w<=0.){gl_Position=vec4(0.,0.,2.,1.);return;}
  #endif
  if(aLeaf.z<0.)vL.xy=vec2(aLeaf.x,position.y);
  gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);
}`;
export const treeF = /* glsl */ `
${FRAG}
${LEAF}
${LEAVES}
varying vec3 vP,vN;varying vec4 vL;varying vec4 vT;uniform vec3 uTintA,uTintB;
#ifdef BARK
uniform vec3 uBark; // for trees whose bark is not brown
#endif
void main(){
  float d=length(vP);if(vT.w<.999&&hash12(gl_FragCoord.xy)>vT.w)discard;
  vec3 V=-vP/d,n=normalize(vN);float s,y=vP.y+uCam.y;
  if(vL.z<0.){ // bark, and the moss that likes its shaded side and its foot
    vec4 k=texture(tM,vec3(vL.x*4.+.05*sin(vL.y*1.3),vL.y/11.,2.)),n2=texture2D(tN,vec2(vL.x*1.5,vL.y/9.));vec3 b=normalize(cross(vec3(0.,1.,0.),n)+1e-4);
    vec3 alb=mix(vec3(.052,.038,.026),vec3(.165,.128,.092),k.y*.6+k.x*.4)*(.6+.8*k.x);
    #ifdef BARK
    alb*=mix(vec3(1.),uBark,smoothstep(.2,.55,k.x*.5+k.y*.5+.25*n2.y));
    #endif
    float gy=y-groundAt(vP.xz,int(lodAt(vP.xz)));float ms=smoothstep(.46,.70,n2.x*.7+.32*exp(-gy*.35)+.20*n.y-.16*dot(n.xz,normalize(uLight.xz+1e-4)));
    alb=mix(alb,mix(vec3(.018,.036,.008),vec3(.056,.084,.020),k.x),ms*.85);n=normalize(n+b*(k.z-.5)*1.7+vec3(0.,k.w-.5,0.)*.4);
    s=softSand(vP.xz,y);if(s>0.&&dot(vN,uLight)>-.1)s*=builtShadow(vP,normalize(vN));
    vec3 am=mix(uAmbSide*vec3(.8,1.,.65),uAmbUp,sat(n.y*.5+.5));vec3 c=alb*uLightCol*s*sat(dot(n,uLight))*.34+alb*(am*.40+uLightCol*.05*max(uLight.y,.05))*(.35+.65*vT.x)+alb*flash(n);
    gl_FragColor=vec4(film(air(c,vP)),1.);return;
  }
  vec4 t=texture(tL,vL.xyz);if(cut(t,vL.xy)<.42||d<1.9&&hash12(gl_FragCoord.xy+3.)>smoothstep(1.2,1.9,d))discard;
  n=normalize(n+vec3(t.g-.5,t.r-.5,.5-t.g)*.7);
  s=softSand(vP.xz,y);if(s>0.)s*=builtShadow(vP+uLight*.35,n);
  vec3 alb=mix(uTintA,uTintB,sat(t.r*1.15-.18+.2*t.g*vT.z))*(.66+.62*vT.z);alb=mix(alb,alb*vec3(1.55,1.10,.55),smoothstep(.60,1.,t.g*.5+vT.y*.6)*.55);
  gl_FragColor=vec4(film(air(leafLight(alb,n,V,s*(.35+.65*vT.x),.22+.78*vT.x*vT.x,.85),vP)),1.);
}`;
export const treeShadeV = /* glsl */ `
${TREEHEAD}
void main(){float tone;vec3 p=stand(tone);vL=aLeaf;vP=p;vT=vec4(0.);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`;
export const treeShadeF = /* glsl */ `
precision highp float;precision highp sampler2DArray;
${LEAVES}
varying vec4 vL;void main(){if(vL.z>=0.&&texture(tL,vL.xyz).a<.42)discard;gl_FragColor=vec4(1.);}`;
// The same tree photographed from eight sides, for when it is far away: first its colours, then which way everything faces.
export const photoV = `attribute vec4 aLeaf;attribute vec2 aTone;varying vec3 vN;varying vec4 vL;varying vec2 vT;void main(){vL=aLeaf;if(aLeaf.z<0.)vL.xy=vec2(aLeaf.x,position.y);vT=aTone;vN=mat3(viewMatrix)*normal;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`;
export const photoF = /* glsl */ `
precision highp float;precision highp sampler2DArray;uniform sampler2DArray tM;uniform int uWhat;uniform vec3 uTintA,uTintB,uBark;
${LEAVES}
varying vec3 vN;varying vec4 vL;varying vec2 vT;
void main(){
  vec3 alb;float ao=vT.x;vec3 n=normalize(vN);
  if(vL.z<0.){vec4 k=texture(tM,vec3(vL.x*4.+.05*sin(vL.y*1.3),vL.y/11.,2.));alb=mix(vec3(.052,.038,.026),vec3(.165,.128,.092),k.y)*uBark;}
  else{vec4 t=texture(tL,vL.xyz);if(t.a<.42)discard;alb=mix(uTintA,uTintB,sat1(max(0.,t.r*1.15-.10)));alb=mix(alb,alb*vec3(1.55,1.10,.55),smoothstep(.60,1.,t.g*.5+vT.y*.6)*.55);n=normalize(n+vec3(t.g-.5,t.r-.5,0.)*.6);}
  gl_FragColor=uWhat==0?vec4(sqrt(alb*2.),1.):vec4(n*.5+.5,ao*.9+.1);
}`.replace('sat1(', 'min(1.,');
export const farTreeV = /* glsl */ `
${COMMON}
${WIND}
uniform vec3 uFrom;uniform float uHorizon;uniform vec4 uKinds[KINDS];uniform vec2 uGone; // for each kind: half width, height, foot | how near and how far they are drawn
#ifdef SHADE
uniform vec3 uToSun;
#endif
attribute vec4 aAt,aHow; // where, how big | which way, colour, kind
varying vec3 vP;varying vec2 vQ;varying vec3 vR;varying vec4 vT;varying float vS;
void main(){
  vec3 at=aAt.xyz+uFrom;float d=length(at*vec3(1.,uLod.z,1.));int kind=int(aHow.z);vec4 K=uKinds[kind];
  #ifdef SHADE
  vec3 to=uToSun;float show=1.;
  #else
  vec3 to=-at;float show=smoothstep(uGone.x,uGone.x+6.,d)*(1.-smoothstep(uGone.y*.86,uGone.y,d*(.92+.16*aHow.y)));
  #endif
  if(aAt.w<=0.||show<=0.){gl_Position=vec4(0.,0.,2.,1.);return;}
  vec2 f=normalize(to.xz);vR=vec3(f.y,0.,-f.x);float az=atan(f.x,f.y)-aHow.x,v=floor(fract(az/6.2831853)*8.+.5);v=mod(v,8.);
  vec2 q=position.xy;vQ=vec2((v+.5+q.x*.5)/8.,(float(kind)+q.y)/float(KINDS));
  vec3 up=vec3(0.,1.,0.);
  #ifndef SHADE
  if(uLod.z>0.){vec3 v=normalize(at);up=normalize(mix(up,normalize(up-v*v.y),smoothstep(.2,.7,-v.y)));} // seen from above it leans back, or there would be nothing to see
  #endif
  vP=at+(vR*q.x*K.x+up*(q.y*K.y+K.z))*aAt.w;vP.xz+=uBreeze.xy*(gustAt(uCamMod+at.xz)-.3)*uBreeze.z*q.y*q.y*.7*aAt.w;
  vT=vec4(aHow.y,show,q.y,0.);
  #ifndef SHADE
  float y=at.y+K.y*.6*aAt.w;vS=softSand(at.xz,y+uCam.y);if(vS>0.)vS*=mix(1.,builtShadow(at+vec3(0.,K.y*.85*aAt.w,0.),vec3(0.,1.,0.)),.8);
  #endif
  gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);
}`;
export const farTreeF = /* glsl */ `
${FRAG}
${LEAF}
uniform sampler2D tPhoto,tFaces;varying vec3 vP;varying vec2 vQ;varying vec3 vR;varying vec4 vT;varying float vS;
void main(){
  vec4 a=texture2D(tPhoto,vQ);if(a.a<.42||vT.y<.999&&hash12(gl_FragCoord.xy)>vT.y)discard;
  #ifdef SHADE
  gl_FragColor=vec4(1.);
  #else
  vec4 k=texture2D(tFaces,vQ)/a.a;a.rgb/=a.a;vec3 q=(k.xyz-.5)*2.,f=vec3(-vR.z,0.,vR.x),n=normalize(vR*q.x+vec3(0.,q.y,0.)+f*q.z+vec3(0.,.001,0.));float ao=sat((k.a-.1)/.9);
  vec3 alb=a.rgb*a.rgb*.5*(.72+.56*vT.x);float s=vS*mix(.55,1.,vT.z)*(.35+.65*ao);
  gl_FragColor=vec4(film(air(leafLight(alb,n,-normalize(vP),s,.25+.75*ao*ao,.8),vP)),1.);
  #endif
}`;

// Moving water. aFlow: which way it runs, how fast, how white it is.
export const waterV = /* glsl */ `
${COMMON}
uniform float uHorizon;attribute vec4 aFlow;varying vec3 vP;varying vec4 vF;varying vec2 vR;attribute vec2 aRun;
void main(){vP=(modelMatrix*vec4(position,1.)).xyz;vF=aFlow;vR=aRun;float d=length(vP.xz);vP.y+=.0009*d;gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}`;
export const waterF = /* glsl */ `
${FRAG}
varying vec3 vP;varying vec4 vF;varying vec2 vR;uniform vec2 uTrees; // how high the woods stand round about, how much of the sky they take
void main(){
  float d=length(vP);vec3 V=-vP/d;vec2 w=uCamMod+vP.xz,rel=vP.xz;float y=vP.y+uCam.y;
  int l=int(lodAt(rel));float dep=y-groundAt(rel,l);if(dep<-.4)discard;
  // two sheets of ripples carried along, swapping before they stretch
  vec2 v=vF.xy*vF.z;float t=uTime*.45,p0=fract(t),p1=fract(t+.5),k=abs(p0*2.-1.);
  vec4 a0=texture2D(tN,(w-v*p0*2.2)/7.+.13*floor(t)),a1=texture2D(tN,(w-v*p1*2.2)/7.+.13*floor(t+.5)+.5),b0=texture2D(tN,(w-v*p0*2.2)/1.9),b1=texture2D(tN,(w-v*p1*2.2)/1.9+.4);
  vec4 A=mix(a0,a1,k),B=mix(b0,b1,k);float near=1.-smoothstep(12.,90.,d),mid=1.-smoothstep(90.,600.,d),rough=.10+.34*sat(vF.z*.28)+.5*vF.w;
  vec2 bp=((A.zw-.5)*mid*.9+(B.zw-.5)*near*.8)*rough;vec3 n=normalize(vec3(bp.x,1.,bp.y));
  float nv=max(dot(n,V),.02),fr=.025+.975*pow(1.-nv,5.);vec3 r=reflect(-V,n);r.y=abs(r.y);
  // what it mirrors: sky, or the woods and slopes along the banks
  float line=uTrees.x*(.55+.9*textureLod(tN,vec2(atan(r.z,r.x)*.9+uCam.z*.0006,uCam.x*.0004),0.).x);
  vec3 sky=skyAt(normalize(r)),woods=vec3(.020,.036,.013)*(uAmbUp*1.6+uAmbSide+uLightCol*.16);vec3 mir=mix(woods,sky*vec3(.86,.90,.86),smoothstep(line-.05,line+.07,r.y));
  float s=softSand(rel,y);if(s>0.)s*=builtShadow(vP,vec3(0.,1.,0.));
  // what is under it
  float thick=max(dep,0.)/max(nv,.25);vec3 tr=exp(-thick*vec3(.95,.42,.55));vec4 g=texture(tM,vec3((w+V.xz/max(V.y,.2)*dep*.4)/4.,3.));
  float ca=pow(sat(1.-abs(A.x+B.y-1.)*2.6),4.)*near;vec3 bed=mix(vec3(.075,.070,.055),vec3(.22,.205,.165),g.y)*(.4+.8*g.x)*(uAmbUp*.40+uLightCol*s*(.17+.40*ca)*max(uLight.y,.1));
  vec3 body=vec3(.012,.036,.030)*(uAmbUp*.7+uLightCol*s*.22*(max(uLight.y,.1)+pow(sat(dot(-V,uLight)),4.)));
  vec3 c=mix(body,bed,tr);c=mix(c,mir,fr);
  c+=uLightCol*s*pow(sat(dot(r,uLight)),mix(900.,140.,sat(rough*1.4)))*3.2*mix(1.,.3,rough);
  // foam: at the edge, over stones, below a fall
  float f0=A.x*.55+B.x*.45,fo=sat(smoothstep(.20,.0,dep)*(.10+.75*smoothstep(.45,.7,A.y)*sat(vF.z*.6))+vF.w);fo=smoothstep(1.-fo*.92,1.12-fo*.75,f0+.22*fo);
  c=mix(c,vec3(.62,.66,.66)*(uAmbUp*.50+uAmbSide*.15+uLightCol*s*.30*max(uLight.y,.18)),fo*.92);
  gl_FragColor=vec4(film(air(c,vP)),smoothstep(-.02,.10,dep+.05*fo));
}`;
export const fallF = /* glsl */ `
${FRAG}
varying vec3 vP;varying vec4 vF;varying vec2 vR; // across in metres, down in metres | how far down it is 0..1, how near the edge, seed
void main(){
  float d=length(vP);vec3 V=-vP/d;float run=vR.y-uTime*(5.+.0*vF.x),q=vF.x;
  float a=texture2D(tN,vec2(vR.x/9.+vF.z,vR.y/46.-uTime*.13)).x,b=texture2D(tN,vec2(vR.x/3.1,vR.y/17.-uTime*.42)).y,c1=texture2D(tN,vec2(vR.x/1.1,vR.y/9.-uTime*.95)).x;
  float veil=a*.50+b*.32+c1*.18,edge=smoothstep(0.,.32,vF.y+(b-.5)*.24);
  float dens=smoothstep(.62-.40*vF.w,.80-.18*vF.w,veil+.18*(1.-q))*edge;dens=mix(dens,sat(dens+.55*edge),smoothstep(.12,.0,q));
  float s=softSand(vP.xz,vP.y+uCam.y);if(s>0.)s*=builtShadow(vP,vec3(0.,1.,0.));float to=pow(sat(dot(-V,uLight)*.5+.5),3.);
  vec3 c=mix(vec3(.20,.30,.30),vec3(.72,.77,.78),smoothstep(.30,.75,veil+.15*q))*(uAmbUp*.42+uAmbSide*.22+uLightCol*s*(.10+.16*max(uLight.y,.1)+.22*to));
  gl_FragColor=vec4(film(air(c,vP)),dens*(.94-.25*q*(1.-vF.w)));
}`;
// Spray, banks of cloud against the hills, and mist lying on water: soft shapes that turn to the eye.
export const puffV = /* glsl */ `
${COMMON}
uniform vec3 uFrom;uniform float uHorizon;attribute vec4 aAt,aHow; // where, half width | half height, seed, how thick, how fast it climbs
varying vec2 vQ;varying vec3 vP;varying vec4 vH;varying float vS;
void main(){
  vec3 c=aAt.xyz+uFrom;float life=1.;if(aHow.w>0.){float a=fract(uTime*.09*(.7+.6*aHow.y)+aHow.y*7.);c.y+=aHow.w*a;life=sin(3.14159*a);}
  vec3 v=normalize(c),r=normalize(vec3(-v.z,0.,v.x)),u=vec3(0.,1.,0.);float g=aHow.w>0.?.6+.7*(1.-life*.5):1.;
  vQ=position.xy;vH=vec4(aHow.y,aHow.z*life,aAt.w,aHow.x);vP=c+(r*position.x*aAt.w+u*position.y*aHow.x)*g;vS=softSand(c.xz,c.y+uCam.y);
  gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);
}`;
export const puffF = /* glsl */ `
${FRAG}
varying vec2 vQ;varying vec3 vP;varying vec4 vH;varying float vS;
void main(){
  float d=length(vP);vec2 q=vQ,s=vec2(vH.z,vH.w)/260.;vec2 dr=uTime*vec2(.0021,.0004);
  float n=texture2D(tN,q*s*1.1+vH.x*3.+dr).x*.60+texture2D(tN,q*s*3.7+vH.x*5.-dr*1.7).y*.28+texture2D(tN,q*s*10.+vH.x).x*.12;
  float e=1.-smoothstep(.15,1.,length(q)+(n-.5)*.9),a=e*smoothstep(.26,.70,n+.22*e)*vH.y;
  float gy=vP.y+uCam.y-groundAt(vP.xz,int(lodAt(vP.xz)));a*=smoothstep(0.,vH.w*.35,gy)*smoothstep(vH.z*.12,vH.z*.9,d);if(a<.004)discard;
  float up=texture2D(tN,(q+normalize(uLight.xz+1e-4)*.0+vec2(0.,.12))*s*1.1+vH.x*3.+dr).x,lit=sat(.62+(n-up)*2.4+.30*q.y),to=pow(sat(dot(vP/d,uLight)),6.);
  vec3 c=vec3(.86,.88,.90)*(uAmbUp*.46+uAmbSide*.24+uLightCol*vS*(.07+.17*lit+.30*to*(1.-a)));
  gl_FragColor=vec4(film(air(c,vP)),a);
}`;
// Sun coming down through gaps in the leaves.
export const shaftV = /* glsl */ `
${COMMON}
uniform vec3 uFrom;uniform float uHorizon,uShaft;attribute vec4 aAt;attribute float aSeed;varying vec2 vQ;varying vec3 vP;varying float vA,vY;
void main(){
  vec3 b=aAt.xyz+uFrom,L=normalize(vec3(uLight.x,max(uLight.y,.22),uLight.z));float H=aAt.w,len=H/L.y,w=.35+1.1*fract(aSeed*7.3);
  vec3 m=b+L*len*.5,v=normalize(m),r=normalize(cross(L,v));vQ=vec2(position.x,position.y);vP=b+L*len*position.y+r*position.x*w*(1.+.5*(1.-position.y));vY=aSeed;
  float top=softSand(b.xz,b.y+H*1.25+uCam.y),d=length(b.xz),to=pow(sat(dot(v,L)*.5+.5),3.);
  vA=uShaft*top*(.25+1.6*to)*smoothstep(2.,9.,d)*(1.-smoothstep(55.,95.,d))*smoothstep(.35,.62,textureLod(tN,vec2(aSeed*9.,uTime*.013+aSeed),0.).x);
  gl_Position=vA>.002?projectionMatrix*viewMatrix*vec4(vP,1.):vec4(0.,0.,2.,1.);
}`;
export const shaftF = /* glsl */ `
${FRAG}
varying vec2 vQ;varying vec3 vP;varying float vA,vY;
void main(){float e=1.-vQ.x*vQ.x;e*=e;float n=texture2D(tN,vec2(vQ.x*.16+vY*5.,vY)).x,m=texture2D(tN,vec2(vP.x+vP.z,vP.y)/9.+uTime*.02).y;float a=vA*e*smoothstep(0.,.14,vQ.y)*smoothstep(1.,.45,vQ.y)*(.45+.8*n)*(.6+.7*m);
  vec3 c=uLightCol*vec3(.95,1.,.72)*a*.12*uExp;gl_FragColor=vec4(c/(1.+c),0.);}`;
// Small things in the air: seeds and pollen by day, lights over the grass at dusk.
export const moteV = /* glsl */ `
${COMMON}
attribute vec4 aR;uniform float uPx,uDusky;varying float vA;varying float vK;
void main(){vec3 p=aR.xyz*vec3(36.,1.,36.);float t=uTime*.25+aR.w*50.;p.xz+=vec2(sin(t+aR.x*9.),cos(t*.8+aR.z*9.))*1.6+uWind*uTime*.22*(.6+aR.w);p.xz=mod(p.xz-uCamMod,36.)-18.;
  float g=groundAt(p.xz,0);p.y=g+.25+aR.y*mix(5.,1.7,uDusky)+.35*sin(t*1.7)-uCam.y;float d=length(p),wood=max(0.,clipTex(tA,p.xz).w);
  float blink=pow(sat(.5+.5*sin(uTime*(1.1+aR.x)+aR.w*60.)),3.);vK=uDusky;vA=mix((.16+.55*pow(sat(dot(p/d,uLight)*.5+.5),6.))*softSand(p.xz,p.y+uCam.y)*(1.-uNight),blink*step(aR.w,.35),uDusky)*(1.-smoothstep(12.,18.,length(p.xz)))*smoothstep(.6,2.,d);
  gl_PointSize=uPx*clamp(mix(9.,26.,uDusky)/d,1.3,9.);gl_Position=vA>.01?projectionMatrix*viewMatrix*vec4(p,1.):vec4(0.,0.,2.,1.);}`;
export const moteF = `varying float vA,vK;void main(){float a=exp(-dot(gl_PointCoord-.5,gl_PointCoord-.5)*18.);gl_FragColor=vec4(mix(vec3(1.,.96,.80)*.6,vec3(.72,1.,.30),vK)*a*vA,0.);}`;
// Rain: streaks that fall past the eye.
export const rainV = /* glsl */ `
${COMMON}
attribute vec4 aR;uniform float uRain;varying float vA;
void main(){const float B=22.;vec3 p=aR.xyz*B;p.y-=uTime*(9.+3.*aR.w);p.xz+=uWind*uTime*2.2;p=mod(p-vec3(uCamMod.x,uCam.y,uCamMod.y),B)-B*.5;
  float g=groundAt(p.xz,0)-uCam.y;vec3 f=normalize(vec3(uWind.x*.22,-1.,uWind.y*.22)),s=normalize(cross(f,normalize(p)));p+=f*position.y*.42+s*position.x*(.0035+.0007*length(p));
  vA=uRain*step(aR.w,uRain*1.2)*(1.-smoothstep(7.,11.,length(p.xz)))*smoothstep(.5,2.,length(p))*step(g,p.y);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`;
export const rainF = `${FRAG}
varying float vA;void main(){gl_FragColor=vec4(film(uAmbUp*.55+uLightCol*.05),vA*.30);}`;
// Birds: a body and two wings that beat. aWing: how far out on a wing this point is, and which side.
export const birdV = /* glsl */ `
${COMMON}
uniform vec3 uFrom;uniform float uHorizon;attribute vec2 aWing;attribute vec4 aAt,aHow;attribute vec2 aFold; // where, size | which way, climb, lean, wing beat | folded, colour
varying vec3 vN,vP;varying vec2 vK;
void main(){
  vec3 p=position,n=normal;float k=aWing.x,b=sin(aHow.w)*.95,b2=sin(aHow.w-.9)*.7;float open=1.-aFold.x;
  vec3 w=p;k*=.82;float m=min(k,.45),o=max(0.,k-.45);w.x=aWing.y*(.05+m*cos(b)*1.+o*cos(b+b2*.6));w.y+=m*sin(b)+o*sin(b+b2*.6);
  vec3 f=vec3(aWing.y*(.055-.02*k),.045-.05*k,p.z*.6+.10+k*.34);if(k>0.)p=mix(f,w,open);n=k>0.?normalize(vec3(-sin(b)*aWing.y,cos(b),0.)):n;
  float cr=cos(aHow.z),sr=sin(aHow.z),cp=cos(aHow.y),sp=sin(aHow.y),cy=cos(aHow.x),sy=sin(aHow.x);
  #define TURN(v) v=vec3(cr*v.x-sr*v.y,sr*v.x+cr*v.y,v.z);v=vec3(v.x,cp*v.y-sp*v.z,sp*v.y+cp*v.z);v=vec3(cy*v.x+sy*v.z,v.y,-sy*v.x+cy*v.z);
  TURN(p) TURN(n) vP=aAt.xyz+uFrom+p*aAt.w;vN=n;vK=vec2(aFold.y,k);gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);
}`;
export const birdF = /* glsl */ `
${FRAG}
varying vec3 vN,vP;varying vec2 vK;
void main(){vec3 V=-normalize(vP),n=normalize(vN);if(dot(n,V)<0.)n=-n;vec3 alb=vK.x<.5?mix(vec3(.62,.61,.57),vec3(.10,.10,.11),smoothstep(.62,.8,vK.y)):vK.x<1.5?mix(vec3(.045,.05,.065),vec3(.02),vK.y):mix(vec3(.30,.10,.03),vec3(.03,.10,.16),vK.y);
  float s=softSand(vP.xz,vP.y+uCam.y),nl=dot(n,uLight);vec3 c=alb*(uLightCol*s*(sat(nl)*.34+sat(-nl)*.10*vK.y)+mix(uAmbSide,uAmbUp,sat(n.y*.5+.5))*.40);gl_FragColor=vec4(film(air(c,vP)),1.);}`;
