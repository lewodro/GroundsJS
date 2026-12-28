// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
import { smooth, swellNoise as noise } from '../src/surfaces/base.js'
import * as T from 'three'

export const daylight = `
      float hash(vec2 p){
        vec3 a=fract(p.xyx*vec3(.1031,.103,.0973));
        a+=dot(a,a.yzx+33.33);
        return fract((a.x+a.y)*a.z);
      }
      float cloud(vec2 p){
        vec2 i=floor(p),f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
                   mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
      }
      vec3 daylight(vec3 d,vec3 lightDir){
        float h=max(.0,d.y);
        float glow=pow(max(0.,dot(lightDir,d)),4.);
        vec3 zenith=mix(vec3(.79,.81,.82),vec3(.126,.316,.60),1.-exp(-5.*h));
        vec2 q=d.xz*vec2(1.7,4.1)/(.047+h);
        float v=.51*cloud(q)+.26*cloud(q*2.18)+.15*cloud(q*4.5)+.08*cloud(q*9.4);
        float mist=smoothstep(.45,.79,v)*smoothstep(.0,.13,h);
        return mix(zenith,vec3(.94,.9,.84),.69*mist)+glow*vec3(.5,.32,.14);
      }
`

// A distant sheet of streak cloud. Evaluate only where the ground leaves sky visible.
export function atmosphere(scene, sun) {
  const sky = new T.Mesh(new T.SphereGeometry(390, 32, 16), new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    uniforms: { lightDir: { value: sun.position.clone().normalize() } },
    vertexShader: `
      varying vec3 ray;
      void main(){
        ray=position-cameraPosition;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      uniform vec3 lightDir;
      varying vec3 ray;
      ${daylight}
      void main(){
        gl_FragColor=vec4(daylight(normalize(ray),lightDir),1.);
        #include <colorspace_fragment>
      }`
  }))
  sky.renderOrder = 20
  scene.add(sky)
}

