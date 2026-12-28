// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
import * as T from 'three'

// Orthographic contact atlas. One quad per projected capsule, using MAX
// blending so crowded piles don't accumulate opaque black shadows.
export function contactMap(f, side) {
  const n = Math.max(256, 2 * side)
  const target = new T.WebGLRenderTarget(n, n, { format: T.RedFormat, depthBuffer: false })
  const geometry = new T.InstancedBufferGeometry()
  const plane = new T.PlaneGeometry(2, 2)
  geometry.setAttribute('position', plane.attributes.position)
  geometry.setIndex(plane.index)
  const axes = new T.InstancedBufferAttribute(new Float32Array(f.capacity * 4), 4)
  const shape = new T.InstancedBufferAttribute(new Float32Array(f.capacity * 3), 3)
  geometry.setAttribute('axis', axes)
  geometry.setAttribute('shape', shape)
  const material = new T.ShaderMaterial({
    uniforms: { scale: { value: 2 / f.size } },
    depthTest: false,
    depthWrite: false,
    transparent: true,
    blending: T.CustomBlending,
    blendEquation: T.MaxEquation,
    blendSrc: T.OneFactor,
    blendDst: T.OneFactor,
    vertexShader: `
      attribute vec4 axis;
      attribute vec3 shape;
      uniform float scale;
      varying vec2 local;
      varying vec3 profile;
      void main(){
        profile=shape;
        local=position.xy*vec2(shape.x+shape.y,shape.y);
        vec2 p=axis.xy+axis.zw*local.x+vec2(-axis.w,axis.z)*local.y;
        gl_Position=vec4(p*scale,0.,1.);
      }`,
    fragmentShader: `
      varying vec2 local;
      varying vec3 profile;
      void main(){
        vec2 d=vec2(max(abs(local.x)-profile.x,0.),local.y)/profile.y;
        float falloff=max(0.,1.-dot(d,d));
        gl_FragColor=vec4(profile.z*falloff*falloff,0.,0.,1.);
      }`,
  })
  const mesh = new T.Mesh(geometry, material)
  mesh.frustumCulled = false
  const clear = new T.Color()
  function update() {
    geometry.instanceCount = f.bodies.length
    for (let i = 0; i < f.bodies.length; i++) {
      const b = f.bodies[i],
        stone = b.kind === 'stone'
      axes.setXYZW(i, b.x, b.z, Math.cos(b.angle), Math.sin(b.angle))
      shape.setXYZ(
        i,
        b.length * (stone ? 0.31 : 0.49),
        b.radius * (stone ? 1.14 : 1.48) + (0.95 * f.size) / n,
        stone ? 0.61 : Math.min(0.59, 0.18 + b.radius * 3.18) / (1 + 5 * b.stack),
      )
    }
    axes.needsUpdate = shape.needsUpdate = true
  }
  function draw(renderer, camera) {
    update()
    const old = renderer.getRenderTarget(),
      alpha = renderer.getClearAlpha()
    renderer.getClearColor(clear)
    renderer.setClearColor(0, 0)
    renderer.setRenderTarget(target)
    if (!renderer.autoClear || !renderer.autoClearColor) renderer.clearColor()
    renderer.render(mesh, camera)
    renderer.setRenderTarget(old)
    renderer.setClearColor(clear, alpha)
  }
  function dispose() {
    geometry.dispose()
    material.dispose()
    target.dispose()
  }
  return { map: target.texture, draw, update, axes, shape, dispose }
}
