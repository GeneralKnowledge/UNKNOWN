// What people make and wear, and the people themselves when there are many of them.
import { COMMON, FRAG, heat } from './glsl.js';

// Lit by sun and sky, and after dark by the nearest fire.
const LIT = /* glsl */`
uniform vec4 uFire; // where the nearest fire is, and how strong
vec3 lit(vec3 alb,vec3 n,vec3 face,vec3 p,float soft){
  float sh=softSand(p.xz,p.y+uCam.y);if(sh>0.)sh*=builtShadow(p,face);float nl=dot(n,uLight);
  vec3 c=alb*uLightCol*sh*(sat(nl)*.33+soft*sat(-nl)*.05);c+=alb*mix(uAmbSide,uAmbUp,sat(n.y*.5+.5))*.40+alb*flash(n)+alb*uLightCol*max(uLight.y,0.)*.035;
  vec3 q=uFire.xyz-p;float r2=dot(q,q);c+=alb*vec3(1.,.42,.12)*uFire.w*(.25+.75*sat(dot(n,q/sqrt(r2+.01))))/(1.+r2*.16);return c;
}`;
// Things built by hand from Mason blocks. The stuff: 0 field stone, 1 daub, 2 timber, 3 thatch, 4 burnt wood, 5 a lit window or a fire, 6 straw, 7 iron, 8 earth, 10 and up cloth in the colours of a people.
export const homeV = /* glsl */`
${COMMON}
uniform float uHorizon;attribute vec4 aFace,aMat;varying vec3 vP,vN,vL;varying vec4 vF;flat varying vec4 vM;
void main(){
  vec3 lp=position;vL=lp;
  #ifdef FLAG
  float k=max(0.,-lp.y);lp.z+=k*k*.10*(uGust*1.4+.5*sin(uTime*1.7+k*1.4+aMat.z*9.)*(.3+uGust))+.05*k*sin(uTime*4.1-k*3.);lp.x+=k*.05*sin(uTime*1.1+aMat.z*20.);
  #endif
  vec4 wp=modelMatrix*vec4(lp,1.);vP=wp.xyz;vN=mat3(modelMatrix)*normal;vF=aFace;vM=aMat;vec4 mv=viewMatrix*wp;gl_Position=projectionMatrix*mv;
}`;
export const homeF = /* glsl */`
${FRAG}
${LIT}
varying vec3 vP,vN,vL;varying vec4 vF;flat varying vec4 vM;uniform vec3 uFolk[4];uniform float uHome;
float signOf(vec2 p,float k){ // what each people paints on its cloth
  if(k<.5){float w=.07*sin(p.x*9.);return min(min(abs(p.y-.35+w),abs(p.y+w)),abs(p.y+.35+w))-.055;}
  if(k<1.5){float r=abs(length(p)-.42)-.07;return max(min(r,max(abs(p.x)-.06,abs(p.y)-.75)),-max(abs(p.x)-.14,abs(p.y-.42)-.10));}
  if(k<2.5){vec2 q=vec2(abs(p.x)+.34,p.y);return max(length(q)-.66,.035-abs(p.x)*1.);}
  return abs(abs(p.x)+abs(p.y)-.5)-.06;
}
void main(){
  float d=length(vP),id=vM.x;vec3 V=-vP/d,g=normalize(vN),n=g;if(dot(n,V)<0.&&id>9.5)n=g=-n;vec2 uv=vF.xy;float sd=vM.z,near=1.-smoothstep(12.,60.,d);
  vec3 t=normalize(abs(g.y)>.9?vec3(1.,0.,0.):cross(vec3(0.,1.,0.),g)),b=cross(g,t);
  vec4 n1=texture2D(tN,uv/9.+sd*7.),n2=texture2D(tN,uv/1.7+sd*3.),n3=texture2D(tN,uv*2.3+sd);vec3 alb;vec2 bump=vec2(0.);float soft=0.,foot=exp(-max(vL.y,0.)*1.6);
  if(id<.5){ // whatever stones the field gave up, laid dry
    float r=floor(uv.y/.27+n2.x*.35);vec2 q=vec2(uv.x/.46+hash11(r+sd*31.)*7.+n2.y*.25,uv.y/.27+n2.x*.35);vec2 i=floor(q),f=fract(q);float h=hash12(i+sd*57.),e=min(min(f.x,1.-f.x)*1.7,min(f.y,1.-f.y));
    alb=mix(vec3(.13,.12,.10),vec3(.33,.30,.25),h)*(.7+.6*n3.x);alb*=.35+.65*smoothstep(.0,.13,e);bump=(f-.5)*smoothstep(.22,.0,e)*1.1*near+(n3.zw-.5)*.5*near;alb=mix(alb,vec3(.075,.10,.035),smoothstep(.45,.75,n1.x+foot*.35)*.7);
  }else if(id<1.5){alb=mix(vec3(.33,.27,.19),vec3(.47,.41,.31),n1.x)*(.82+.3*n2.x);alb*=1.-.45*foot*smoothstep(.3,.7,n2.y+.2);alb*=1.-.3*smoothstep(.62,.66,n2.x)*near;bump=(n2.zw-.5)*.35+(n3.zw-.5)*.2*near;}
  else if(id<2.5||id>3.5&&id<4.5){bool along=vF.w>vF.z*2.;vec2 q=along?uv.yx:uv;float gr=texture2D(tN,vec2(q.x*.12+sd*5.,q.y*2.4+sd*9.)).x,p=fract(q.y/.21+sd);alb=mix(vec3(.10,.070,.042),vec3(.25,.185,.115),gr*.7+n1.x*.4);alb*=.55+.45*smoothstep(.0,.10,min(p,1.-p));alb=mix(alb,vec3(dot(alb,vec3(.33)))*1.15,.45);bump=vec2(0.,gr-.5)*.7*near;if(id>3.)alb=vec3(.018,.016,.015)*(.6+1.2*gr);}
  else if(id<3.5){float s=texture2D(tN,vec2(uv.x*1.9+sd*3.,uv.y*.16+sd)).x,l=fract(uv.y/.62+n2.x*.22);alb=mix(vec3(.15,.115,.060),vec3(.40,.315,.165),s*.75+n1.x*.3);alb*=.62+.38*smoothstep(.0,.30,l);alb=mix(alb,vec3(.09,.115,.035),smoothstep(.55,.85,n1.y+.15*n2.x)*.75);bump=vec2(s-.5,.25*(l-.5))*.9*near;soft=.3;}
  else if(id<5.5){vec3 c=vec3(1.,.46,.13)*(.55+.45*n2.x)*uHome*(.9+.1*sin(uTime*7.+sd*40.))*.55+lit(vec3(.03),n,g,vP,0.);gl_FragColor=vec4(film(air(c,vP)),1.);return;}
  else if(id<6.5){alb=mix(vec3(.24,.18,.08),vec3(.46,.36,.17),n2.x*.6+n3.x*.4);bump=(n3.zw-.5)*.9*near;soft=.3;}
  else if(id<7.5){alb=mix(vec3(.10,.10,.105),vec3(.19,.10,.055),smoothstep(.4,.7,n2.x));}
  else if(id<8.5){alb=mix(vec3(.085,.058,.034),vec3(.15,.105,.062),n2.x)*(.7+.6*n3.x);bump=(n2.zw-.5)*.8;}
  else{int k=int(id-9.5);alb=uFolk[k];vec2 q=uv/vF.zw*vec2(1.,2.)-vec2(0.,1.);q.y*=vF.w/vF.z*.5;
    #ifdef FLAG
    q=vec2(vL.x/.5,(vL.y+1.15)/.5);
    #endif
    float s=signOf(q,float(k));alb=mix(alb,k==1?vec3(.40,.17,.06):vec3(.55,.50,.36),1.-smoothstep(-.02,.02,s));alb*=.75+.5*n1.x;alb*=.94+.10*sin(uv.x*300.)*sin(uv.y*300.)*near;soft=1.;}
  n=normalize(n+t*bump.x+b*bump.y);gl_FragColor=vec4(film(air(lit(alb,n,g,vP,soft)*(1.-.35*foot*step(id,4.)),vP)),1.);
}`;

