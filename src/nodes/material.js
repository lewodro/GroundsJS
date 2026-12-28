// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
// Modified for sprig displacement, litter hooks, instancing defines and GL loops.
import { InstancedInterleavedBuffer, MeshStandardNodeMaterial, WebGPUCoordinateSystem } from 'three/webgpu'
import * as T from 'three/tsl'
import { HASH_GLSL } from '../hash.js'
import { grain } from '../litter/grain.js'
import { readRecipe } from './recipe.js'
import { stage } from './graph.js'

// Ask the existing factories to assemble their *own* statements, without
// expanding Three's shader library. These anchors never go to a renderer.
// Keep the original material private so later cover/quality changes and
// chained hooks (e.g. clay contacts) use the same closures and uniforms.
const vertex = [
  '#include <common>', 'void main() {', '#include <beginnormal_vertex>',
  '#include <begin_vertex>', '#include <project_vertex>', '}',
].join('\n')
const fragment = [
  '#include <common>', 'void main() {', '#include <color_fragment>',
  '#include <alphamap_fragment>', '#include <roughnessmap_fragment>',
  '#include <metalnessmap_fragment>', '#include <normal_fragment_begin>',
  '#include <normal_fragment_maps>', 'groundLights();', '#include <lights_fragment_end>',
  '#include <aomap_fragment>', 'groundOutput();', '#include <opaque_fragment>', '}',
].join('\n')
const anchors = /#include <(?:common|beginnormal_vertex|begin_vertex|project_vertex|color_fragment|alphamap_fragment|roughnessmap_fragment|metalnessmap_fragment|normal_fragment_begin|normal_fragment_maps|lights_fragment_end|aomap_fragment|opaque_fragment)>/g
const frames = new WeakMap()
const sources = new WeakMap()
const converted = new WeakMap()

function collect(source) {
  const shader = { uniforms: {}, vertexShader: vertex, fragmentShader: fragment }
  // createLitter installs grain directly. WebGLRenderer passes the renderer
  // as the second argument, so the existing hook takes its laid branch.
  if (source.onBeforeCompile === grain) grain(shader, true)
  else source.onBeforeCompile(shader)
  // positionWorld already includes displacement, batching and instancing.
  // Never apply the instance matrix a second time to that position.
  let v = shader.vertexShader
    .replace(/\{\s*vec4 q = vec4\(transformed, 1\.\);[^{}]*gWp = \(modelMatrix\*q\).xyz; \}/, '')
    .replace('gWp = (modelMatrix*vec4(position, 1.)).xyz;', '')
    .replace('vec4 pavePoint = vec4(transformed, 1.);', '')
    .replace('pavePoint = instanceMatrix * pavePoint;', '')
    .replace('vPave = (modelMatrix * pavePoint).xyz;', '')
    // Floating debris has already applied its instance transform when
    // fitting to the surface. Three supplies the view and projection.
    .replace(/mvPosition=modelViewMatrix\*mvPosition;\s*gl_Position=projectionMatrix\*mvPosition;/, '')
    .replace(anchors, '')
  // Declare the fitted position on the outer stack. Writing positionLocal
  // only inside the guards lets Three initialize it again from the raw
  // template before projection. Culled instances keep a zero-area triangle.
  if (v.includes('gl_Position=vec4(2.,2.,2.,1.);')) {
    v = v.replaceAll('gl_Position=vec4(2.,2.,2.,1.);', '')
      .replace('vec3 transformed = vec3(', 'transformed = vec3(')
      .replace('void main() {', 'void main() { vec3 transformed = vec3(0.);')
  }
  let f = shader.fragmentShader.replace(anchors, '')
    .replace('.5+.5*clip.z/clip.w', 'groundDepth(clip)')
  // Both the optional furrow hook and the surface vocabulary use hash4.
  if (f.indexOf(HASH_GLSL) !== f.lastIndexOf(HASH_GLSL)) f = f.replace(HASH_GLSL, '')
  return { uniforms: shader.uniforms, v, f }
}

function parse({ uniforms, v, f }, instanced, sun) {
  const defines = { NUM_DIR_LIGHTS: sun ? 1 : 0 }
  // WebGLProgram defines USE_INSTANCING only in the vertex prefix. The
  // weather fragment still applies its grain and rib highlights to shoots.
  const vs = readRecipe(v, instanced ? { ...defines, USE_INSTANCING: 1 } : defines)
  const fs = readRecipe(f, defines)
  const body = fs.functions.get('main').body
  const marker = name => body.findIndex(s => s.op === 'execute' && s.target.name === name)
  const lights = marker('groundLights'), output = marker('groundOutput')
  if (lights < 0 || output < lights) throw new Error('GroundsJS nodes: missing material stage')
  return {
    uniforms, vs, fs, surface: body.slice(0, lights),
    lights: body.slice(lights + 1, output), output: body.slice(output + 1),
    matrix: /\binstanceMatrix\b/.test(v) && instanced, depth: f.includes('gl_FragDepth'),
  }
}

