// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
import * as T from 'three'

// A moving, texel-aligned sunlight map for the roots, flying leaves and stone chips.
export function shade(renderer,uniforms) {
  const size=1536,span=6
  const depthTexture=new T.DepthTexture(size,size,T.UnsignedIntType)
  const target=new T.WebGLRenderTarget(size,size,{depthTexture})
  const cam=new T.OrthographicCamera(-3,3,3,-3,.05,30)
  const matrix=new T.Matrix4(), aim=new T.Vector3()
  uniforms.cover={value:depthTexture}
  uniforms.lightMatrix={value:matrix}
  uniforms.shaded={value:false}
  return (set,x,z)=>{
    uniforms.shaded.value=!!set
    if(!set) return
    aim.set(x,0,z)
    cam.position.copy(uniforms.sun.value).multiplyScalar(14)
    cam.lookAt(0,0,0)
    aim.applyQuaternion(cam.quaternion.clone().invert())
    const step=span/size
    aim.x=Math.round(aim.x/step)*step
    aim.y=Math.round(aim.y/step)*step
    cam.position.add(aim.applyQuaternion(cam.quaternion))
    cam.updateMatrixWorld()
    matrix.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse)
    renderer.setRenderTarget(target)
    // Never sample the attachment while drawing it.
    uniforms.cover.value=null
    uniforms.shaded.value=false
    renderer.render(set,cam)
    uniforms.cover.value=depthTexture
    uniforms.shaded.value=true
    renderer.setRenderTarget(null)
  }
}
