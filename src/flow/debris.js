// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// The long axis is scaled independently from the radial cross section.
export function debrisShape(kind, detail = 3) {
  if (kind === 'stone') {
    const geo = new T.IcosahedronGeometry(1, detail)
    const p = geo.attributes.position
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i)
      // Intersect a rounded core with a few chipped bedding planes.
      const support = Math.max(
        0.82,
        x * 0.99 + y * 0.45,
        -x * 0.88 + z * 0.51,
        y * 1.14 - z * 0.33,
        -y * 1.1 - x * 0.26,
        z * 1.19 + x * 0.33,
        -z * 1.03 - y * 0.28,
      )
      const r = (0.91 + 0.034 * Math.sin(x * 5 - y * 2) * Math.cos(6 * z)) / support
      p.setXYZ(i, (x + 0.19 * y) * r, 0.8 * y * r, (z - 0.11 * x) * r)
    }
    geo.computeVertexNormals()
    const normal = geo.attributes.normal
    const v = new T.Vector3(),
      radial = new T.Vector3()
    for (let i = 0; i < p.count; i++) {
      radial.fromBufferAttribute(p, i).normalize()
      v.fromBufferAttribute(normal, i).lerp(radial, 0.57).normalize()
      normal.setXYZ(i, v.x, v.y, v.z)
    }
    return geo
  }
  const trunk = kind === 'trunk',
    twig = kind === 'twig',
    sides = twig ? 4 : trunk ? 24 : 8
  const pieces = []
  function limb(x0, dx, radius, radial, angle, segments) {
    const g = new T.CylinderGeometry(radius * (radial ? 0.09 : 0.36), radius, 1, radial ? 5 : sides, segments)
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      const a = p.getX(i),
        b = -p.getZ(i),
        t = p.getY(i) + 0.5
      const rough = 1 + 0.083 * Math.sin(16 * Math.atan2(a, b) + 1.4 * t)
      const tip = t > 0.999 ? 0.007 * Math.sin(41 * a + 11 * b) : 0
      const bow = (Math.sin(t * 5.4) * 0.41 + Math.sin(t * 9) * 0.13) * (trunk ? 0.83 : 1.55)
      const u = a * rough + radial * t + bow,
        v = b * rough + 0.26 * Math.sin(6 * t)
      p.setXYZ(
        i,
        x0 + dx * t + tip,
        u * Math.cos(angle) - v * Math.sin(angle),
        u * Math.sin(angle) + v * Math.cos(angle),
      )
    }
    g.computeVertexNormals()
    pieces.push(g)
  }
  limb(-0.5, 1, 1, 0, 0, trunk ? 14 : twig ? 2 : 7)
  if (twig) limb(-0.12, 0.39, 0.45, 3.8, 1.9, 1)
  if (!twig) {
    for (let j = 0; j < (trunk ? 10 : 4); j++) {
      const root = trunk && j < 7
      limb(
        root ? -0.43 : -0.28 + 0.17 * (j % 4),
        root ? -0.09 : 0.19,
        root ? 0.46 : 0.34,
        root ? 2.45 + 0.82 * Math.sin(j) : 4.3 + 1.6 * Math.sin(j),
        j * 2.4,
        4,
      )
    }
  }
  return mergeGeometries(pieces)
}

