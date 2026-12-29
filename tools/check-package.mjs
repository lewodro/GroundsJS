// Build the published files as a consumer would. Run with npm run check:package.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const dir = await mkdtemp(join(tmpdir(), 'grounds-package-'))
const run = (cwd, ...args) => execFileSync(process.execPath, args, { cwd, stdio: 'inherit' })
const npm = process.env.npm_execpath
try {
  run('.', npm, 'pack', '--silent', '--pack-destination', dir)
  const [tarball] = await readdir(dir)
  await writeFile(join(dir, 'package.json'), '{"type":"module","private":true}')
  run(dir, npm, 'install', '--no-audit', '--no-fund', '--prefer-offline', '--ignore-scripts', '--legacy-peer-deps',
    './' + tarball, 'three@0.187.0', 'vite@8.4.6', 'esbuild@0.28.2')
  const pkg = join(dir, 'node_modules/groundsjs')
  const readme = await readFile(join(pkg, 'README.md'), 'utf8')
  const [, code] = readme.split('## Quick start')[1].match(/```js\r?\n([\s\S]+?)```/)
  assert.match(code, /await loadTextures\(\)/)
  await writeFile(join(dir, 'main.js'), code)
  await writeFile(join(dir, 'index.html'), '<script type="module" src="./main.js"></script>')
  run(dir, 'node_modules/vite/bin/vite.js', 'build', '--outDir', 'vite')
  run(dir, 'node_modules/esbuild/bin/esbuild', 'main.js', '--bundle', '--format=esm',
    '--conditions=grounds-assets', '--loader:.webp=file', '--outdir=esbuild')

  const missing = []
  for (const build of ['vite', 'esbuild']) {
    const root = join(dir, build)
    const files = await readdir(root, { recursive: true })
    const js = (await Promise.all(files.filter(f => f.endsWith('.js')).map(f => readFile(join(root, f), 'utf8')))).join('')
    for (const name of ['gravel', 'gravel-normal', 'lawn']) {
      const expected = await readFile(join(pkg, 'textures', name + '.webp'))
      let found = false
      for (const file of files.filter(f => f.endsWith('.webp'))) {
        if (js.includes(file.replaceAll('\\', '/')) && expected.equals(await readFile(join(root, file)))) found = true
      }
      if (!found) missing.push(build + '/' + name)
    }
  }
  assert.deepEqual(missing, [], 'Missing or unreferenced maps')

  // String lookup must work without importing presets or loading maps.
  await writeFile(join(dir, 'slabs.js'), `
    import { createSurfaces } from 'groundsjs'
    const ground = createSurfaces({ layers: ['slabs'], size: [.5, .5] })
    if (ground.surfaceAt(0, 0).name !== 'slabs') throw Error('Missing built-in surface')
    ground.dispose()
  `)
  run(dir, 'node_modules/esbuild/bin/esbuild', 'slabs.js', '--bundle', '--format=esm',
    '--outdir=plain', '--metafile=plain.json')
  run(dir, 'plain/slabs.js')
  const { outputs } = JSON.parse(await readFile(join(dir, 'plain.json'), 'utf8'))
  assert.deepEqual(Object.keys(outputs), ['plain/slabs.js'])
  const sources = Object.keys(outputs['plain/slabs.js'].inputs)
  assert.ok(!sources.some(name => name.endsWith('/presets.js')), 'unused presets in surface bundle')
  assert.ok(!sources.some(name => name.includes('/src/nodes/')), 'WebGL bundle includes nodes')
} finally {
  await rm(dir, { recursive: true, force: true })
}
