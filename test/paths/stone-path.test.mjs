import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Vector3,Raycaster} from 'three'
import {buildStructure,createWalkSurface} from './kit.mjs'
import {buildFlags} from '../../src/paths/flags.js'

const path=[{x:-3,z:.4},{x:0,z:-.46},{x:3,z:.52}]
const grade=(x,z)=>2-.09*x+.03*z
const near=(a,b)=>assert.ok(Math.abs(a-b)<2e-5,a+' vs '+b)
test('the walk mesh and crown rays agree on tilted flagstones, cobbles and split slabs',()=>{
  for(const profile of ['flags','coursed','cobbles','earth']){
    const model=buildStructure('stonePath',path,{profile},grade)
    try{
      const {plan}=model
      const walk=createWalkSurface(grade)
      walk.add('stone',plan)
      model.group.updateMatrixWorld(true)
      const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0))
      assert.equal(plan.connectors.length,2)
      for(const {id,center} of plan.parts.filter(p=>p.center)){
        const {x,y,z}=center
        ray.ray.origin.set(x,7,z)
        const hit=ray.intersectObject(model.group)[0]
        near(hit.point.y,y)
        near(walk.sample(x,z).floorY,y)
        assert.equal(walk.sample(x,z).partId,id)
        assert.ok(hit.face.normal.y>.84)
      }
      assert.equal(model.stats.batches,1)
    }finally{model.dispose()}
  }
})

test('closed paths preserve the same stone IDs at low detail',()=>{
  const circle=Array.from({length:37},(_,i)=>({x:4*Math.cos(i*Math.PI/18),z:4*Math.sin(i*Math.PI/18)}))
  const build=detail=>buildStructure('stonePath',circle,{profile:'flags',detail})
  const a=build('full'),b=build('low')
  try{
    assert.equal(a.plan.closed,true)
    assert.equal(a.plan.connectors.length,0)
    assert.deepEqual(a.plan.parts.map(p=>p.id),b.plan.parts.map(p=>p.id))
    assert.ok(a.stats.triangles>b.stats.triangles)
    const sections=a.plan.stonePath.sections
    near(sections[0].center.x,sections.at(-1).center.x)
    near(sections[0].center.z,sections.at(-1).center.z)
  }finally{a.dispose();b.dispose()}
})

test('reject rills and walls, folded edges, sharp ledges and impossible sizes',()=>{
  for(const opts of [{profile:'rill'},{walls:'left'},{stoneSize:.08},{width:5},{gap:-1},{profile:'xyz'}])
    assert.throws(()=>buildStructure('stonePath',path,opts))
  assert.throws(()=>buildStructure('stonePath',path,{},x=>x<0?0:1))
  assert.throws(()=>buildStructure('stonePath',[path[0],path[1],path[0]],{}))
})

const arc = Array.from({ length: 81 }, (_, i) => {
  const t = i / 40 - 1;
  return { x: t * 3.2, z: t * t * 0.95 + 0.011 * Math.sin(i * 2.7) };
});
const slope = (x, z) => 0.13 * x - 0.06 * z;
const level = (a, b) => assert.ok(Math.abs(a - b) <= 1e-6, a + ' != ' + b);
test('the half-bond preserves shared radial cuts and planar tops on a cross slope', () => {
  const result = buildFlags('paving', arc, { rows: 3, gap: 0.002, slabLength: 1.2 }, slope);
  const { parts, anchors } = result.plan;
  assert.ok(anchors.length < arc.length / 2);
  assert.deepEqual(anchors[0], arc[0]);
  assert.deepEqual(anchors.at(-1), arc.at(-1));
  assert.ok(parts.some(p => p.middle));
  for (const p of parts) {
    for (const i of [2, 3, 6, 7]) {
      const { x, y, z } = p.corners[i];
      level(y, slope(x, z) + 0.028);
      assert.ok(p.corners[i - 2].y < slope(x, z));
    }
    if (p.middle) {
      for (const { x, y, z } of [p.middle[1], p.middle[3]]) level(y, slope(x, z) + 0.028);
    }
  }
  // A full stone in the central row meets the joint between two outside
  // stones. A straight chord here used to leave a visible crescent-shaped gap.
  for (const p of parts.filter(p => p.row === 1 && p.middle)) {
    const adjacent = parts.filter(q => q.row === 0);
    const nearest = Math.min(...adjacent.flatMap(q => [q.corners[6], q.corners[7]].map(v => v.distanceTo(p.middle[1]))));
    assert.ok(nearest < 0.004);
  }
});