export function debrisMaterial(kind) {
  const stone = kind === 'stone'
  const m = new T.MeshStandardMaterial({ roughness: 0.83 })
  m.customProgramCacheKey = () => kind
  m.onBeforeCompile = (s) => {
    s.vertexShader =
      'varying vec3 bark;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n bark=position;')
    s.fragmentShader =
      'varying vec3 bark;\n' +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
      #include <color_fragment>
      ${
        stone
          ? `
        float vein=sin(dot(bark,vec3(3.,16.,6.))+sin(6.*bark.x));
        diffuseColor.rgb*=.91+.06*vein+.042*sin(bark.x*33.+bark.z*11.);
      `
          : `
        float streak=sin(39.*atan(bark.y,bark.z)+3.*sin(13.*bark.x)+2.*sin(bark.z*24.));
        diffuseColor.rgb*=.91+.095*streak;
      `
      }
    `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          '#include <roughnessmap_fragment>\n roughnessFactor=mix(.59,.94,smoothstep(.04,.18,diffuseColor.g));',
        )
  }
  return m
}

// Use the visible bed and snout directly, not a capped difference between
// two raw depth fields. Keep each piece rigid by fitting a single axis.
export function followSurface(mesh, skin, size, kind) {
  mesh.geometry.setAttribute(
    'support',
    new T.InstancedBufferAttribute(new Float32Array(mesh.instanceMatrix.count * 3), 3),
  )
  mesh.customDepthMaterial = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking })
  for (const material of [mesh.material, mesh.customDepthMaterial]) {
    const compile = material.onBeforeCompile,
      key = material.customProgramCacheKey()
    material.customProgramCacheKey = () => key + '-support-' + kind
    material.onBeforeCompile = (shader) => {
      compile.call(material, shader)
      if (material === mesh.material)
        shader.fragmentShader =
          'varying float coating;\n' +
          shader.fragmentShader.replace(
            '#include <roughnessmap_fragment>',
            `
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.051,.037,.026),coating*.88);
        #include <roughnessmap_fragment>
      `,
          )
      shader.uniforms.skin = skin
      shader.uniforms.extent = { value: size }
      shader.vertexShader =
        `
        uniform sampler2D skin;
        uniform float extent;
        attribute vec3 support;
        varying float coating;
        vec2 levelAt(vec2 pos){
          float n=float(textureSize(skin,0).x);
          return texture2D(skin,pos*((1.-1./n)/extent)+.5).rg;
        }
      ` +
        shader.vertexShader.replace(
          '#include <project_vertex>',
          `
        vec4 mvPosition=instanceMatrix*vec4(transformed,1.);
        vec3 axis=instanceMatrix[0].xyz;
        vec2 origin=instanceMatrix[3].xz;
        vec2 surface=levelAt(${kind === 'twig' ? 'mvPosition.xz' : 'origin'});
        float radius=length(instanceMatrix[1].xyz);
        float underside=(instanceMatrix[1].y*position.y+instanceMatrix[2].y*position.z)/radius;
        coating=support.z*(1.-smoothstep(-.3,.57,underside+.16*sin(position.x*39.)));
        ${
          kind === 'twig'
            ? `
        // Light brush follows the local film with a single lookup.
        float wet=smoothstep(.01,.12,surface.y);
        float buoyancy=support.y>.5 ? -.28 : mix(.29,.08,wet);
        mvPosition.y=surface.x+radius*(buoyancy+underside)+support.x;
        `
            : `
        vec2 arm=normalize(axis.xz)*length(axis)*.38;
        float left=levelAt(origin-arm).x,right=levelAt(origin+arm).x;
        float span=length(arm)*2.;
        float wet=smoothstep(.01,.12,surface.y);
        float slope=clamp((right-left)/span,-mix(.94,.24,wet),mix(.94,.24,wet));
        float bearing=max(surface.x,min(.5*(left+right),surface.x+radius*.32));
        // Thin pieces conform to the dry shoulder instead of bridging
        // a slope on the averaged end heights.
        float y=bearing+radius*mix(.33,.08,wet)+support.x;
        if(support.y>.5)y=surface.x-.28*radius;
        ${kind === 'clast' ? 'y=surface.x-radius*.34;' : ''}
        mvPosition.y+=y-instanceMatrix[3].y+(slope*length(axis.xz)-axis.y)*position.x;
        if(radius<.039 && wet<.98 && support.x<.01 && support.y<.5){
          float ground=levelAt(mvPosition.xz).x;
          float dry=ground+radius*(.29+underside);
          mvPosition.y=mix(dry,mvPosition.y,wet);
        }
        `
        }
        mvPosition=modelViewMatrix*mvPosition;
        gl_Position=projectionMatrix*mvPosition;
      `,
        )
    }
  }
}
