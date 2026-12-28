import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { bankShade } from "../examples/ways-contact.js"
import { rootBed } from "../examples/ways-roots.js"
import { bootDepth, winterStand } from "../examples/ways-thaw.js"
import { createWays } from '../src/ways.js'
import { survey, surveyQueries } from '../examples/ways-line.js'
import { basalt, heather, screeBed } from "../examples/ways-heath.js"
import { shoots, canopy, stake, stock, blade, armHeight, rowShoot } from "../examples/ways-vines.js"
import { addCells } from '../examples/ways-batches.js'
import { ridgeHeight } from "../examples/ways-sky.js"
import { crownSpray, tree, trunk, tuft, fern, ivy, twigFan } from '../examples/ways-trees.js'
import { wornTread, deckBoard, kerb } from '../examples/ways-footing.js'
import { cultivated, furrow, rowOffset } from '../examples/ways-rows.js'

test('seasonal tree assembly keeps stems while shedding foliage', () => {
  for (const study of [2,3,4,5]) {
    const counts = new Map()
    tree((kind,...values) => {
      assert.ok(values.every(Number.isFinite))
      counts.set(kind, (counts.get(kind) ?? 0) + 1)
    }, () => .45, 0, 0, 0, .35, 7, study)
    assert.equal(counts.get(6), 1)
    assert.ok(counts.get(1) > 5)
    assert.equal(counts.has(4), study !== 5)
    if(study===5) assert.ok(counts.has(7))
  }
})

test('example footprints and vegetation have finite positions and normals', () => {
  for (const shape of [crownSpray(THREE), basalt(THREE), basalt(THREE,1), basalt(THREE,2), heather(THREE), stake(THREE), stock(THREE), stock(THREE,true), fern(THREE), ivy(THREE), rowShoot(THREE), blade(THREE), blade(THREE,true), deckBoard(), deckBoard(-.26,1.35), kerb(), twigFan(THREE), wornTread(), trunk(THREE), trunk(THREE,true), tuft(THREE), tuft(THREE,true)]) {
    for (const name of ['position','normal']) {
      assert.ok(shape.getAttribute(name).array.every(Number.isFinite))
    }
    shape.dispose()
  }
})

test('worked soil follows the vines and leaves the travel lane clear', () => {
  for (let z = -29; z <= 29; z += .5) {
    for (const side of [-1,1]) {
      const centre = side * 2.7 + rowOffset(z)
      assert.ok(cultivated(centre,z) > .98)
      assert.ok(Number.isFinite(furrow(centre,z)))
    }
    assert.equal(cultivated(0,z), 0)
  }
})

test('all six walk lines interpolate their control points in traversal order', () => {
  for (let id = 0; id < 6; id++) {
    const { points, centre } = survey(id)
    let previous = Infinity
    for (const [x, z] of points) {
      assert.ok(z < previous)
      assert.ok(Math.abs(centre(z) - x) < 1e-10)
      previous = z
    }
  }
})

test('fine scatter recovers its full density after walking away and back', () => {
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera()
  const batch = Array.from({ length: 20 }, () => [new THREE.Matrix4(), new THREE.Color()])
  addCells(scene, new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), batch, true)
  const [mesh] = scene.children
  camera.position.z = 60
  mesh.onBeforeRender(null, scene, camera)
  assert.ok(mesh.count > 0 && mesh.count < batch.length)
  camera.position.z = 0
  mesh.onBeforeRender(null, scene, camera)
  assert.equal(mesh.count, batch.length)
})

test('root strips bury both margins and expose a crown on either bank', () => {
  const height = (x,z) => .6*x-.1*z
  for(const side of [-1,1]){
    const roots = rootBed()
    roots.trace(2*side,1,.4,side,height,()=>{},()=>.4)
    const geo = roots.geometry()
    const p = geo.attributes.position
    const above = i => p.getY(i)-height(p.getX(i),p.getZ(i))
    assert.ok(above(4)>0)
    for(let i=0;i<p.count;i+=9){
      assert.ok(above(i)<0 && above(i+8)<0)
    }
    assert.ok(geo.attributes.normal.getY(4)>0)
    geo.dispose()
  }
})

