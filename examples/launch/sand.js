// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
import * as T from 'three'
import {hash4} from '../../src/hash.js'
import {siteHeight} from '../reactive/landscape.js'

const field=siteHeight('sand')
const {sin,exp,hypot}=Math
export const crest=x=>-.356+.193*sin(.85*x+.57)+.049*sin(2.42*x-1.6)
// Windward sand accumulates on a long incline. Across the lip, the face
// falls at the angle of repose before the next basin levels it out.
function ridge(distance,scale) {
  const d=distance/scale
  const side=.39*hypot(d,.009)+.215*d
  return scale*(.53*exp(-side/.53)-.351)
}
export function ridgeHeight(x,z) {
  const a=crest(x)
  const near=ridge(z-a,1)
  const back=ridge(z+2.49-.47*sin(.57*x-1.02),1.31)
  const far=ridge(z+4.57-.56*sin(.87*x+1.),1.79)
  const dune=Math.max(near,back-.126,far-.231)
  return .72*field(x+2.,-.37*z)+dune
}

export const windGLSL=`
float duneLip(float x){return -.356+.193*sin(.85*x+.57)+.049*sin(2.42*x-1.6);}
float sandWave(vec2 p){
  // Two travelling fields of wind direction meet. Interference splits
  // a crest at the ends instead of drawing a rectilinear pattern.
  float bend=.087*sin(2.3*p.x+.89*p.y)+.034*sin(4.1*p.y-3.13*p.x)+.013*sin(9.4*p.x+2.5*p.y);
  float a=61.6*(p.y+.27*p.x+bend)+.56*sin(17.6*p.x+1.6*p.y);
  float b=73.3*(p.y+.204*p.x+bend*.84)+.93*sin(13.71*p.x+9.*p.y);
  float k=smoothstep(-.86,.94,sin(3.21*p.x+2.11*p.y)+.36*cos(5.1*p.y-6.*p.x));
  float face=mix(sin(a+.52*sin(a)),sin(b+.52*sin(b)),k);
  float lee=smoothstep(.04,.44,abs(p.y-duneLip(p.x)));
  return (face*.5+.5)*(.22+.78*lee);
}
`

// A fixed source along the crest. Each gust moves grains forward and down
// with a short ballistic lift. Neither the seeds nor the gusts follow the lens.
export function spindrift(scene,uniforms) {
  const geo=new T.BufferGeometry(), seeds=[]
  for(let i=0;i<7900;i++){
    const [u,v,w,r]=hash4(i,97,741)
    seeds.push(u,v,w,r)
  }
  geo.setAttribute('seed',new T.Float32BufferAttribute(seeds,4))
  geo.setAttribute('position',new T.Float32BufferAttribute(new Float32Array(3*seeds.length/4),3))
  const haze=new T.Points(geo,new T.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,
    vertexShader:windGLSL+`
      attribute vec4 seed;
      uniform sampler2D hills;
      uniform float mid,local,heightPx;
      varying vec2 mote;
      void main(){
        float x=mid+8.*(seed.x-.5);
        float z=duneLip(x)+.018*(seed.z-.5);
        float y=texture2D(hills,vec2(x-mid,z)/vec2(24.,12.)+.5).r;
        float age=fract(seed.y+local*(.86+.84*seed.w));
        float gust=.65+.35*sin(x*9.3-2.7*local+sin(x*21.));
        vec3 p=vec3(x+.36*age,.003+y+age*gust*(.132+.21*seed.z)-age*age*.66,z+age*(.37+.31*seed.w));
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
        gl_PointSize=clamp(heightPx*(.00067+.005*pow(seed.w,4.))/max(.05,gl_Position.w),.9,8.);
        mote=vec2(.36*gust*sin(age*3.14159),seed.z);
      }
    `,
    fragmentShader:`
      varying vec2 mote;
      void main(){
        float r=distance(gl_PointCoord,vec2(.5));
        gl_FragColor=vec4(vec3(1.,.817,.573)*(.79+.4*mote.y),mote.x*(1.-smoothstep(.0,.5,r)));
      }
    `
  }))
  haze.frustumCulled=false
  scene.add(haze)
  return q=>{haze.visible=q.shot.id===10}
}