export function instanceMatrix(object) {
  if (T.referenceAttribute) return T.referenceAttribute('instanceMatrix', 'mat4')
  // r185 and r186 expose the interleaved buffer form only. The view and
  // its dirty version track the same storage as the InstancedMesh.
  const matrix = object.instanceMatrix
  const view = new InstancedInterleavedBuffer(matrix.array, 16, 1)
  Object.defineProperty(view, 'version', { get: () => matrix.version })
  const columns = [0, 4, 8, 12].map(offset => T.instancedBufferAttribute(view, 'vec4', 16, offset))
  return T.mat4(...columns)
}

export function connections(vs) {
  const varyings = Object.create(null)
  for (const { storage, type, name } of vs.globals) {
    if (storage !== 'varying') continue
    varyings[name] = name === 'gWp' || name === 'vPave' ? T.positionWorld : T.varyingProperty(type, 'ground_' + name)
  }
  return varyings
}

// Shadow overrides in WebGPURenderer accept a position node after the
// standard instance transform. Evaluate the shared caster in object space.
export function casterPosition(source) {
  const { v, uniforms } = collect(source)
  return T.Fn(builder => {
    const { object } = builder
    const matrix = object.isInstancedMesh ? instanceMatrix(object) : null
    const vs = readRecipe(v, matrix ? { USE_INSTANCING: 1 } : {})
    const program = stage(vs, uniforms, {
      ...connections(vs), transformed: T.positionGeometry.toVar(),
      normal: T.normalGeometry, instanceMatrix: matrix,
    }, { texture2D: (tex, uv) => tex.sample(uv).level(T.float(0)) })
    program.run()
    if (program.scope.mvPosition) return program.scope.mvPosition.xyz
    const p = program.scope.transformed
    return matrix ? matrix.mul(T.vec4(p, 1)).xyz : p
  })()
}

class GroundMaterial extends MeshStandardNodeMaterial {
  clone() {
    // Keep the factory uniforms (and the caller's original node inputs),
    // but give the copy its own stack, properties and disposal listener.
    const { source, normal, roughness, metalness } = sources.get(this)
    const raw = source.clone()
    raw.onBeforeCompile = source.onBeforeCompile
    raw.customProgramCacheKey = source.customProgramCacheKey
    const copy = new MeshStandardNodeMaterial().copy(this)
    copy.normalNode = normal
    copy.roughnessNode = roughness
    copy.metalnessNode = metalness
    return nodeMaterial(raw, copy)
  }

  customProgramCacheKey() {
    // Each factory owns distinct uniform references, even for equal recipes.
    return super.customProgramCacheKey() + ':' + this.id + ':' + this.version
  }

  setup(builder) {
    const { statements, recipes } = sources.get(this)
    const instanced = !!builder.object.isInstancedMesh
    const sun = statements.f.includes('directionalLights[') &&
      builder.lightsNode?.getLights().some(light => light.isDirectionalLight)
    const key = Number(instanced) + (sun ? 2 : 0)
    if (!recipes.has(key)) recipes.set(key, parse(statements, instanced, sun))
    const recipe = recipes.get(key)
    frames.set(builder, { ...recipe, sun, varyings: connections(recipe.vs) })
    super.setup(builder)
  }

  setupPosition(builder) {
    const { vs, uniforms, varyings, matrix } = frames.get(builder)
    const program = stage(vs, uniforms, {
      ...varyings, normal: T.normalGeometry, transformed: T.positionLocal,
      uv: builder.geometry.hasAttribute('uv') ? T.attribute('uv', 'vec2') : T.vec2(0),
      instanceMatrix: matrix ? instanceMatrix(builder.object) : null,
      stoneState: builder.geometry.hasAttribute('stoneState') ? T.attribute('stoneState', 'vec2') : T.vec2(0),
      // Only pressed weather deposits supply leafState. The default GL
      // value for an unbound vec3 input on the shared litter hook is zero.
      leafState: builder.geometry.hasAttribute('leafState') ? T.attribute('leafState', 'vec3') : T.vec3(0),
    }, { texture2D: (tex, uv) => tex.sample(uv).level(T.float(0)) })
    program.run()
    if (Object.hasOwn(program.scope, 'objectNormal')) T.normalLocal.assign(program.scope.objectNormal)
    if (Object.hasOwn(program.scope, 'transformed')) T.positionLocal.assign(program.scope.transformed)
    const p = super.setupPosition(builder)
    if (program.scope.mvPosition) p.assign(program.scope.mvPosition.xyz)
    return p
  }