// Expand the front and sides of the plot into progressively coarser rings.
// A narrow overlap below the edge hides mismatched tessellation.
export function ranges(scene, ground, name) {
  const basalt = ['volcanic', 'ashStripes', 'lavaRafts', 'slateScree'].includes(name)
  const field = ['tilth', 'churnedLoam', 'ploughed'].includes(name)
  const seed = name.length * 71 + name.charCodeAt(0)
  const base = new T.Color(basalt ? 0x655f5b : field ? 0x796341 : 0xba926e)
  const positions = [], colours = [], indices = []
  const columns = 520, rows = 155
  for (let i = 0; i <= columns; i++) {
    const u = i * 4 / columns - 2
    const dx = Math.max(-1, Math.min(1, u)), dz = Math.max(-1, Math.abs(u) - 2)
    const edge = ground.at(20 * dx, 20 * dz)
    for (let j = 0; j <= rows; j++) {
      const r = 19.65 * 12 ** (j / rows)
      const x = r * dx, z = r * dz
      // Oblique strata turn with the valley. Keep radial and lateral
      // sampling proportional, dropping unresolved crags at distance.
      const bend = 19 * noise(.027 * z, .022 * x, seed + 2)
      const fold = noise((x + bend) * .014, (z + .54 * x) * .018, seed)
      const ridge = noise((x + bend) * .043, (z - .74 * x) * .031, seed + 1)
      const cut = noise(.11 * x + .078 * z, .076 * z + .18 * bend, 1113)
      const spine = r + 23 * fold + 6 * ridge
      const rise = smooth(45, 70, spine) * (1 - smooth(70, 96, spine))
      const range = smooth(87, 152, spine)
      const peak = (basalt ? 23 : 12) * range + 2.3 * rise
      const y = (field ? .49 : 1) * peak * (.81 * fold + .29 * ridge + .22 * cut
        + .105 * noise(x * .21, z * .17, 1114))
        + .67 * ridge + .29 * cut
      // A hard lava cap survives above a scarp of retreating softer
      // layers. Breaches along intersecting joints shed fans of talus.
      let bench = 0, exposure = 0
      if (basalt && r > 26) {
        const joint = noise((x - .37 * z) * .084, (z + .54 * x) * .061, seed + 3)
        const fracture = Math.abs(Math.sin(.21 * x + .32 * z + 2.71 * joint))
        const front = .42 * fold + .58 * ridge + .16 * (cut - .5) - .14 * (1 - fracture)
        const cap = smooth(.49, .57, front)
        const fan = smooth(.28, .52, front)
        const apron = smooth(34, 79, r) * smooth(.21, .71, joint + .19 * cut)
        const talus = noise(.39 * x, .31 * z, seed + 4) + .43 * noise(.71 * x, .69 * z, seed + 5)
        bench = apron * (1.76 * fan + cap * (1.43 + 1.83 * joint) + 1.16 * talus + 1.21 * cut)
        // Laterally offset resistant beds interrupt the radial mesh lines.
        const stratum = y + .14 * x - .071 * z + 1.18 * joint
        const part = stratum - Math.floor(stratum)
        const step = smooth(.18, .41, part) - part
        const chute = (1 - smooth(.01, .31, fracture)) * smooth(.14, .71, ridge)
        bench += apron * (1.24 * step - 2.71 * chute)
        exposure = apron * (cap - fan + .29 * (fracture - .5) + .36 * step - .41 * chute)
      }
      let stubble = 0
      if (field) {
        // Adjacent fallow strips turn across the plough line. Spoil
        // accumulates at the headland and drains into a shallow ditch.
        const verge = z + 29 + .23 * x + 3.2 * noise(x * .086, z * .041, seed + 6)
        const rise = noise(x * .061, z * .057, seed + 7)
        const rough = noise(.61 * x, .48 * z, seed + 8)
        const head = Math.exp(-.32 * verge * verge)
        bench = smooth(20, 33, r) * (1.72 * rise + .22 * rough)
          + head * (.11 + .74 * rough) * smooth(.26, .67, rise) - .29 * Math.exp(-.73 * (verge - 2.4) ** 2)
        stubble = smooth(-.87, .87, -verge) * smooth(.23, .64, rise + .21 * rough)
        exposure = .51 * (rough - .5) - .44 * head * rise
          - .41 * smooth(-1, 5, verge) + .36 * Math.sin(.42 * x - .26 * z + 2.4 * rise) * stubble
      }
      // Local furrows and ditch walls stop at the edge of the field.
      // Avoid extruding the last cross section across the entire apron.
      const blend = smooth(20, field ? 21.3 : 33, r)
      positions.push(x, edge * (1 - blend) + (y + bench) * blend - (j === 0 ? .27 : 0), z)
      const tone = (.58 + .56 * cut + .29 * ridge) * (1 - .52 * range) * (1 + .68 * exposure)
      colours.push(base.r * tone * (1 + .26 * stubble),
        base.g * tone * (1 + .71 * stubble), base.b * tone * (1 - .27 * stubble))
      if (i && j) {
        const k = i * (rows + 1) + j, prev = k - rows - 1
        indices.push(prev - 1, k - 1, k, prev - 1, k, prev)
      }
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(colours, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  const material = new T.MeshLambertMaterial({ vertexColors: true })
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 rock;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nrock=position;')
    shader.fragmentShader = `
      varying vec3 rock;
      float fleck(vec3 p){
        vec3 a=fract(floor(p)*vec3(.1231,.117,.1031));
        a+=dot(a,a.yzx+33.33);
        return fract((a.x+a.y)*a.z);
      }
    ` + shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      float pixel=length(fwidth(rock));
      float grit=mix(fleck(rock*8.),.5,smoothstep(.03,.18,pixel));
      float talus=mix(fleck(rock*vec3(2.,5.,1.7)),.5,smoothstep(.14,.57,pixel));
      float layer=sin(rock.y*14.+rock.x*.32+talus*2.+grit);
      float outcrop=fleck(rock*.76+.33*talus+.18*grit);
      diffuseColor.rgb*=.47+.16*outcrop+.47*grit+.35*talus+.074*layer*(1.-smoothstep(.05,.46,pixel));
    `)
  }
  scene.add(new T.Mesh(geo, material))
}

// A low windward ramp and a shorter lee slope. The crest bends around
// hollows and dies away where two neighbouring drifts coalesce.
export function drift(x, z) {
  const turn = 2.8 * noise(.16 * x, .14 * z, 1147)
  const phase = .115 * z + .037 * x + .21 * turn
  const t = phase - Math.floor(phase)
  return smooth(0, 1, Math.min(t / .31, (1 - t) / .69)) * (.11 + .47 * noise(.13 * x, .18 * z, 1148))
}

export function approach(name, profile) {
  const field = ['tilth', 'ploughed'].includes(name)
  const height = profile ?? ((x, z) => .18 * noise(x * .36, z * .29, 1149))
  const seed = 1150 + name.length * 7
  return (x, z) => {
    const base = height(x, z)
    if (z > -6) return base
    const front = -z + 4 * noise(.17 * x, .13 * z, seed)
    const ridge = smooth(10, 17, front) * (1 - smooth(17, 22, front))
    const rise = name === 'lavaRafts' ? .69 : field ? .47 : name === 'saltPan' ? .61 : 1.53
    return base + rise * ridge * (.34 + .91 * noise(x * .13, z * .21, seed + 1)
      + .22 * noise(x * .63, z * .46, seed + 2))
  }
}
