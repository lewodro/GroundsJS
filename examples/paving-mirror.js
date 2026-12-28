// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
import { PerspectiveCamera, WebGLRenderTarget, HalfFloatType, Matrix4, Vector3, LinearMipmapLinearFilter } from 'three'

// One reflected view for the fixed study. Layer 1 carries architecture,
// ironwork and planting only, so the floor never samples itself.
export function pavingMirror(scene,ground,camera,renderer,wet) {
  const eye=new PerspectiveCamera()
  const direction=new Vector3()
  const projection=new Matrix4()
  const target=new WebGLRenderTarget(1,1,{type:HalfFloatType,
    generateMipmaps:true,minFilter:LinearMipmapLinearFilter})
  eye.layers.set(1)
  for(const item of scene.children) if(item!==ground.group)
    item.traverse(o=>o.layers.enable(1))

  const seen=new Set()
  ground.group.traverse(o=>{
    const mat=o.material
    const pool=o.geometry?.type==='CircleGeometry'
    const tile=wet && o===ground.group.children[0]
    const sett=wet && o.geometry?.hasAttribute('wearMask')
    if(!mat || !(pool || tile || sett) || seen.has(mat)) return
    seen.add(mat)
    const compile=mat.onBeforeCompile
    const key=mat.customProgramCacheKey()
    mat.customProgramCacheKey=()=> 'mirror-'+key
    mat.onBeforeCompile=function(shader,renderer){
      compile.call(this,shader,renderer)
      shader.uniforms.courtView={value:target.texture}
      shader.uniforms.courtMatrix={value:projection}
      if(!pool) {
        shader.fragmentShader='uniform sampler2D courtView; uniform mat4 courtMatrix;\n'+shader.fragmentShader
          .replace('#include <opaque_fragment>',`
            vec4 projected=courtMatrix*vec4(${sett ? 'vPave' : 'gWp'},1.);
            vec3 tilt=normal*mat3(viewMatrix);
            vec2 lookup=.5+.5*projected.xy/projected.w+${sett ? '.067' : '.051'}*tilt.xz;
            vec4 courtSample=textureLod(courtView,lookup,.21+1.84*roughnessFactor);
            float grazing=1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.);
            float glaze=(.13+.68*pow(grazing,2.))*(1.-smoothstep(.24,.74,roughnessFactor));
            outgoingLight=mix(outgoingLight,courtSample.rgb,glaze*courtSample.a*${sett ? 'smoothstep(.64,.99,tilt.y)' : 'gAo'});
            #include <opaque_fragment>`)
        return
      }
      shader.fragmentShader='uniform sampler2D courtView; uniform mat4 courtMatrix;\n'+shader.fragmentShader
        .replace('vec3 reflectedBank=',`
          vec4 clipCourt=courtMatrix*vec4(poolPoint.x,poolUV.w,poolPoint.y,1.);
          vec2 mapped=.5+.5*clipCourt.xy/clipCourt.w;
          vec4 mirror=textureLod(courtView,mapped+.017*ripple,.6);
          // Let submerged crowns show through in millimetre shallows.
          reflection*=.44+.56*smoothstep(.001,.013,column);
          diffuseColor.a=reflection+(1.-reflection)*silt;
          outgoingLight=mirror.rgb+(1.-mirror.a)*outgoingLight;
          vec3 reflectedBank=`)
    }
  })
  return function capture(){
    camera.getWorldDirection(direction)
    eye.position.copy(camera.position)
    eye.position.y*=-1
    direction.y*=-1
    eye.lookAt(direction.add(eye.position))
    eye.projectionMatrix.copy(camera.projectionMatrix)
    eye.projectionMatrixInverse.copy(camera.projectionMatrixInverse)
    eye.updateMatrixWorld()
    projection.multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse)
    target.setSize(renderer.domElement.width,renderer.domElement.height)
    const background=scene.background, alpha=renderer.getClearAlpha()
    // The main pass already applies fog from the eye to the ground.
    // Approximate just the remaining leg to the reflected facade here.
    const far=scene.fog.far
    scene.fog.far=far*1.65
    scene.background=null
    renderer.setClearAlpha(0)
    renderer.setRenderTarget(target)
    renderer.render(scene,eye)
    renderer.setRenderTarget(null)
    renderer.setClearAlpha(alpha)
    scene.fog.far=far
    scene.background=background
  }
}