// Many people at once, each posed by the graphics card. Bones: 0 body, 1 2 thighs, 3 4 shins, 5 6 upper arms, 7 8 forearms, 9 head,
// 10 a tool, 11 a spear, 12 a pack, 13 a basket. Forward is -z.
const POSE = /* glsl */`
${COMMON}
uniform vec3 uFrom;uniform float uHorizon;
attribute vec4 aSkin; // bone, stuff, across, along
attribute vec4 aAt,aHow,aDo,aWho; // where, how tall | heading, where in the step, how fast 0..1.6, stoop | working, sitting, what is carried, seed | people, tone, hood, turn of the head
varying vec3 vP,vN,vL;varying vec4 vF;flat varying vec4 vM;
void rot(inout vec3 p,inout vec3 n,vec2 at,float a){float c=cos(a),s=sin(a);p.yz-=at;p.yz=vec2(c*p.y-s*p.z,s*p.y+c*p.z);p.yz+=at;n.yz=vec2(c*n.y-s*n.z,s*n.y+c*n.z);} // above 0 swings what hangs forward
bool pose(out vec3 P,out vec3 N){
  vec3 p=position,n=normal;float b=aSkin.x,w=aHow.z,ph=aHow.y,W=aDo.x,S=aDo.y,g=aDo.z;
  if(b>9.5&&abs(b-10.-g)>.5&&b<14.)return false;
  float side=mod(b,2.)>.5?-1.:1.,s=sin(ph)*side,c=cos(ph)*side; // odd bones are on the left
  float beat=uTime*2.6+aDo.w*40.,up=.5+.5*sin(beat);up=up*up*(3.-2.*up);float idle=sin(uTime*1.3+aDo.w*30.)*(1.-min(w,1.));
  if(b>.5&&b<4.5){float th=.46*w*s+1.45*S-.10*W*side,kn=.10*w+.95*min(w,1.3)*max(0.,c)+1.50*S+.18*W;if(b>2.5)rot(p,n,vec2(.47,0.),-kn);rot(p,n,vec2(.92,0.),th);}
  else{
    if(b>4.5&&b<8.5||b>9.5&&b<11.5){bool right=b>9.5||side>0.;float s1=b>9.5?sin(ph):s;float ua=-.42*w*s1+.05*idle,fa=.22+.45*w*max(0.,-s1)+.2*max(0.,w-1.);
      if(right&&g>.5&&g<1.5){ua=ua*.4+.09;fa=.9;}
      ua=mix(ua,mix(.55,2.35,up),W);fa=mix(fa,mix(.25,.9,up),W);ua=mix(ua,.55+.1*idle,S);fa=mix(fa,1.1,S);
      if(b>6.5)rot(p,n,vec2(1.13,0.),fa);rot(p,n,vec2(1.40,0.),ua);if(W>0.)p.x*=1.-.55*W*step(6.5,b)*step(abs(p.x),.4)*step(b,9.);}
    if(b>8.5&&b<9.5){float a=aWho.w,cc=cos(a),ss=sin(a);p.xz=vec2(cc*p.x+ss*p.z,-ss*p.x+cc*p.z);n.xz=vec2(cc*n.x+ss*n.z,-ss*n.x+cc*n.z);if(aWho.z<.5&&aSkin.y>4.5)p=mix(p,vec3(0.,1.62,.01),.12);}
    float le=aHow.w+.05*w+.10*max(0.,w-1.)+W*mix(.62,.12,up)+.18*S;rot(p,n,vec2(.92,0.),-le);
  }
  p.y+=.022*w*abs(cos(ph))-.02*w-.50*S;p*=aAt.w;float q=aHow.x,cy=cos(q),sy=sin(q);P=vec3(cy*p.x+sy*p.z,p.y,-sy*p.x+cy*p.z)+aAt.xyz+uFrom;N=vec3(cy*n.x+sy*n.z,n.y,-sy*n.x+cy*n.z);vL=p;return true;
}`;
export const crowdV = POSE + /* glsl */`
void main(){vec3 P,N;if(!pose(P,N)){gl_Position=vec4(0.,0.,2.,1.);return;}vP=P;vN=N;vF=vec4(aSkin.zw,aWho.y,aDo.w);vM=vec4(aSkin.y,aWho.x,aWho.z,0.);gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);}`;
export const crowdF = /* glsl */`
${FRAG}
${LIT}
varying vec3 vP,vN,vL;varying vec4 vF;flat varying vec4 vM;uniform vec3 uFolk[4];
void main(){
  float d=length(vP),id=vM.x,tone=vF.z;vec3 V=-vP/d,n=normalize(vN);if(dot(n,V)<0.)n=-n;vec4 n1=texture2D(tN,vF.xy*1.4+vF.w*7.),n2=texture2D(tN,vF.xy*6.+vF.w);
  vec3 folk=uFolk[int(vM.y+.5)],alb=id<.5?mix(folk,vec3(.30,.25,.18),.15+.35*fract(tone*7.3)):id<1.5?mix(vec3(.12,.095,.07),vec3(.26,.21,.15),fract(tone*3.7)):id<2.5?mix(vec3(.36,.22,.14),vec3(.13,.075,.05),fract(tone*5.1)):id<3.5?vec3(.085,.058,.042):id<4.5?mix(vec3(.22,.165,.10),vec3(.30,.24,.15),n1.x):vM.z>.5?folk*.8:mix(vec3(.05,.035,.025),vec3(.20,.13,.07),fract(tone*9.1));
  if(id>5.5)alb=vec3(.16,.155,.15);alb*=(.72+.56*n1.x)*(.88+.24*n2.x);float hem=smoothstep(.6,0.,vL.y);alb=mix(alb,vec3(.13,.10,.065),hem*.45*step(id,3.5));
  vec3 c=lit(alb,n,normalize(vN),vP,step(id,.5));c*=.72+.28*smoothstep(0.,.9,vL.y);gl_FragColor=vec4(film(air(c,vP)),1.);
}`;
export const crowdShadeV = POSE + `void main(){vec3 P,N;if(!pose(P,N)){gl_Position=vec4(0.,0.,2.,1.);return;}gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);}`;
export const glowV = /* glsl */`
${COMMON}
uniform vec3 uFrom;attribute vec4 aAt;attribute float aSeed;varying vec2 vQ;varying float vA;
void main(){vec3 c=aAt.xyz+uFrom,v=normalize(c),r=normalize(vec3(-v.z,0.,v.x));vQ=position.xy;vA=aSeed*(.9+.1*sin(uTime*8.+aAt.x));gl_Position=projectionMatrix*viewMatrix*vec4(c-v*.6+(r*position.x+vec3(0.,1.,0.)*position.y)*aAt.w,1.);}`;
export const glowF = `varying vec2 vQ;varying float vA;void main(){float r=dot(vQ,vQ);float a=max(0.,exp(-r*3.5)*.55+exp(-r*40.)-.018)*vA;gl_FragColor=vec4(vec3(1.,.50,.16)*a,0.);}`;
