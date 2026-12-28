import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createWays, getSurface } from '../src/index.js'

const line = { points:[[0,-10],[0,10]], width:2.4, gauge:1.4, ditch:.3 }
test('wheel beds, crown and wet shoulder follow the line',()=>{
  const way = createWays({lines:[line]})
  const out = {}
  assert.equal(way.sample(.7,0,out),out)
  assert.ok(out.height < way.height(0,0))
  assert.ok(out.growth < way.sample(0,0).growth)
  assert.ok(way.damp(1.72,0) > way.damp(0,0))
  assert.throws(()=>createWays({lines:[{...line,gauge:3}]}))
})
test('overlapping approaches wear the corners',()=>{
  const a = {points:line.points}, b = {points:[[-10,0],[10,0]]}
  assert.ok(createWays({lines:[a,b]}).mask(.74,.74)>createWays({lines:[a]}).mask(.74,.74))
})
test('ice shelves stay inside their relief envelope',()=>{
  const ice = getSurface('puddleIce')
  for(let i=0;i<500;i++) {
    const depth = ice.depth(i*.01,i*.13)
    assert.ok(depth<=0 && depth>=-ice.relief)
  }
})
test('a remote route leaves terrain intact and seasonal values stay bounded',()=>{
  const options = {lines:[line],terrain:(x,z)=>z*.12, shade:()=>.7}
  const spring = createWays({...options,season:'spring'})
  const autumn = createWays({...options,season:'autumn'})
  const winter = createWays({...options,season:'winter'})
  assert.equal(spring.height(50,10),1.2)
  assert.ok(spring.damp(0,0)>autumn.damp(0,0))
  assert.ok(autumn.sample(1,2).litter>spring.sample(1,2).litter)
  assert.ok(winter.sample(0,2).growth<spring.sample(0,2).growth)
  assert.throws(()=>createWays({lines:[{...line,ditch:Infinity}]}))
})
