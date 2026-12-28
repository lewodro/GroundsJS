// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
import { noiseTexture } from '../src/textures.js'
import * as T from 'three'
import { swellNoise } from '../src/surfaces/base.js'

// Smaller, closer studies can use a coarser skyline behind their trees.
export function horizon(scene,id,segments=1024,rows=24) {
  const sky=new T.Mesh(new T.SphereGeometry(88,32,24),new T.ShaderMaterial({
    uniforms:{
      air:{value:noiseTexture(256,714)},
      overcast:{value:[.58,.42,.26,.45,.53,.68][id]},
      haze:{value:scene.background}
    },
    side:T.BackSide,depthWrite:false,
    vertexShader:`
      varying vec3 ray;
      void main(){
        ray=position;
        gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*ray,1.);
      }`,
    fragmentShader:`
      uniform sampler2D air;
      uniform float overcast;
      uniform vec3 haze;
      varying vec3 ray;
      void main(){
        vec3 d=normalize(ray);
        float glow=pow(max(0.,dot(d,normalize(vec3(-15.,8.,-9.)))),9.);
        vec3 colour=mix(vec3(.84,.84,.79),vec3(.21,.42,.71),smoothstep(.0,.48,d.y));
        // Two cloud decks, projected onto horizontal planes at infinity.
        vec2 p=d.xz*(.056/max(.035,d.y+.028));
        vec3 base=texture2D(air,p).rgb;
        vec3 detail=texture2D(air,p*3.47+base.rg*.065).rgb;
        float density=.68*base.g+.23*detail.b+.09*texture2D(air,p*13.).r;
        float cover=smoothstep(.22,.62,density+overcast-.52);
        float fringe=smoothstep(.42,.64,detail.g)*base.r;
        vec3 cloud=mix(vec3(.29,.335,.415),vec3(.95,.94,.89),clamp(1.42-.97*density-.42*base.b,0.,1.));
        colour=mix(colour,cloud,cover)+glow*vec3(.49,.32,.17)*(1.-cover*.77+fringe);
        gl_FragColor=vec4(mix(haze,colour,smoothstep(.005,.145,d.y)),1.);
        #include <colorspace_fragment>
      }`
  }))
  sky.renderOrder=-2
  scene.add(sky)
  for(let i=0;i<3;i++){
    const ring=new T.CylinderGeometry(44+i*9,36+i*9,1,segments,rows,true)
    const p=ring.attributes.position
    const tones=new Float32Array(p.count*3)
    const base=new T.Color([id===0?0x77775c:0x626e53,0x899490,0xadb7bc][i])
    for(let k=0;k<p.count;k++){
      const x=p.getX(k), z=p.getZ(k)
      const t=p.getY(k)+.5
      const roll=swellNoise(x*.21+t*.36,z*.21,36+i)
      const ravine=Math.abs(swellNoise(x*.49,z*.49,81+i)-.5)
      const spur=(.23-ravine)*Math.sin(t*2.7)
      const gully=Math.sin(t*Math.PI)*(roll-.48)
      const r=1+gully*.087+spur*.067
      p.setXYZ(k,x*r,-9*(1-t)+t*ridgeHeight(x,z,i,id===0)+gully*2.7+spur*3.1,z*r)
      const shade=.17+1.12*roll+.78*spur+.48*swellNoise(x*.64,z*.64,42)
      const haze=.38*Math.min(1,(1-t)*2.1)
      tones.set([base.r*shade+haze,base.g*shade+haze,base.b*shade+haze],k*3)
    }
    ring.setAttribute('color',new T.BufferAttribute(tones,3))
    ring.computeVertexNormals()
    const distant=id===0 || id===1
    const bank=new T.Mesh(ring,new T.MeshLambertMaterial({
      vertexColors:true,side:T.BackSide,fog:!distant
    }))
    if(distant){
      bank.material.onBeforeCompile=shader=>{
        shader.uniforms.airTint={value:scene.background}
        shader.uniforms.distanceHaze={value:.54+.13*i}
        shader.fragmentShader='uniform vec3 airTint; uniform float distanceHaze;\n'+shader.fragmentShader.replace('#include <opaque_fragment>','outgoingLight=mix(outgoingLight,airTint,distanceHaze);\n#include <opaque_fragment>')
      }
    }
    scene.add(bank)
  }
}

// Short volumes of illuminated mist. Scene depth clips each shaft at
// the trunks and banks. The rim fades with the optical path length.
export function shafts(three,scene,sun){
  const shape=new three.CylinderGeometry(.52,1,1,20,1,true)
  const beam=new three.ShaderMaterial({
    transparent:true,depthWrite:false,blending:three.AdditiveBlending,
    vertexShader:`
      varying float glow;
      varying float along;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        glow=max(0.,dot(normalMatrix*normal/length(normalMatrix*normal),normalize(-p.xyz)));
        along=uv.y;
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`
      varying float glow;
      varying float along;
      void main(){
        float fade=smoothstep(0.,.32,along)*(1.-smoothstep(.59,1.,along));
        gl_FragColor=vec4(1.,.88,.63,.145*fade*glow*glow);
      }`
  })
  const axis=sun.position.clone().normalize(), up=new three.Vector3(0,1,0)
  for(const [x,z,r] of [[2,-3,.97],[2,-4.4,.41],[1,-10,1.36],[-1,-14,.84],[1,3,.43],[2.5,6.7,.57],[2.6,7.6,.19]]){
    const mesh=new three.Mesh(shape,beam)
    mesh.scale.set(r,14,r)
    mesh.quaternion.setFromUnitVectors(up,axis)
    mesh.position.set(x,.34,z).addScaledVector(axis,7)
    scene.add(mesh)
  }
}

// Sample the closed ring in world space. Keep the smallest feature
// wider than several ridge vertices even on the outermost ring.
export function ridgeHeight(x,z,i,heath){
  const shoulder=swellNoise(x*.065,z*.065,54+i)
  const spur=swellNoise(x*.116,z*.116,27+i)
  const crest=swellNoise(x*.24,z*.24,84+i)
  return (heath?9.8:4.1)*shoulder+spur*1.35+crest*.28+i*2.7+.42
}

// Integrate a layer of cold air along the view ray. Both the boardwalk
// and its surroundings sample the same density below the valley rim.
export function valleyMist(scene){
  const done=new Set()
  scene.traverse(object=>{
    const m=object.material
    if(!m?.fog || done.has(m)) return
    done.add(m)
    const compile=m.onBeforeCompile
    const key=m.customProgramCacheKey()
    m.customProgramCacheKey=()=>key+'-valley'
    m.onBeforeCompile=function(shader,renderer){
      compile.call(this,shader,renderer)
      shader.vertexShader='varying vec3 mistRay;\n'+shader.vertexShader.replace('#include <project_vertex>',`
        #include <project_vertex>
        mistRay=(vec4(mvPosition.xyz,0.)*viewMatrix).xyz;
      `)
      shader.fragmentShader='varying vec3 mistRay;\n'+shader.fragmentShader.replace('#include <fog_fragment>',`
        #include <fog_fragment>
        float depthAir=0.;
        for(int i=0;i<5;i++){
          vec3 q=cameraPosition+mistRay*((float(i)+.5)/5.);
          float ceiling=2.1+.52*sin(q.z*.35+.23*q.x)+.29*sin(.78*q.x);
          depthAir+=smoothstep(4.,17.,-q.z)*(1.-smoothstep(.42,ceiling,q.y));
        }
        float mist=1.-exp(-.009*depthAir*length(mistRay));
        gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(.79,.824,.833),mist);
      `)
    }
  })
}
