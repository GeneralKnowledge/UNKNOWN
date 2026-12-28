// What people make and wear, and the people themselves when there are many of them.
import { COMMON, FRAG, SIGNS } from './glsl.js';

// An open hand, the fingers up: below 0 inside it. p: about -1 to 1.
export const HAND = /* glsl */ `
float finger(vec2 p,vec2 a,vec2 b,float r){vec2 q=p-a,v=b-a;return length(q-v*clamp(dot(q,v)/dot(v,v),0.,1.))-r;}
float handSign(vec2 p){float d=length((p-vec2(0.,-.24))*vec2(1.,.86))-.31;d=min(d,finger(p,vec2(-.20,-.10),vec2(-.36,.40),.070));d=min(d,finger(p,vec2(-.08,0.),vec2(-.13,.62),.075));d=min(d,finger(p,vec2(.06,0.),vec2(.10,.66),.075));d=min(d,finger(p,vec2(.19,-.06),vec2(.33,.50),.070));d=min(d,finger(p,vec2(.20,-.34),vec2(.58,.02),.080));return max(d,.085-length(p-vec2(0.,-.24)));}`;

// Lit by sun and sky, and after dark by the nearest fire.
const LIT = /* glsl */ `
uniform vec4 uFire; // where the nearest fire is, and how strong
uniform vec3 uBounce; // the colour and strength of sunlight coming back up off the ground
vec3 lit(vec3 alb,vec3 n,vec3 face,vec3 p,float soft){
  float sh=softSand(p.xz,p.y+uCam.y);if(sh>0.)sh*=builtShadow(p,face);float nl=dot(n,uLight);
  vec3 c=alb*uLightCol*sh*(sat(nl)*.33+soft*sat(-nl)*.05);c+=alb*mix(uAmbSide,uAmbUp,sat(n.y*.5+.5))*.40+alb*flash(n)+alb*uLightCol*max(uLight.y,0.)*uBounce*(1.-.45*n.y);
  vec3 q=uFire.xyz-p;float r2=dot(q,q);vec3 w=alb*vec3(1.,.42,.12)*uFire.w*(.25+.75*sat(dot(n,q/sqrt(r2+.01))))/(1.+r2*.16)*exp(-r2*.004);float a=dot(w,vec3(1.));gBlue*=1.-a/(a+dot(c,vec3(1.))+1e-6);return c+w;
}`;
// Things built by hand from Mason blocks. The stuff: 0 field stone, 1 daub, 2 timber, 3 thatch, 4 burnt wood, 5 a lit window or a fire, 6 straw, 7 iron, 8 earth, 9 stone dressed by the old builders, 10 and up cloth in the colours of a people.
export const homeV = /* glsl */ `
${COMMON}
uniform float uHorizon;attribute vec4 aFace,aMat;varying vec3 vP,vN,vL;varying vec4 vF;flat varying vec4 vM;
void main(){
  vec3 lp=position,ln=normal;vL=lp;
  #ifdef USE_INSTANCING
  lp=(instanceMatrix*vec4(position,1.)).xyz;ln=normalize(mat3(instanceMatrix)*normal);vL=position;
  #endif
  #ifdef FLAG
  float k=max(0.,-lp.y);lp.z+=k*k*.10*(uGust*1.4+.5*sin(uTime*1.7+k*1.4+aMat.z*9.)*(.3+uGust))+.05*k*sin(uTime*4.1-k*3.);lp.x+=k*.05*sin(uTime*1.1+aMat.z*20.);
  #endif
  vec4 wp=modelMatrix*vec4(lp,1.);vP=wp.xyz;vN=mat3(modelMatrix)*ln;vF=aFace;vM=aMat;vec4 mv=viewMatrix*wp;gl_Position=projectionMatrix*mv;
}`;
export const homeF = /* glsl */ `
${FRAG}
${LIT}
varying vec3 vP,vN,vL;varying vec4 vF;flat varying vec4 vM;uniform vec3 uFolk[FOLKS];uniform float uHome;
uniform float uBare; // how much mud has come off the walls
uniform vec3 uOld,uDaub; // the colour of the old stone here, and of the mud people build with
${SIGNS}
${HAND}
float seg(vec2 p,vec2 a,vec2 b){vec2 q=p-a,v=b-a;return length(q-v*sat(dot(q,v)/dot(v,v)));}
// What somebody with a nail, a coal or a wet hand has left on a wall. One in three squares has something. x: how much, y: which colour.
vec2 scrawl(vec2 uv,float sd){
  vec2 q=uv/1.15+sd*vec2(17.,3.);q.x+=.37*mod(floor(q.y),2.);vec2 i=floor(q),p=fract(q)-.5;float h=hash12(i+sd*71.),k=fract(h*37.7);if(h>.27)return vec2(0.);p-=(vec2(fract(h*211.),fract(h*173.))-.5)*.36;p*=1.15;
  float a=(fract(h*91.)-.5)*.7,c=cos(a),s=sin(a);p=mat2(c,-s,s,c)*p*(1.1+.9*fract(h*53.));float d=9.,w=.012;
  if(k<.24){float n=floor(fract(h*311.)*6.)+3.,x=p.x/.075+n*.5,j=clamp(floor(x),0.,n-1.);d=abs(x-j-.5)*.075+max(0.,abs(p.y)-.13)*2.;if(n>4.)d=min(d,seg(p,vec2(-.22,-.12),vec2(.18,.12)));} // somebody was counting
  else if(k<.44){d=min(abs(length(p-vec2(0.,.21))-.055),seg(p,vec2(0.,.15),vec2(0.,-.06)));d=min(d,min(seg(p,vec2(0.,-.06),vec2(-.08,-.25)),seg(p,vec2(0.,-.06),vec2(.08,-.25))));d=min(d,seg(p,vec2(0.,.09),vec2(.13,.09+.14*sign(fract(h*7.)-.5))));d=min(d,seg(p,vec2(0.,.09),vec2(-.12,.0)));if(fract(h*19.)>.6)d=min(d,seg(p,vec2(.13,-.1),vec2(.13,.3)));}
  else if(k<.56){float r=length(p),t=atan(p.y,p.x)/6.2831853;d=abs(fract(r/.075-t)-.5)*.075+max(0.,r-.26);}
  else if(k<.70){d=length(p*vec2(1.,.85))-.085;for(int f=0;f<5;f++){float t=1.05+float(f)*.30-.25;if(f==0)t=.35;d=min(d,seg(p,vec2(cos(t),sin(t))*.08,vec2(cos(t),sin(t))*(f==0?.17:.23))-.018);}w=.006;return vec2((1.-smoothstep(w,w+.015,d))*smoothstep(.2,.55,texture2D(tN,uv*1.3).x),k*9.);}
  else if(k<.86)d=sign1(p*1.25,fract(h*777.))+.004;
  else{d=min(seg(p,vec2(-.2,-.2),vec2(.2,.2)),seg(p,vec2(-.2,.2),vec2(.2,-.2)));w=.02;}
  return vec2((1.-smoothstep(w,w+.012,d))*smoothstep(.22,.5,texture2D(tN,uv*2.3+sd).x),fract(h*131.)*3.);
}
float signOf(vec2 p,float k){ // what each people paints on its cloth
  if(k<.5){float w=.07*sin(p.x*9.);return min(min(abs(p.y-.35+w),abs(p.y+w)),abs(p.y+.35+w))-.055;}
  if(k<1.5){float r=abs(length(p)-.42)-.07;return max(min(r,max(abs(p.x)-.06,abs(p.y)-.75)),-max(abs(p.x)-.14,abs(p.y-.42)-.10));}
  if(k<2.5){vec2 q=vec2(abs(p.x)+.34,p.y);return max(length(q)-.66,.035-abs(p.x)*1.);}
  if(k<3.5)return abs(abs(p.x)+abs(p.y)-.5)-.06;
  if(k<4.5){float a=atan(p.y,p.x);return max(length(p)-.22-.30*step(.5,fract(a*1.2732)),.10-length(p));}
  if(k<5.5)return min(max(abs(p.x)-.07,abs(p.y)-.62),max(abs(p.y-.2)-.07,abs(p.x)-.36));
  if(k<6.5){vec2 q=abs(p);return min(max(max(q.x,q.y)-.44,.32-max(q.x,q.y)),length(p)-.12);}
  if(k<7.5)return min(abs(length(p-vec2(0.,.2))-.24),abs(length(p+vec2(0.,.2))-.24))-.05;
  if(k>8.5)return handSign(p*1.05);
  return min(min(length(p-vec2(0.,.34)),length(p-vec2(-.32,-.2))),length(p-vec2(.32,-.2)))-.13;
}
void main(){
  float d=length(vP),id=vM.x;vec3 V=-vP/d,g=normalize(vN),n=g;if(dot(n,V)<0.&&id>9.5)n=g=-n;vec2 uv=vF.xy;float sd=vM.z,near=1.-smoothstep(12.,60.,d);
  vec3 t=normalize(abs(g.y)>.9?vec3(1.,0.,0.):cross(vec3(0.,1.,0.),g)),b=cross(g,t);
  vec4 n1=texture2D(tN,uv/9.+sd*7.),n2=texture2D(tN,uv/1.7+sd*3.),n3=texture2D(tN,uv*2.3+sd);vec3 alb;vec2 bump=vec2(0.);float glint=0.,soft=0.,foot=exp(-max(vL.y,0.)*1.6);
  if(id<.5&&vM.y<-.5){ // one whole stone, as the ice left it, with moss where the rain lies
    vec4 m1=texture2D(tN,uv/2.9+sd*5.);float crack=smoothstep(.045,.0,abs(n1.x-.5))*smoothstep(.45,.6,n2.y);alb=mix(vec3(.085,.084,.078),vec3(.205,.198,.178),n2.x*.55+n3.x*.45)*(.75+.5*n1.y);alb*=1.-.5*crack;alb=mix(alb,vec3(.27,.28,.21),smoothstep(.66,.74,n2.w*.5+n3.y*.5)*.5);
    float ms=smoothstep(.42,.72,m1.x*.75+.42*g.y+.22*foot+.12*n3.x);if(vM.y<-1.5){ms=0.;alb*=vec3(1.75,1.42,1.02);}alb=mix(alb,mix(vec3(.030,.052,.010),vec3(.085,.125,.022),n3.y),ms);bump=(n2.zw-.5)*.9*near+(n3.zw-.5)*.6*near;}
  else if(id<.5){ // whatever stones the field gave up, laid dry
    float r=floor(uv.y/.27+n2.x*.35);vec2 q=vec2(uv.x/.46+hash11(r+sd*31.)*7.+n2.y*.25,uv.y/.27+n2.x*.35);vec2 i=floor(q),f=fract(q);float h=hash12(i+sd*57.),e=min(min(f.x,1.-f.x)*1.7,min(f.y,1.-f.y));
    alb=mix(vec3(.13,.12,.10),vec3(.33,.30,.25),h)*(.7+.6*n3.x);alb*=.35+.65*smoothstep(.0,.13,e);bump=(f-.5)*smoothstep(.22,.0,e)*1.1*near+(n3.zw-.5)*.5*near;alb=mix(alb,vec3(.075,.10,.035),smoothstep(.45,.75,n1.x+foot*.35)*.7);
  }else if(id<1.5){vec4 m1=texture2D(tN,mat2(.8,.6,-.6,.8)*uv/5.3+sd*11.);float gone1=uBare*smoothstep(.60,.63,m1.x*.62+n1.y*.38+.10*foot+(n2.x-.5)*.10);alb=uDaub*mix(.80,1.2,n1.x)*(.86+.22*n2.x)*mix(.86,1.1,m1.y);alb*=1.-.45*foot*smoothstep(.3,.7,n2.y+.2);alb*=1.-.16*smoothstep(.5,.75,texture2D(tN,vec2(uv.x/1.3+sd,uv.y/11.)).x);bump=(n2.zw-.5)*.35+(n3.zw-.5)*.2*near;
    if(gone1>0.){vec2 q=vec2(uv.x/.42+.5*mod(floor(uv.y/.15),2.),uv.y/.15),f=fract(q);float h=hash12(floor(q)+sd*9.),e=min(min(f.x,1.-f.x)*2.6,min(f.y,1.-f.y));alb=mix(alb,uDaub*mix(.55,.95,h)*(.5+.5*smoothstep(.0,.16,e)),gone1*mix(.55,1.,near));bump=mix(bump,(f-.5)*smoothstep(.2,.0,e)*.9*near,gone1);alb*=1.-.35*gone1*(1.-gone1)*4.*near;}} // the bricks under it
  else if(id<2.5||id>3.5&&id<4.5){bool along=vF.w>vF.z*2.;vec2 q=along?uv.yx:uv;float gr=texture2D(tN,vec2(q.x*.12+sd*5.,q.y*2.4+sd*9.)).x,p=fract(q.y/.21+sd);alb=mix(vec3(.10,.070,.042),vec3(.25,.185,.115),gr*.7+n1.x*.4);alb*=.55+.45*smoothstep(.0,.10,min(p,1.-p));alb=mix(alb,vec3(dot(alb,vec3(.33)))*1.15,.45);bump=vec2(0.,gr-.5)*.7*near;if(id>3.)alb=vec3(.018,.016,.015)*(.6+1.2*gr);}
  else if(id<3.5){float s=texture2D(tN,vec2(uv.x*1.9+sd*3.,uv.y*.16+sd)).x,l=fract(uv.y/.62+n2.x*.22);alb=mix(vec3(.15,.115,.060),vec3(.40,.315,.165),s*.75+n1.x*.3);alb*=.62+.38*smoothstep(.0,.30,l);alb=mix(alb,vec3(.09,.115,.035),smoothstep(.55,.85,n1.y+.15*n2.x)*.75);bump=vec2(s-.5,.25*(l-.5))*.9*near;soft=.3;}
  else if(id<5.5){vec3 c=vec3(1.,.46,.13)*(.55+.45*n2.x)*uHome*(.9+.1*sin(uTime*7.+sd*40.))*.55/max(1.,uExp*.55)+lit(vec3(.03),n,g,vP,0.);gBlue=0.;gl_FragColor=vec4(film(air(c,vP)),1.);return;}
  else if(id<6.5){alb=mix(vec3(.24,.18,.08),vec3(.46,.36,.17),n2.x*.6+n3.x*.4);bump=(n3.zw-.5)*.9*near;soft=.3;}
  else if(id<7.5){float ru=smoothstep(.42,.66,n1.x*.6+n2.x*.4+.25*foot),big=step(1.2,vF.z+vF.w*.3);vec2 q=uv/vec2(1.3,1.05),f=fract(q);float e=min(min(f.x,1.-f.x)*1.3,min(f.y,1.-f.y)*1.05),rv=1.-smoothstep(.018,.03,length(vec2(fract(uv.x/.26)-.5,min(f.y,1.-f.y)*4.-.32)*.26));alb=mix(vec3(.20,.195,.19)*mix(.8,1.15,hash12(floor(q)+sd)*big+.5*(1.-big)),mix(vec3(.24,.115,.055),vec3(.13,.06,.035),n3.x),ru);alb*=1.-big*near*(.55*(1.-smoothstep(.0,.022,e))+.3*rv);alb*=1.-.3*smoothstep(.45,.8,texture2D(tN,vec2(uv.x*1.1+sd,uv.y/9.)).x);bump=(n2.zw-.5)*(.15+.5*ru)*near;glint=.7*(1.-ru);}
  else if(id>8.5&&id<9.5){ // squared, laid without mortar, and handled for a thousand years since
    float H=max(vM.y,.2),L=H*1.9,r=floor(uv.y/H),w=0.;vec2 i=vec2(0.),f=vec2(.5);if(vM.y>0.){float x=uv.x/L+.5*mod(r,2.)+.31*hash11(r+sd*13.);i=vec2(floor(x),r);f=vec2(fract(x),fract(uv.y/H));w=min(min(f.x,1.-f.x)*L,min(f.y,1.-f.y)*H);}else w=min(vF.z-abs(uv.x),min(uv.y,vF.w-uv.y));
    float h=hash12(i+sd*29.),lost=smoothstep(.60,.78,n1.y*.55+n2.y*.45);alb=uOld*mix(.72,1.15,h*.5+n1.x*.5)*(.80+.4*n3.x);alb*=.40+.60*smoothstep(.0,.035+.05*n2.x,w);alb*=mix(1.,.80,lost);bump=(n2.zw-.5)*(.5+.7*lost)*near+(n3.zw-.5)*.35*near;
    float c=h>.80&&w>.0?carve(uv+.5*h,.9,sd):0.;alb*=1.-.45*c*(1.-lost);alb=mix(alb,alb*vec3(.62,.58,.55),foot*.6*smoothstep(.3,.7,n1.x));}
  else if(id<8.5){alb=mix(vec3(.085,.058,.034),vec3(.15,.105,.062),n2.x)*(.7+.6*n3.x);bump=(n2.zw-.5)*.8;}
  else{int k=int(id-9.5);float kf=vM.w>0.?vM.w-1.:float(k);alb=uFolk[k];vec2 q=uv/vF.zw*vec2(1.,2.)-vec2(0.,1.);q.y*=vF.w/vF.z*.5;
    #ifdef FLAG
    q=vec2(vL.x/.5,(vL.y+1.15)/.5);
    #endif
    float s=vM.w>0.?signOf(q,kf):1.;alb=mix(alb,dot(alb,vec3(.33))<.085&&kf>.5&&kf<1.5?vec3(.40,.17,.06):dot(alb,vec3(.33))>.3?vec3(.10,.07,.06):vec3(.55,.50,.36),1.-smoothstep(-.02,.02,s));alb*=.75+.5*n1.x;alb*=.94+.10*sin(uv.x*300.)*sin(uv.y*300.)*near;soft=1.;}
  if(vM.w>0.&&id<9.5&&d<60.&&abs(g.y)<.6&&vL.y<2.6){vec2 k=scrawl(uv,sd);vec3 ink=k.y<1.?vec3(.025,.022,.02):k.y<2.?vec3(.30,.085,.035):vec3(.55,.53,.47);alb=mix(alb,ink,k.x*.8*(1.-smoothstep(30.,60.,d)));}
  n=normalize(n+t*bump.x+b*bump.y);vec3 c=lit(alb,n,g,vP,soft)*(1.-.35*foot*step(id,4.));if(glint>0.){c+=uLightCol*pow(sat(dot(n,normalize(uLight+V))),22.)*glint*.10*softSand(vP.xz,vP.y+uCam.y)+skyAt(reflect(-V,n))*glint*.05;}gl_FragColor=vec4(film(air(c,vP)),1.);
}`;

