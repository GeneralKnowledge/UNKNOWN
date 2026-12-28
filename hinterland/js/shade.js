// The ground as it is drawn: sand with the ruts of ways.js in it, turf and forest floor, and one breaking up into the other at a border.
import { sandV, FRAG } from 'base/glsl.js';
import { turfF } from 'base/glsl-green.js';
import { trodden } from 'base/ways.js';
const change = (s, ...p) => {
  for (const [a, b] of p) {
    if (!s.includes(a)) throw Error(`the ground shader has changed: ${a}`);
    s = s.replace(a, () => b);
  }
  return s;
};
const sand = change(trodden().f, ['void main(){', 'void sandy(){'], ['hue=a.w', 'hue=sat(-a.w-1.)']),
  turf = change(
    turfF,
    [FRAG, ''],
    ['varying vec3 vP;', ''],
    ['void main(){', 'void grassy(){'],
    ['wood=a.w', 'wood=sat(a.w)'],
  );
export const ground = {
  v: sandV,
  f: `${sand}${turf}
uniform vec2 uPave[2]; // the middles of the cities, as seen from the eye
// Streets: rings of worn stones about the middle of a city, with sand and earth lying in the joints and in the hollows.
void paved(){
  for(int i=0;i<2;i++){vec2 q=vP.xz-uPave[i];float r=length(q);if(r>247.)continue;float d=length(vP),row=floor(r/.62),n=floor((row+.5)*4.6)+3.,a=(atan(q.y,q.x)/6.2831853+.5)*n+.5*mod(row,2.),u=fract(a),v=fract(r/.62),h=hash12(vec2(row,floor(a)));
    vec2 w=uCamMod+vP.xz;float e=min(min(u,1.-u)*1.36,min(v,1.-v)*.62),fw=max(.012,d*.0016),dust=texture2D(tN,w/16.).x*.6+texture2D(tN,w/4.).y*.4,joint=1.-smoothstep(.012,.03+fw,e),near=1.-smoothstep(18.,70.,d),k=(1.-smoothstep(.56,.68,dust))*(1.-smoothstep(238.,247.,r)); // the stones, where nothing has blown over them
    vec3 c=gl_FragColor.rgb,stone=mix(vec3(1.06,1.,.93),vec3(1.2,1.06,.9),h)*(.86+.28*texture2D(tN,w*.7).x)*(dot(c,vec3(.36,.5,.14))*.92+.015);stone*=1.-.42*joint*near;gl_FragColor.rgb=mix(c,stone,k);}
}
void ground();
void main(){ground();paved();}
void ground(){
  float dry=sat(-clipTex(tA,vP.xz).w);if(dry<.02){grassy();return;}if(dry>.98){sandy();return;}
  vec2 w=uCamMod+vP.xz;dry=smoothstep(.22,.78,dry+(texture2D(tN,w/8.).x-.5)*.5+(texture2D(tN,w/2.).y-.5)*.35);
  if(dry<=0.){grassy();return;}if(dry>=1.){sandy();return;}
  sandy();vec4 s=gl_FragColor;grassy();gl_FragColor=mix(gl_FragColor,s,dry);
}`,
};