test('winter compaction follows alternating steps on both sides of zero', () => {
  for(let i=-40;i<=40;i++){
    const x=(i%2===0?-1:1)*.109+.071*Math.sin(i*1.72)
    const z=i*.62+.082*Math.cos(i*2.39)
    assert.equal(bootDepth(x,z),.027)
    assert.equal(bootDepth(x,z+.31),0)
    assert.equal(bootDepth(.6,z),0)
  }
})

test('both vine arms join the stock and finish at the fruit stem', () => {
  for(const bend of [-.09,0,.09]) for(const side of [-1,1]){
    assert.equal(armHeight(0,bend,side),.68)
    assert.ok(Math.abs(armHeight(1,bend,side)-.72)<1e-10)
    assert.ok(armHeight(.5,bend,side)>.69)
  }
})

test('interleaved root forks never create triangles across the bank', () => {
  const bed=rootBed()
  bed.trace(1,0,.46,1,()=>0,()=>{},()=>.5)
  const geo=bed.geometry()
  const p=geo.attributes.position
  assert.ok(p.count>25*9)
  const indices=geo.index.array
  for(let i=0;i<indices.length;i+=3){
    for(let j=0;j<3;j++){
      const a=indices[i+j], b=indices[i+(j+1)%3]
      assert.ok(Math.hypot(p.getX(a)-p.getX(b),p.getZ(a)-p.getZ(b))<.2)
    }
  }
  geo.dispose()
})

test('bank shade cancels planes and shades a concave cut', () => {
  const plane=bankShade((x,z)=>.25*x-.125*z,64)
  const hollow=bankShade(x=>Math.abs(x)*.5,64)
  assert.ok(plane.every(v=>v===0))
  assert.ok(hollow[32*65+32]>.3)
  assert.ok(hollow.every(v=>v>=0 && v<=.53))
})

test('the outside of the root collar is buried on a bank', () => {
  const bed=rootBed()
  const height=(x,z)=>.35*z+.12*x
  bed.collar(-2,4,.32,height)
  const geometry=bed.geometry()
  const p=geometry.attributes.position
  for(let i=p.count-49;i<p.count;i++){
    assert.ok(p.getY(i)<height(p.getX(i),p.getZ(i)))
  }
  assert.ok(geometry.attributes.normal.getY(246)>0)
  geometry.dispose()
})

test('winter snow wells follow the same deterministic stand outside the path', () => {
  const survey = () => winterStand({ mask: () => 0 }, () => 0)
  const { trees, drift } = survey()
  assert.deepEqual(trees, survey().trees)
  assert.ok(trees.length > 0)
  for (const { x, z } of trees) {
    assert.ok(Math.abs(x) >= 1.6)
    assert.ok(drift(x,z) >= -.13 && drift(x,z) <= .11)
  }
  const isolated = trees.find(t => trees.every(o => o === t || Math.hypot(t.x-o.x,t.z-o.z) > 3))
  assert.ok(drift(isolated.x,isolated.z) < 0)
  assert.ok(drift(isolated.x+isolated.r+.29,isolated.z) > 0)
})

test('survey shortcut preserves shoulders, distant ground and crossing wear', () => {
  const terrain = (x,z) => .04*x + .18*Math.sin(z)
  for(const id of [0,1,2,3,4,5]){
    const lines=[{points:survey(id).points,width:2,gauge:id===1?1.09:0,
      hollow:id===3?1.15:0,ditch:id===1?.065:0}]
    if(id===2) lines.push({points:[[-30,0],[30,0]],width:1})
    const profile=createWays({lines,terrain})
    const q=surveyQueries(profile,lines,terrain,createWays({lines}))
    for(let x=-28;x<=28;x+=.5) for(const z of [-20,0,9,15]){
      assert.equal(q.mask(x,z),profile.mask(x,z))
      assert.equal(q.height(x,z),profile.height(x,z))
    }
  }
})

