// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createGrounds } from '../src/height.js'

/** One raw little-endian float32 plane per channel. No renderer or canvas. */
export async function writeGround(grid, directory) {
  const { columns, rows, x0, z0, dx, dz } = grid
  await mkdir(directory, { recursive: true })
  const maps = {}
  for (const [key, values] of Object.entries(grid.maps)) {
    if (!/^[a-zA-Z]+$/.test(key) || values.length !== columns * rows)
      throw new RangeError('Unexpected map')
    const bytes = new DataView(new ArrayBuffer(values.length * 4))
    for (let i=0; i<values.length; i++) bytes.setFloat32(i*4,values[i],true)
    maps[key] = key + '.f32'
    await writeFile(join(directory,maps[key]),new Uint8Array(bytes.buffer))
  }
  const water = grid.waterTriangles()
  const triangles = new DataView(new ArrayBuffer(water.length * 4))
  for(let i=0;i<water.length;i++) triangles.setFloat32(4*i,water[i],true)
  await writeFile(join(directory,'water.f32'),new Uint8Array(triangles.buffer))
  const manifest = {columns,rows,x0,z0,dx,dz,maps,water:'water.f32',
    format:'float32-le', units:'metres', order:'X fastest, rows along positive Z, Y up'}
  await writeFile(join(directory,'ground.json'),JSON.stringify(manifest,null,2)+'\n')
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [, , file, directory, width, height=width] = process.argv
  if (!file || !directory) throw new Error('Expected options.mjs directory [columns rows]')
  const {default:settings, grid={}} = await import(pathToFileURL(resolve(file)).href)
  const { bake={}, ...source } = settings
  const camp=typeof bake==='function'
  const options=camp?{...settings.imprints,...grid}:bake
  const resolution=width===undefined ? options.resolution : [Number(width),Number(height)]
  const field=camp?settings:createGrounds(source)
  await writeGround(field.bake({...options,resolution}),directory)
}