  setupDiffuseColor(builder) {
    super.setupDiffuseColor(builder)
    const frame = frames.get(builder)
    const { fs, uniforms, varyings, surface } = frame
    const host = sources.get(this)
    this.normalNode.assign(T.subBuild(host.normal ?? T.materialNormal, 'NORMAL', 'vec3'))
    this.roughnessNode.assign(host.roughness ?? T.materialRoughness)
    this.metalnessNode.assign(host.metalness ?? T.materialMetalness)
    if (frame.depth && builder.renderer.logarithmicDepthBuffer)
      throw new Error('GroundsJS nodes: ground depth requires a non-logarithmic depth buffer')
    const depth = frame.depth ? T.depth.toVar() : null
    const zeroToOne = builder.renderer.coordinateSystem === WebGPUCoordinateSystem || builder.renderer.reversedDepthBuffer
    let colour = this.vertexColors && builder.geometry.hasAttribute('color') ? T.vertexColor().rgb : T.vec3(1)
    if (builder.object.instanceColor) colour = colour.mul(T.instanceColor)
    const program = stage(fs, uniforms, {
      ...varyings,
      diffuseColor: T.diffuseColor, normal: this.normalNode, vNormal: T.normalViewGeometry,
      gl_FrontFacing: T.frontFacing,
      vViewPosition: T.positionView.negate(), vColor: colour,
      roughnessFactor: this.roughnessNode, metalnessFactor: this.metalnessNode,
      gl_FragDepth: depth, gl_FragCoord: T.vec4(T.screenCoordinate, T.depth, 1),
    }, {
      groundDepth: clip => zeroToOne ? clip.z.div(clip.w) : clip.z.div(clip.w).mul(0.5).add(0.5),
    }, builder.renderer.backend.isWebGLBackend)
    program.run(surface)
    if (depth) T.depth.assign(depth).toStack()
    if (Object.hasOwn(program.scope, 'normal')) this.normalNode.assign(program.scope.normal)
    frame.fragment = program
    // Lighting nodes build lazily, and a scene can have no lights at all.
    // Keep the puddle reflection available to the final colour stage in
    // either case without relying on evaluation order between TSL stacks.
    if (frame.output.length) frame.reflection = T.vec3(0).toVar()
  }

  setupLightingModel(builder) {
    const model = super.setupLightingModel(builder)
    const { fragment, lights, reflection, sun } = frames.get(builder)
    const start = model.start.bind(model)
    model.start = context => {
      start(context)
      if (sun) {
        // Ivy transmission uses the first directional light before shadowing.
        const node = context.lightsNode.getLightNodes(context).find(n => n.light?.isDirectionalLight)
        fragment.scope.directionalLights = { element: () => ({
          direction: T.lightTargetDirection(node.light), color: node.baseColorNode ?? node.colorNode,
        }) }
      }
      fragment.scope.reflectedLight = context.context.reflectedLight
      fragment.run(lights)
      if (reflection) reflection.assign(context.context.reflectedLight.indirectSpecular)
    }
    return model
  }

  setupLighting(builder) {
    const outgoing = super.setupLighting(builder)
    const { fragment, output, reflection } = frames.get(builder)
    if (!output.length) return outgoing
    return T.Fn(() => {
      const colour = outgoing.toVar()
      fragment.scope.outgoingLight = colour
      fragment.scope.reflectedLight = { indirectSpecular: reflection }
      fragment.run(output)
      return colour
    })()
  }
}

export function sourceOf(material) {
  return sources.get(material)?.source ?? material
}

export function sharesLayers(material, uniforms) {
  return !!uniforms.gWearAll && sources.get(material)?.statements.uniforms.gWearAll === uniforms.gWearAll
}

export function refresh(material) {
  const entry = sources.get(material)
  if (!entry) return
  entry.statements = collect(entry.source)
  entry.recipes.clear()
  material.needsUpdate = true
}

export function nodeMaterial(source, host) {
  if (source.isNodeMaterial) return source
  if (converted.has(source)) return converted.get(source)
  if (!source.isMeshStandardMaterial || source.isMeshPhysicalMaterial)
    throw new TypeError('GroundsJS nodes: expected a standard material, got ' + source.type)
  const material = host ?? new GroundMaterial().copy(source)
  const statements = collect(source)
  if (host) {
    if (!host.isMeshStandardNodeMaterial || host.isMeshPhysicalNodeMaterial || host.fragmentNode || host.vertexNode || sources.has(host))
      throw new TypeError('GroundsJS nodes: expected an unpatched MeshStandardNodeMaterial without a custom vertex or fragment stage')
    for (const name of Object.getOwnPropertyNames(GroundMaterial.prototype)) {
      if (name !== 'constructor') Object.defineProperty(host, name, Object.getOwnPropertyDescriptor(GroundMaterial.prototype, name))
    }
    host.needsUpdate = true
  }
  sources.set(material, {
    source, statements, recipes: new Map(),
    normal: material.normalNode, roughness: material.roughnessNode, metalness: material.metalnessNode,
  })
  material.normalNode = T.property('vec3', 'groundNormal')
  material.roughnessNode = T.property('float', 'groundRoughness')
  material.metalnessNode = T.property('float', 'groundMetalness')
  converted.set(source, material)
  // Either a mesh or a factory closure can own the original dispose call.
  let releasing = false
  function release({ target }) {
    if (releasing) return
    releasing = true
    try { (target === source ? material : source).dispose() }
    finally { releasing = false }
  }
  source.addEventListener('dispose', release)
  material.addEventListener('dispose', release)
  return material
}
