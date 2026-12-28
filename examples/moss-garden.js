// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
import { getSurface } from '../src/surfaces/index.js'
import { smooth, swellNoise } from '../src/surfaces/base.js'

// Three metres of paving between banks, disappearing under a fallen
// drift at the far end. Keep the aggregate producer and the weather pass.
export function verge(x,z) {
  return Math.max(Math.abs(x)-1.5,-z-4.1+.36*x)
}

export function gardenBed(x,z) {
  const edge=verge(x,z)
  const hummock=swellNoise(2*x+z,2*z,81)
  return smooth(-.08,.46,edge)*(.09+.26*hummock)+smooth(.24,2.4,edge)*(.41+.85*swellNoise(x,z,82))
}

// A cracked corner settles separately from the parent panel.
export function corner(x,z){
  const u=Math.floor(2*x),v=Math.floor(2*z)
  const size=Math.max(0,.15*Math.sin(13*u+5*v+.4))
  const left=x-.5*u, front=z-.5*v
  const cut=(Math.sin(7*u+v)>0 ? left : .5-left)+(Math.cos(3*v-u)>0 ? front : .5-front)-size
  return size>.065 ? -.032*(1-smooth(-.025,.012,cut))*smooth(0,.031,Math.min(left,.5-left,front,.5-front)) : 0
}

// Settlement runs across courses. Preserve a continuous mapping so
// broken corners, shade, the material and foot contact meet.
export const courseX=(x,z)=>x+.049*Math.sin(1.7*z)+.011*Math.sin(5*x+3*z)
export const courseZ=(x,z)=>z+.047*Math.sin(1.4*x-.6*z)+.018*Math.sin(3*x+4*z)

export function walk(){
  const aggregate=getSurface('aggregate')
  return {
    ...aggregate,
    depth:(x,z)=>verge(x,z)>0 ? 0 : aggregate.depth(courseX(x,z),courseZ(x,z)),
    glsl:aggregate.glsl.replace('void aggregateSurface(', 'void walkwayPanel(')+`
    void aggregateSurface(vec2 p,inout Surface s){
      vec2 bed=p;
      p+=vec2(.049*sin(1.7*p.y)+.011*sin(5.*p.x+3.*p.y),
              .047*sin(1.4*p.x-.6*p.y)+.018*sin(3.*p.x+4.*p.y));
      walkwayPanel(p,s);
      vec3 duff=gTex(p*.46,.46);
      vec3 fines=gTex(p*6.8+duff.rb*.18,6.8);
      vec2 panel=floor(2.*p);
      float span=.15*sin(dot(panel,vec2(13.,5.))+.4);
      vec2 axis=vec2(sin(7.*panel.x+panel.y),cos(3.*panel.y-panel.x));
      vec2 side=mix(vec2(-1.),vec2(1.),greaterThan(axis,vec2(0.)));
      float cut=dot(p-.5*panel-.25,side)+.5-span+.026*(duff.b-.5)+.011*(fines.r-.5);
      float crack=step(.065,span)*(1.-smoothstep(.002,.009+gFp,abs(cut)))*(1.-smoothstep(.01,.04,gFp));
      s.ao*=1.-.71*crack;
      s.depth-=.011*crack;
      s.colour*=1.-.85*crack;
      s.slope+=side*.47*crack*sign(cut);
      float age=fract(sin(dot(panel,vec2(13.71,59.31)))*1782.93);
      float worn=smoothstep(.22,.77,.58*duff.g+.53*age);
      vec3 binder=mix(vec3(.116,.097,.076),vec3(.236,.208,.161),duff.r);
      s.colour=mix(s.colour,binder*(.54+.92*fines.g),.58*worn*smoothstep(-.012,-.003,s.depth));
      s.colour*=.61+.56*age;
      p=bed;
      float rim=max(abs(p.x)-1.5,-p.y-4.1+.36*p.x);
      float drift=.19*(duff.g-.5)+.055*(fines.b-.5);
      float earth=smoothstep(-.043,.038,rim+drift);
      vec3 soil=mix(vec3(.056,.026,.014),vec3(.18,.13,.051),duff.g);
      s.colour=mix(s.colour,soil*(.38+1.23*fines.r),earth);
      s.depth=mix(s.depth,-.002*fines.g,earth);
      s.slope=mix(s.slope,(fines.gb-.5)*.81,earth);
      s.ao=mix(s.ao,.59+.3*duff.r,earth);
      s.rough=mix(s.rough,.96,earth);
    }`
  }
}

// Expansion joints through washed panels. The two oblique axes are
// shared by footing, capillary growth and the resolved mortar opening.
export function panelGap(x,z){
  const u=(x+.17*z+.12)/1.21, v=(z-.17*x+.37)/1.64
  return Math.min(1.21*Math.abs(u-Math.round(u)),1.64*Math.abs(v-Math.round(v)))
}

export function washedPanels(){
  const stones=getSurface('pebbles')
  return {
    ...stones,
    glsl:stones.glsl.replace('void pebblesSurface(', 'void washedGravel(')+`
    void pebblesSurface(vec2 p,inout Surface s){
      washedGravel(p,s);
      vec2 pitch=vec2(1.21,1.64);
      vec2 joint=abs(fract((mat2(1.,-.17,.17,1.)*p+vec2(.12,.37))/pitch+.5)-.5)*pitch;
      float gap=min(joint.x,joint.y)+.009*(gTex(p*5.,5.).g-.5);
      float openJoint=1.-smoothstep(.005,.011+gFp,gap);
      float stain=1.-smoothstep(.01,.056,gap);
      s.colour*=1.-.75*openJoint-.18*stain;
      s.depth-=.016*openJoint;
      s.ao*=1.-.69*openJoint;
    }`
  }
}
