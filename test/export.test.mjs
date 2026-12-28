import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createGrounds } from '../src/height.js'
import { writeGround } from '../tools/export-ground.mjs'

test('offline maps preserve metre coordinates, X stride and dry level sentinels',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'ground-'))
  try {
    const grid=createGrounds({height:(x,z)=>10*z+x}).bake({size:[4,3],resolution:[5,4]})
    await writeGround(grid,dir)
    const meta=JSON.parse(await readFile(join(dir,'ground.json'),'utf8'))
    const y=await readFile(join(dir,meta.maps.height))
    assert.equal(y.length,4*5*4)
    assert.equal(y.readFloatLE(0),-17)
    assert.equal(y.readFloatLE(4),-16)
    assert.equal(y.readFloatLE(20),-7)
    const water=await readFile(join(dir,meta.maps.puddleLevel))
    assert(Number.isNaN(water.readFloatLE(0)))
  } finally {
    await rm(dir,{recursive:true,force:true})
  }
})
