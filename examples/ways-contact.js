// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
import { DataTexture, RedFormat, LinearFilter, LinearMipmapLinearFilter } from 'three'

// Rasterise short-range ambient occlusion in terrain space once at build time.
// The atlas follows the same world coordinates as the layer masks.
export function contactAtlas(material, low, height) {
  const size=low?1024:2048, scale=size/60
  const pixels=new Uint8Array(size*size)
  const n=size/4, stride=n+1, ao=bankShade(height,n)
  for(let j=0;j<size;j++) for(let i=0;i<size;i++){
    const u=(i+.5)/4, v=(j+.5)/4
    const x=Math.floor(u), z=Math.floor(v), k=z*stride+x
    const a=ao[k]+(u-x)*(ao[k+1]-ao[k])
    const b=ao[k+stride]+(u-x)*(ao[k+stride+1]-ao[k+stride])
    pixels[j*size+i]=255*(a+(v-z)*(b-a))
  }
  const texture=new DataTexture(pixels,size,size,RedFormat)
  texture.magFilter=LinearFilter
  texture.minFilter=LinearMipmapLinearFilter
  texture.generateMipmaps=true
  texture.needsUpdate=true
  material.addEventListener('dispose',()=>texture.dispose())
  const compile=material.onBeforeCompile
  material.onBeforeCompile=(shader,renderer)=>{
    compile.call(material,shader,renderer)
    shader.uniforms.contactMap={value:texture}
    shader.fragmentShader='uniform sampler2D contactMap;\n'+shader.fragmentShader.replace(
      '#include <aomap_fragment>',`
        #include <aomap_fragment>
        float shelter=texture2D(contactMap,gWp.xz/60.+.5).r;
        reflectedLight.indirectDiffuse*=1.-shelter;
        reflectedLight.directDiffuse*=1.-.55*shelter;
      `)
  }
  return function stamp(x,z,rx,rz,strength) {
    const u=(x+30)*scale-.5, v=(z+30)*scale-.5
    strength*=Math.min(1,rx*rz*scale*scale/1.82)
    const a=Math.max(1.35,rx*scale), b=Math.max(1.35,rz*scale)
    for(let j=Math.max(0,Math.ceil(v-b));j<=Math.min(size-1,v+b);j++){
      const dz=((j-v)/b)**2
      for(let i=Math.max(0,Math.ceil(u-a));i<=Math.min(size-1,u+a);i++){
        const d=1-dz-((i-u)/a)**2
        if(d<=0)continue
        const k=j*size+i
        pixels[k]=Math.max(pixels[k],255*strength*d*d)
      }
    }
  }
}

// Bake horizon angles on a coarser lattice and interpolate into the
// contact atlas. Opposing samples cancel on a uniformly inclined plane.
export function bankShade(height,n){
  const pitch=60/n, stride=n+1
  const bed=new Float32Array(stride*stride), shade=new Float32Array(bed.length)
  for(let j=0;j<=n;j++) for(let i=0;i<=n;i++)
    bed[j*stride+i]=height(i*pitch-30,j*pitch-30)
  for(let j=1;j<n;j++) for(let i=1;i<n;i++){
    const k=j*stride+i
    let x=0,z=0
    for(let d=1;d<=16 && d<=Math.min(i,j,n-i,n-j);d*=2){
      x=Math.max(x,(bed[k+d]+bed[k-d]-2*bed[k])/(pitch*d))
      z=Math.max(z,(bed[k+d*stride]+bed[k-d*stride]-2*bed[k])/(pitch*d))
    }
    shade[k]=Math.min(.52,(x+z)*.34)
  }
  return shade
}
