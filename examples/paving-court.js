// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
import { createPavingMaterial } from '../src/paving.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { Shape, ExtrudeGeometry, Mesh, DodecahedronGeometry, MeshStandardMaterial, Vector3, Color, InstancedMesh, Matrix4 } from 'three'
import { hash4 } from '../src/hash.js'

// Limestone is bedded horizontally. Long sediment seams and water
// running down from the sill have different directions and scales.
function ashlar(){
  const mat=createPavingMaterial({vertexColors:false,roughness:.84,bump:.12})
  const base=mat.onBeforeCompile
  mat.customProgramCacheKey=()=> 'court-limestone'
  mat.onBeforeCompile=shader=>{
    base(shader)
    shader.fragmentShader=shader.fragmentShader.replace(
      '#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      float run=vPave.x+vPave.z;
      vec2 wall=vec2(run,vPave.y);
      vec4 bed=texture2D(stoneGrain,wall*vec2(.13,2.4)+.034*pa.rg);
      vec4 seep=texture2D(stoneGrain,wall*vec2(1.34,.08));
      float layer=smoothstep(.57,.74,bed.r+.16*(pb.g-.5));
      float wick=1.-smoothstep(.05,.72,vPave.y+.31*(pa.g-.5)+.22*(seep.r-.5));
      float rain=smoothstep(.52,.72,seep.b+.21*(pa.g-.5))*(1.-smoothstep(.51,.93,vPave.y));
      diffuseColor.rgb*=vec3(1.04,1.13,1.25)*(.91+.27*bed.g-.16*layer);
      diffuseColor.rgb*=mix(vec3(1.),vec3(.51,.52,.414),max(wick*(.43+.46*pa.r),.59*rain));
      `)
  }
  return mat
}

// Return walls and recessed bays give polished surfaces something to reflect
// at grazing angles and put human-scale shadows across the tiled threshold.
export function court(scene) {
  const mesh = new InstancedMesh(new RoundedBoxGeometry(1,1,1,1,.028), ashlar(), 1024)
  const matrix = new Matrix4(), colour = new Color()
  let count = 0
  function stone(x, y, z, width, height, depth, tint, gain = 1) {
    matrix.makeScale(width, height, depth).setPosition(x, y, z)
    mesh.setMatrixAt(count, matrix)
    mesh.setColorAt(count++, colour.setHex(tint).multiplyScalar(gain))
  }
  // Three courses above the sill carry a semicircular head. The
  // spandrels close the space between the curved soffit and the next bed.
  function windowBay(x) {
    const spring=1.19, z=-4.89, radius=.645
    const reveal=new Shape()
    reveal.moveTo(-.89,2.1)
    reveal.lineTo(-.89,spring)
    reveal.lineTo(-.81,spring)
    reveal.absarc(0,spring,.81,Math.PI,0,true)
    reveal.lineTo(.89,spring)
    reveal.lineTo(.89,2.1)
    function carve(path,depth,tint) {
      const relief=new Mesh(new ExtrudeGeometry(path,{depth,bevelSize:.004,
        bevelThickness:.004,bevelSegments:1,curveSegments:18}),
        new MeshStandardMaterial({color:tint,roughness:.86}))
      relief.position.set(x,0,z)
      relief.castShadow=relief.receiveShadow=true
      scene.add(relief)
    }
    carve(reveal,.186,0xa69a82)
    for (let k=0;k<15;k++) {
      const a=(k+.018)*Math.PI/15,b=(k+.982)*Math.PI/15
      const ring=new Shape()
      ring.absarc(0,spring,radius-.006,a,b,false)
      ring.absarc(0,spring,k===7 ? .86 : .811,b,a,true)
      ring.closePath()
      carve(ring,k===7 ? .322 : .272, k===7 ? 0xd1c2a9 : [0xb19d83,0xc0ad94,0x9e8d77][k%3])
    }
    for (const sign of [-1,1]) {
      // The skewback spans the entire arch bed and bears on two jamb courses.
      for (let j=0;j<2;j++) stone(x+sign*.767,.755+.23*j,-4.765,.245,.228,.292,0xbbab93)
      stone(x+sign*.755,1.114,-4.738,.274,.035,.337,0x948671)
      stone(x+sign*.755,1.161,-4.733,.292,.061,.394,0xd4bea0)
      stone(x+sign*.767,.481,-4.698,.296,.22,.355,0x988771)
    }
    stone(x,.536,-4.71,1.82,.047,.363,0x897966)
    stone(x,.597,-4.73,1.836,.088,.441,0xc9b290)
    // Set the metalwork behind the stone lip.
    for(let i=-5;i<=5;i++) {
      const u=i*.116
      // Embed each tenon beyond the curved soffit. Square bosses
      // cover the lead sockets and the rail intersects both jambs.
      const top=spring+Math.sqrt(radius*radius-u*u)
      stone(x+u,(.61+top+.045)/2,-4.709,.021,top+.045-.61,.024,0x332c24)
      stone(x+u,.651,-4.709,.057,.024,.065,0x493b2c)
      stone(x+u,.682,-4.709,.035,.057,.042,0x372d25)
      stone(x+u,top-.012,-4.709,.041,.046,.048,0x362a21)
      stone(x+u,1.185,-4.689,.043,.059,.046,0x453526)
    }
    stone(x,1.185,-4.705,1.43,.033,.039,0x554435)
    for(const sign of [-1,1]) stone(x+sign*.638,1.185,-4.705,.034,.103,.106,0x392c22)
  }
  for (let side = -1; side <= 1; side++) {
    function block(u,y,v,w,h,d,c,g) {
      if (side) stone(side * (3.4 - v),y,u,d,h,w,c,g)
      else stone(u,y,-4.8 + v,w,h,d,c,g)
    }
    if (!side) {
      for(const x of [-1.335,1.335]) windowBay(x)
      block(0,.27,-.16,10,.63,.32,0x514839)
      block(0,2.5,-.16,10,.804,.32,0x514839)
      for (const x of [-2.67,0,2.67]) block(x,1.34,-.16,.89,1.52,.32,0x514839)
    } else if (side > 0) block(0,1.3,-.16,10,3,.32,0x514839)
    else block(0,.134,-.048,10,.31,.16,0x514839)
    for (let i=-5; i<=5; i++) {
      const x=i*.89
      for (let j=0; j<(side<0 ? 1 : 7); j++) {
        if (!side && j>=2 && j<=6) {
          if (i%3===0 || Math.abs(i)>3) block(x,.141+j*.302,0,.881,.294,.218,0xae9b81)
          continue
        }
        const [u,v,t]=hash4(i,j,332)
        const gain=(.69+.45*u)*(j===0 ? .63 : j===1 ? .86 : 1)
        const shift=(j%2)*.445
        const joint=.31+.23*t
        if (v<.35) {
          block(x+shift-.445+joint/2,.141+j*.302,0,joint-.009,.294,.206,0xbfb8a4,gain)
          block(x+shift+joint/2,.141+j*.302,0,.881-joint,.294,.218,0xc0ad94,gain)
        } else block(x+shift,.141+j*.302,0,.881,.294,.19+.039*v,0xc0ad94,gain)
      }
      // A projecting water table with a shaded underside.
      if(side>=0){
        block(x,.548,.123,.886,.067,.166,0xb3a896)
        block(x,.495,.094,.887,.038,.129,0x776b59)
      }
      block(x,.076,.073,.885,.177,.16,0x7d7366)
      block(x,.172,.074,.885,.019,.17,0xe3ceb1)
      if (i%3===0) {
        // Stacked drums with a recessed face and narrow projecting arrises.
        for (let k=0;k<8;k++) {
          const y=.53+.36*k
          const gain=.78+.3*hash4(i,k,337)[0]
          block(x,y,.165,.33,.354,.285,0xb6a48c,gain)
          for (const sign of [-1,1]) {
            block(x+sign*.136,y,.299,.051,.353,.089,0xd1bb9c,gain)
            block(x+sign*.098,y,.31,.018,.349,.026,0x8c7c69,gain)
          }
          if (k===1 || k===4) block(x,y+.18,.176,.387,.044,.39,0xd4c0a3)
        }
        block(x,.108,.19,.52,.256,.52,0x928473)
        block(x,.26,.19,.46,.052,.45,0xcebaa0)
        block(x,.32,.19,.39,.07,.39,0xad9982)
      }
    }
  }
  mesh.count=count
  mesh.castShadow=mesh.receiveShadow=true
  scene.add(mesh)
}

// Project the actual skirts of the buttresses onto the floor.
function clearance(x,z) {
  function gap(u,v) {
    const lateral=Math.abs(u-2.67*Math.round(u/2.67))-.26
    return Math.min(v-.153,Math.max(lateral,v-.45))
  }
  return Math.min(gap(x,z+4.8),gap(z,3.4-Math.abs(x)))
}

export function courtFooting(ground) {
  ground.setContacts([{shape:clearance,reach:.24}])
  const crumbs=new InstancedMesh(new DodecahedronGeometry(),
    new MeshStandardMaterial({roughness:.93}),1800)
  const matrix=new Matrix4(), color=new Color()
  const scale=new Vector3()
  let count=0
  for (let side=-1;side<=1;side++) for (let i=-1;i<=1;i++) {
    // Mortar flakes catch against the exposed corners of each plinth.
    for (let j=0;j<200;j++) {
      const [a,b,c,d]=hash4(j,3*i+side,873)
      const u=i*2.67+(a<.5 ? -1 : 1)*(.26+.26*(b-.34)**3)
      const v=.155+.44*c
      const x=side ? side*(3.4-v) : u, z=side ? u : v-4.8
      const r=.002+.018*d**5
      if (clearance(x,z)<r) continue
      matrix.makeRotationY(8*b)
      matrix.scale(scale.set(r,.38*r,.73*r))
      matrix.setPosition(x,ground.at(x,z)+.001,z)
      crumbs.setMatrixAt(count,matrix)
      crumbs.setColorAt(count++,color.setHex(a>.7 ? 0x9a7954 : 0x564633).multiplyScalar(.5+c))
    }
  }
  crumbs.count=count
  crumbs.castShadow=crumbs.receiveShadow=true
  ground.group.add(crumbs)
}
