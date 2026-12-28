import assert from 'node:assert/strict'
import test from 'node:test'
import { createGrounds } from '../src/height.js'

function crossing(angle, strength = 1, offset = 0) {
  const u = Math.cos(angle), v = Math.sin(angle), d = .6 + offset
  return {
    points: [-3, 3].map(t => [u*t-v*d, v*t+u*d]),
    width: 5, gauge: 1.2, rutWidth: .08, strength
  }
}

test('two and five crossing cuts keep the deepest bed and never add depths', () => {
  for (const n of [2, 5]) for (const step of [.16, .53, Math.PI/2]) {
    const paths = Array.from({length:n}, (_, i) => crossing(i*step, 1-i*.1))
    const one = createGrounds({paths:[paths[0]]}).sample(0,0)
    for (const order of [paths, paths.slice().reverse()]) {
      const both = createGrounds({paths:order}).sample(0,0)
      assert.equal(both.y, one.y)
      assert.equal(both.rut, 1)
      assert.equal(both.wet, one.wet)
    }
  }
})

test('only a later rim can displace an earlier bed', () => {
  const wheel = crossing(0), rim = crossing(.85, 1, .08*.73)
  const at = order => createGrounds({paths:[wheel,{...rim,order}]}).at(0,0)
  assert(at(1) > at(-1) + .01)
  assert.equal(at(-1), createGrounds({paths:[wheel]}).at(0,0))
})

test('narrow tyres do not grow with lane width and paired tyres leave a gap', () => {
  for(const rutWidth of [.06,.12]) for(const width of [3,8]) {
    const path = {...crossing(0),width,rutWidth}
    const pair = createGrounds({paths:[path]})
    assert.equal(pair.sample(0,0).rut,1)
    assert.equal(pair.sample(0,rutWidth).rut,0)
    const dual = createGrounds({paths:[{...path,wheels:4}]})
    assert.equal(dual.sample(0,0).rut,0)
    assert.equal(dual.sample(0,.74*rutWidth).rut,1)
    assert.equal(dual.sample(0,-.74*rutWidth).rut,1)
  }
})

test('overlapping walks retain a sole, compact the path and fade to untouched soil', () => {
  const walk = {points:[[0,0],[4,0]],spacing:0,wander:0}
  const a = createGrounds({walks:[walk]})
  const b = createGrounds({walks:[walk,walk]})
  const toe = b.sample(.05,0)
  assert(toe.footprint>.9 && toe.density>a.sample(.05,0).density)
  assert(toe.directionX>.95 && toe.y<0 && toe.y>-.04)
  assert.equal(b.sample(.1,.45).density,0)
  assert.equal(b.at(.1,.45),0)
  const grid=b.bake({size:[2,2],resolution:[101,101]})
  assert(Math.max(...grid.height)>0)
})

test('standing discs stay level across triangle boundaries on a steep slope',()=>{
  const ground=createGrounds({height:(x,z)=>.4*x-.17*z,uneven:.12,
    standing:[{position:[.13,.14],radius:.38}]})
  const grid=ground.bake({size:[3,3],resolution:[37,40]})
  const out={}
  for(let i=0;i<100;i++){
    const x=.13+.38*Math.cos(i),z=.14+.38*Math.sin(i)
    assert.equal(grid.query(x,z,out),out)
    assert(Math.abs(out.y-ground.at(.13,.14))<.01)
    assert(out.ny>.999)
  }
  assert.equal(grid.query(4,4),null)
})

test('triangle interpolation and face normals use the rendered diagonal',()=>{
  const grid=createGrounds({height:(x,z)=>x*z}).bake({size:[1,1],centre:[.5,.5],resolution:[2,2]})
  for(const [x,z] of [[.2,.7],[.8,.4]]){
    const p=grid.query(x,z)
    assert(Math.abs(p.y-Math.min(x,z))<1e-6)
    assert(Math.abs(p.ny-Math.SQRT1_2)<1e-6)
    assert(Math.abs((x<z?p.nx:p.nz)+p.ny)<1e-6)
  }
})

test('coarse filtered normals stay finite and narrow wheel masks survive',()=>{
  const g=createGrounds({paths:[crossing(.4)]}).bake({size:[2,2],resolution:[257,257]})
  const far=g.filtered(25)
  assert(far.columns<g.columns && Math.max(...far.rut)>.25)
  assert(Number.isFinite(far.query(0,0).ny))
})

test('open slopes drain, closed hollows have independent horizontal spill levels',()=>{
  const options={size:[6,4],resolution:[121,81],puddles:true}
  const dry=createGrounds({height:(x,z)=>x*.13+z*.07}).bake(options)
  assert.equal(dry.waterTriangles().length,0)
  const basins=createGrounds({height:(x,z)=>x*.13-Math.max(0,1-((Math.abs(x)-1.5)**2+z*z))}).bake(options)
  const left=basins.puddleLevel[40*121+30],right=basins.puddleLevel[40*121+90]
  assert(left<right && right-left>.25)
  const tri=basins.waterTriangles()
  assert(tri.length>0)
  for(let k=0;k<tri.length;k+=9){
    assert.equal(tri[k+1],tri[k+4])
    assert.equal(tri[k+1],tri[k+7])
  }
  assert(Math.max(...basins.shore)>0)
})

test('per-basin requests stop at the lowest outlet and small pools can be suppressed',()=>{
  const field=createGrounds({height:(x,z)=>x*x+z*z})
  const options={size:[2,2],resolution:[41,41]}
  const bake=puddles=>field.bake({...options,puddles})
  assert.equal(bake({level:()=>9}).puddleLevel[840],1)
  assert.equal(bake({level:()=>.25}).puddleLevel[840],.25)
  assert.equal(bake({fill:.04,minDepth:.05}).waterTriangles().length,0)
})

test('coarse vertex samples preserve a narrow off-centre cut on a wide route',()=>{
  const grid=createGrounds({paths:[crossing(0,1,.05)]}).bake({size:[2,2],resolution:[21,21]})
  assert(grid.rut[220]>.1 && grid.height[220]<0)
})

test('twenty-five coincident wheel beds cannot excavate beyond one cut',()=>{
  const paths=Array.from({length:25},(_,i)=>crossing(i*.39))
  const g=createGrounds({paths}), first=createGrounds({paths:[paths[0]]})
  assert.equal(g.at(0,0),first.at(0,0))
  assert.equal(g.sample(0,0).rut,1)
  assert.equal(g.sample(0,0).wet,first.sample(0,0).wet)
})

test('wander and slip remain seeded and distinct from a straight pass',()=>{
  const path=crossing(0)
  const bent=seed=>createGrounds({paths:[{...path,wander:.07,slip:.04}],seed})
  const a=bent(123),b=bent(123),c=bent(321),straight=createGrounds({paths:[path]})
  let changed=0,distinct=0
  for(let i=0;i<80;i++){
    const x=i*.06-2.4
    assert.equal(a.at(x,0),b.at(x,0))
    if(a.at(x,0)!==straight.at(x,0))changed++
    if(a.at(x,0)!==c.at(x,0))distinct++
  }
  assert(changed>0 && distinct>0)
})
