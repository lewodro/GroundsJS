// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
// Exposed, tilted beds. The study height field carries the large faults.
// Sample the bedding in world elevation so it turns around the corners.
export const schist = {
  name:'schist', title:'Moss ledge', family:'paved',
  step:{kind:'stone',material:'stone',hard:true},
  depth:()=>0,
  glsl:`
  void schistSurface(vec2 p,inout Surface s){
    vec3 n=abs(normalize(cross(dFdx(gWp),dFdy(gWp))));
    vec2 face=n.y>max(n.x,n.z) ? p : n.x>n.z ? gWp.zy : gWp.xy;
    vec3 grit=texture2D(gNoise,face*5.7).rgb;
    vec3 fault=gTex(p*.32,.32);
    float h=gWp.y+.19*p.x-.12*p.y+.083*(fault.r-.5)+.004*(grit.b-.5);
    float band=texture2D(gNoise,vec2(.26*(p.x+p.y),h*2.7)).g;
    float opening=abs(fract(h*11.+.19*band)-.5);
    float split=(1.-smoothstep(.012,.087+fwidth(h)*6.,opening))*(1.-smoothstep(.012,.056,gFp));
    split*=smoothstep(.28,.69,fault.g+.23*(band-.5))*.73;
    vec3 tone=mix(vec3(.073,.066,.059),vec3(.29,.259,.203),smoothstep(.19,.74,band*.62+fault.b*.38));
    float bedding=h*7.4+.12*band+.55*fault.g;
    float phase=fract(bedding);
    float resolved=1.-smoothstep(.15,.55,fwidth(bedding));
    float ledge=resolved*(1.-smoothstep(.02,.13,phase));
    float lip=resolved*smoothstep(.82,.98,phase);
    tone=mix(tone,vec3(.118,.143,.162),.37*band);
    tone*=1.+.39*lip-.64*ledge;
    s.colour=tone*(.59+.87*grit.r)*(1.-.61*split);
    s.slope=(grit.gb-.5)*.49+vec2(.19,-.12)*split;
    s.rough=.88;
    s.depth=-.004*split;
    s.pores=.68;
    gAo=(1.-.45*split)*(1.-.46*ledge);
    gLit=1.-.36*split;
  }`
}