test('large scree reserves its footprint without suppressing loose chips', () => {
  const settle=screeBed()
  assert.equal(settle(1,2,.22),.22)
  assert.ok(settle(1.05,2,.22)<.06)
  assert.equal(settle(1,2,.04),.04)
  assert.equal(settle(2,2,.22),.22)
})

test('grape blades form closed rings around the attachment', () => {
  for(const young of [false,true]){
    const geometry=blade(THREE,young)
    const p=geometry.attributes.position
    assert.equal(p.getX(0),0)
    assert.equal(p.getY(0),0)
    const uses=new Map()
    const ids=geometry.index.array
    for(let i=0;i<ids.length;i+=3) for(let j=0;j<3;j++){
      const a=ids[i+j], b=ids[i+(j+1)%3]
      assert.ok(a<p.count && b<p.count && a!==b)
      const key=Math.min(a,b)*p.count+Math.max(a,b)
      uses.set(key,(uses.get(key)??0)+1)
    }
    const counts=[...uses.values()]
    assert.equal(counts.filter(n=>n===1).length,(p.count-1)/2)
    assert.ok(counts.every(n=>n<=2))
    geometry.dispose()
  }
})

test('every foreground blade starts at the end of a supporting cane', () => {
  for(const emit of [canopy,shoots]){
    let count=0, tip
    const cane=(_x,_y,_z,x,y,z)=>{ tip=[x,y,z] }
    emit((kind,x,y,z)=>{
      if(kind!==8 && kind!==11) return
      count++
      assert.ok(Math.hypot(x-2-tip[0],y-3-tip[1],z-4-tip[2])<1e-8)
    },cane,()=>.46,2,3,4,.038,.74)
    assert.ok(count>=12)
  }
})

test('winter bypass preserves tread depth and melt stops beyond each tree', () => {
  const z=.082, shoulder=1.28+.17*Math.sin(z*.93)
  assert.equal(bootDepth(shoulder-.109,z),bootDepth(-.109,z))
  const {trees,thaw}=winterStand({mask:()=>0},()=>0)
  assert.equal(thaw(0,0),0)
  for(const {x,z} of trees) assert.equal(thaw(x,z),1)
})

test('the distant ridge closes smoothly and contains no metre-scale spikes', () => {
  for(let i=0;i<3;i++){
    const r=44+9*i
    const sample=a=>ridgeHeight(r*Math.sin(a),r*Math.cos(a),i,true)
    const step=Math.PI/1024
    for(let k=0;k<2048;k++){
      const a=k*step
      assert.ok(Math.abs(sample(a-step)+sample(a+step)-2*sample(a))<.08)
    }
  }
})

test('each grape has a stalk terminating inside the berry', () => {
  let count=0, tip
  const stalk=(_x,_y,_z,x,y,z)=>{ tip=[x,y,z] }
  shoots((kind,x,y,z)=>{
    if(kind!==9) return
    assert.ok(Math.hypot(x-2-tip[0],y-3-tip[1],z-4-tip[2])<1e-8)
    count++
  },stalk,()=>.46,2,3,4,.038,.74,stalk)
  assert.ok(count>=24)
})

test('winter tracks separate after the first step', () => {
  const z=4*.62+.082*Math.cos(4*2.39)
  const x=-.109+.071*Math.sin(4*1.72)
  assert.equal(bootDepth(x,z),.027)
  assert.equal(bootDepth(x+1.28+.17*Math.sin(z*.93),z),0)
})

test('boardwalk rails meet with the same tangent across survey knots',()=>{
  const {points,centre}=survey(0)
  for(const [,z] of points.slice(1,-1)){
    const h=.0001
    assert.ok(Math.abs(centre(z+h)+centre(z-h)-2*centre(z))<1e-8)
  }
})
