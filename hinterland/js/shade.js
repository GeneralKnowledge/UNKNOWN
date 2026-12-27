// The ground as it is drawn: sand with the ruts of ways.js in it, turf and forest floor, and one breaking up into the other at a border.
import { sandV, FRAG } from 'base/glsl.js';
import { turfF } from 'base/glsl-green.js';
import { trodden } from 'base/ways.js';
const change = (s, ...p) => { for (const [a, b] of p) { if (!s.includes(a)) throw Error(`the ground shader has changed: ${a}`); s = s.replace(a, () => b); } return s; };
const sand = change(trodden().f, ['void main(){', 'void sandy(){'], ['hue=a.w', 'hue=sat(-a.w-1.)']), turf = change(turfF, [FRAG, ''], ['varying vec3 vP;', ''], ['void main(){', 'void grassy(){'], ['wood=a.w', 'wood=sat(a.w)']);
export const ground = { v: sandV, f: `${sand}${turf}
void main(){
  float dry=sat(-clipTex(tA,vP.xz).w);if(dry<.02){grassy();return;}if(dry>.98){sandy();return;}
  vec2 w=uCamMod+vP.xz;dry=smoothstep(.22,.78,dry+(texture2D(tN,w/8.).x-.5)*.5+(texture2D(tN,w/2.).y-.5)*.35);
  if(dry<=0.){grassy();return;}if(dry>=1.){sandy();return;}
  sandy();vec4 s=gl_FragColor;grassy();gl_FragColor=mix(gl_FragColor,s,dry);
}` };