// Many people at once, each posed by the graphics card. Bones: 0 body, 1 2 thighs, 3 4 shins, 5 6 upper arms, 7 8 forearms, 9 head,
// 10 a tool, 11 a spear, 12 a pack, 13 a basket, 14 a sword; 20 a helmet, 21 plates on chest and shoulders, 22 a mask. Forward is -z.
const POSE = /* glsl */ `
${COMMON}
uniform vec3 uFrom;uniform float uHorizon;
attribute vec4 aSkin; // bone, stuff, across, along
attribute vec4 aAt,aHow,aDo,aWho; // where, how tall | heading, where in the step, how fast 0..1.6, stoop | working, sitting, what is carried, seed | people, tone, hood, turn of the head
varying vec3 vP,vN,vL;varying vec4 vF;flat varying vec4 vM;
void rot(inout vec3 p,inout vec3 n,vec2 at,float a){float c=cos(a),s=sin(a);p.yz-=at;p.yz=vec2(c*p.y-s*p.z,s*p.y+c*p.z);p.yz+=at;n.yz=vec2(c*n.y-s*n.z,s*n.y+c*n.z);} // above 0 swings what hangs forward
#ifdef MOVES
uniform highp sampler2D tPose;attribute vec3 aTwo; // the parts that carry this point, and how much the second does
void part(float b,int row,vec3 p,vec3 n,out vec3 P,out vec3 N){int c=int(b+.5)*2;vec4 q=texelFetch(tPose,ivec2(c,row),0);P=p+2.*cross(q.xyz,cross(q.xyz,p)+q.w*p)+texelFetch(tPose,ivec2(c+1,row),0).xyz;N=n+2.*cross(q.xyz,cross(q.xyz,n)+q.w*n);}
bool pose(out vec3 P,out vec3 N){
  float b=aSkin.x,wear=floor((aDo.z+1.)/16.),g=aDo.z-wear*16.;if(b>9.5&&b<19.5&&abs(b-10.-g)>.5)return false;if(b>19.5&&mod(floor(wear/exp2(b-20.)),2.)<.5)return false;
  vec3 p=position,n=normal,q,m;if(b>8.5&&b<9.5&&abs(aWho.z-1.)>.5&&aSkin.y>4.5&&aSkin.y<5.5)p=mix(p,vec3(0.,1.62,.01),.12);
  #ifdef TABLE
  int row=int(aHow.y+.5);
  #else
  int row=gl_InstanceID;
  #endif
  part(aTwo.x,row,p,n,q,m);if(aTwo.z>0.){vec3 q2,m2;part(aTwo.y,row,p,n,q2,m2);q=mix(q,q2,aTwo.z);m=mix(m,m2,aTwo.z);}
  vL=p;q*=aAt.w;float y=aHow.x,cy=cos(y),sy=sin(y);P=vec3(cy*q.x+sy*q.z,q.y,-sy*q.x+cy*q.z)+aAt.xyz+uFrom;N=vec3(cy*m.x+sy*m.z,m.y,-sy*m.x+cy*m.z);return true;
}
#else
bool pose(out vec3 P,out vec3 N){
  vec3 p=position,n=normal;float b=aSkin.x,w=aHow.z,ph=aHow.y,W=min(aDo.x,1.),D=max(0.,aDo.x-1.),S=aDo.y,wear=floor((aDo.z+1.)/16.),g=aDo.z-wear*16.; // D: down on the ground
  if(b>9.5&&b<19.5&&abs(b-10.-g)>.5)return false;if(b>19.5){float bit=b-20.;if(mod(floor(wear/exp2(bit)),2.)<.5)return false;b=bit>.5&&bit<1.5?0.:9.;}W*=1.-D;
  float side=mod(b,2.)>.5?-1.:1.,s=sin(ph)*side,c=cos(ph)*side; // odd bones are on the left
  float beat=uTime*2.6+aDo.w*40.,up=.5+.5*sin(beat);up=up*up*(3.-2.*up);float idle=sin(uTime*1.3+aDo.w*30.)*(1.-min(w,1.));
  if(b>.5&&b<4.5){float th=.46*w*s+1.45*S-.10*W*side,kn=.10*w+.95*min(w,1.3)*max(0.,c)+1.50*S+.18*W;if(b>2.5)rot(p,n,vec2(.47,0.),-kn);rot(p,n,vec2(.92,0.),th);}
  else{
    if(b>4.5&&b<8.5||b>9.5&&b<11.5||b>13.5&&b<14.5){bool right=b>9.5||side>0.;float s1=b>9.5?sin(ph):s;float ua=-.42*w*s1+.05*idle,fa=.22+.45*w*max(0.,-s1)+.2*max(0.,w-1.);
      if(right&&g>.5&&g<1.5){ua=ua*.4+.09;fa=.9;}
      if(right&&g>3.5){ua=ua*.5+.2;fa=.75;}ua=mix(ua,mix(.55,2.35,up),right||g<3.5?W:W*.3);fa=mix(fa,mix(.25,.9,up),W);ua=mix(ua,.55+.1*idle,S);fa=mix(fa,1.1,S);
      if(b>6.5)rot(p,n,vec2(1.13,0.),fa);rot(p,n,vec2(1.40,0.),ua);if(W>0.&&g<3.5)p.x*=1.-.55*W*step(6.5,b)*step(abs(p.x),.4)*step(b,9.);}
    if(b>8.5&&b<9.5){float a=aWho.w,cc=cos(a),ss=sin(a);p.xz=vec2(cc*p.x+ss*p.z,-ss*p.x+cc*p.z);n.xz=vec2(cc*n.x+ss*n.z,-ss*n.x+cc*n.z);if(abs(aWho.z-1.)>.5&&aSkin.y>4.5&&aSkin.y<5.5)p=mix(p,vec3(0.,1.62,.01),.12);}
    float le=aHow.w+.05*w+.10*max(0.,w-1.)+W*mix(.62,.12,up)+.18*S;rot(p,n,vec2(.92,0.),-le);
  }
  if(aWho.z>3.5){if(b<.5&&aSkin.y<.5&&position.y<.99){float k=(.99-position.y)/.43*(1.-S)*(1.-D);p.y-=.50*k;p.xz*=1.+.30*k;p.z+=.055*w*sin(ph)*k;}if(aSkin.y>4.5&&aSkin.y<5.5)p=(p-vec3(0.,1.62,.02))*vec3(1.22,1.13,1.24)+vec3(0.,1.62,-.012);} // a robe to the ground, and a deep hood
  p.y+=.022*w*abs(cos(ph))-.02*w-.50*S;if(D>0.){float a=1.45*D,c=cos(a),s=sin(a);p.yz=vec2(c*p.y-s*p.z,s*p.y+c*p.z);p.y+=.12*D;n.yz=vec2(c*n.y-s*n.z,s*n.y+c*n.z);}p*=aAt.w;float q=aHow.x,cy=cos(q),sy=sin(q);P=vec3(cy*p.x+sy*p.z,p.y,-sy*p.x+cy*p.z)+aAt.xyz+uFrom;N=vec3(cy*n.x+sy*n.z,n.y,-sy*n.x+cy*n.z);vL=p;return true;
}
#endif
`;
export const crowdV =
  POSE +
  /* glsl */ `
void main(){vec3 P,N;if(!pose(P,N)){gl_Position=vec4(0.,0.,2.,1.);return;}vP=P;vN=N;vF=vec4(aSkin.zw,aWho.y,aDo.w);vM=vec4(aSkin.y,aWho.x,aWho.z,0.);gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);}`;
export const crowdF = /* glsl */ `
${FRAG}
${LIT}
${HAND}
varying vec3 vP,vN,vL;varying vec4 vF;flat varying vec4 vM;uniform vec3 uFolk[FOLKS];
void main(){
  float d=length(vP),id=vM.x,tone=vF.z;vec3 V=-vP/d,n=normalize(vN);if(dot(n,V)<0.)n=-n;vec4 n1=texture2D(tN,vF.xy*1.4+vF.w*7.),n2=texture2D(tN,vF.xy*6.+vF.w);
  vec3 folk=uFolk[int(vM.y+.5)],alb=id<.5?mix(folk,vec3(.30,.25,.18),.15+.35*fract(tone*7.3)):id<1.5?mix(vec3(.12,.095,.07),vec3(.26,.21,.15),fract(tone*3.7)):id<2.5?mix(vec3(.36,.22,.14),vec3(.13,.075,.05),fract(tone*5.1)):id<3.5?vec3(.085,.058,.042):id<4.5?mix(vec3(.22,.165,.10),vec3(.30,.24,.15),n1.x):vM.z>.5?folk*.8:mix(vec3(.05,.035,.025),vec3(.20,.13,.07),fract(tone*9.1));
  float kind=vM.z,glint=0.;if(id>5.5)alb=vec3(.16,.155,.15);
  if(kind>1.5&&kind<2.5){ // a machine: worn plate, joints of dark iron, a light behind the face
    if(id<.5&&vL.y>.95||id>.5&&id<3.5){alb=mix(vec3(.20,.195,.185),vec3(.26,.13,.065),smoothstep(.35,.75,n1.x+.25*fract(tone*5.)));alb*=.45+.55*smoothstep(.0,.08,abs(fract(vF.y*6.)-.5));glint=.6;}
    if(id>1.5&&id<2.5&&vL.y>1.3){float a=abs(vF.x-.75);if(a<.12&&abs(vF.y-1.66)<.018){gl_FragColor=vec4(film(air(vec3(1.,.55,.15)*.8,vP)),1.);return;}}}
  if(kind>3.5&&(id<1.5||id>2.5&&id<3.5&&vL.y>.6||id>4.5&&id<5.5)){alb=folk*(.88+.24*fract(tone*7.3));if(id<.5&&abs(vL.x)<.155&&vL.y>1.&&vL.y<1.45){float s=handSign(vec2(vL.x,vL.y-1.235)/.155);alb=mix(alb,vec3(.55,.50,.36),1.-smoothstep(-.04,.04,s));}} // everybody in the one colour, with the open hand on it
  if(kind>2.5&&kind<3.5){alb=id<.5?mix(vec3(.42,.38,.31),folk,.25):id>1.5&&id<2.5&&vL.y>1.3?vec3(.36,.24,.08):alb;if(id>1.5&&id<2.5)glint=1.;} // the old ones, in pale robes, with faces of gilded metal
  if(id>5.5)glint=.8;alb*=(.72+.56*n1.x)*(.88+.24*n2.x);float hem=smoothstep(.6,0.,vL.y);alb=mix(alb,vec3(.13,.10,.065),hem*.45*step(id,3.5));
  vec3 c=lit(alb,n,normalize(vN),vP,step(id,.5));if(glint>0.){vec3 h=normalize(uLight+V);c+=uLightCol*pow(sat(dot(n,h)),26.)*glint*.16*softSand(vP.xz,vP.y+uCam.y)+skyAt(reflect(-V,n))*glint*.07;}c*=.72+.28*smoothstep(0.,.9,vL.y);gl_FragColor=vec4(film(air(c,vP)),1.);
}`;
export const crowdShadeV =
  POSE +
  `void main(){vec3 P,N;if(!pose(P,N)){gl_Position=vec4(0.,0.,2.,1.);return;}gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);}`;
export const glowV = /* glsl */ `
${COMMON}
uniform vec3 uFrom;attribute vec4 aAt;attribute float aSeed;varying vec2 vQ;varying float vA;
void main(){vec3 c=aAt.xyz+uFrom,v=normalize(c),r=normalize(vec3(-v.z,0.,v.x));vQ=position.xy;vA=aSeed*(.9+.1*sin(uTime*8.+aAt.x));gl_Position=projectionMatrix*viewMatrix*vec4(c-v*.6+(r*position.x+vec3(0.,1.,0.)*position.y)*aAt.w,1.);}`;
export const glowF = `varying vec2 vQ;varying float vA;void main(){float r=dot(vQ,vQ);float a=max(0.,exp(-r*3.5)*.55+exp(-r*40.)-.018)*vA;gl_FragColor=vec4(vec3(1.,.50,.16)*a,0.);}`;
