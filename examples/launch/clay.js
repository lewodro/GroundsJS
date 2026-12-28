// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
import * as T from 'three'
import {HASH_GLSL} from '../../src/hash.js'
import {shrinkage} from '../../src/surfaces/earth-clay.js'
import {flakes} from '../../src/surfaces/earth.js'
import {relief} from './relief.js'

// The same travelling front lowers the crust and reveals the triangulation.
export const revealGLSL=`
float revealMesh(vec2 p) {
  float fault=.087*sin(7.*p.x+9.*p.y)+.041*sin(p.x*23.-p.y*11.);
  return smoothstep(.0,.32,meshMix*2.35-.99+.397*(p.x-ball.x)+fault);
}
`
export const clayGLSL=`
${HASH_GLSL}
struct ClayFinish {vec3 colour; vec2 slope; float depth; float ao; float lit;};
vec3 gTex(vec2 p,float scale){return texture2D(grain,(p*29.+.5)/256.).rgb;}
ClayFinish dryClay(vec2 p,float gFp,float gain,vec3 clay){
  float lip=.0;
  vec4 gState=vec4(gain,0.,0.,.5);
  vec3 grit=gTex(p*3.14,3.14),stain=gTex(p*.24,.24);
  ClayFinish s=ClayFinish(clay,vec2(.0),.0,1.,1.);
  #define LEVEL 2
  ${shrinkage}
  #undef LEVEL
  return s;
}
`
export function clay(land,uniforms){
  const substrate=new T.MeshStandardMaterial()
  const mesh=flakes([5.9,4.5],[land.mid,0],land.at,null,null,'high',substrate,null,true)
  const skin=relief(uniforms,0xcd7951,{
    attributes:'attribute vec4 groundState; varying float gain;',
    vertex:`
      vec3 load=pressureAt(p.xz);
      gain=groundState.x;
      tint*=clamp(-groundState.x,.27,1.31);
      p.y+=depth*(.33*load.g-load.r)-.171*revealMesh(p.xz);
    `,
    fragment:`
      vec3 load=pressureAt(P.xz);
      ClayFinish tile=dryClay(P.xz,length(fwidth(P.xz)),gain,col);
      col=tile.colour*tile.ao*(.53+.47*tile.lit);
      col*=1.-.49*load.r+.176*load.g;
    `
  })
  skin.vertexShader=skin.vertexShader.replace('void main()',revealGLSL+'void main()')
  skin.fragmentShader=skin.fragmentShader.replace('void main()',clayGLSL+'varying float gain;void main()')
  mesh.material.dispose()
  substrate.dispose()
  mesh.material=skin
  const group=new T.Group()
  group.add(mesh)
  group.userData.frame=()=>{
    mesh.visible=uniforms.meshMix.value<.998
  }
  return group
}
