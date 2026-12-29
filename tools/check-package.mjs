// Build the published files as a consumer would. Run with npm run check:package.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { copyFile, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const run = (cwd, ...args) => execFileSync(process.execPath, args, { cwd, stdio: 'inherit' })
if (process.argv[2] === '--consumer') await verify(process.cwd())
else {
  const dir = await mkdtemp(join(tmpdir(), 'grounds-package-'))
  const npm = process.env.npm_execpath
  try {
    run('.', npm, 'pack', '--silent', '--pack-destination', dir)
    const [tarball] = await readdir(dir)
    await writeFile(join(dir, 'package.json'), '{"type":"module","private":true}')
    run(dir, npm, 'install', '--no-audit', '--no-fund', '--prefer-offline', '--ignore-scripts', '--legacy-peer-deps',
      './' + tarball, 'three@0.187.0', 'vite@8.4.6', 'esbuild@0.28.2', 'webpack@5.114.5', 'rollup@4.71.1',
      '@rollup/plugin-node-resolve@16.1.0', '@web/rollup-plugin-import-meta-assets@2.3.3')
    // Native bundler modules stay locked on Windows until the process exits.
    run(dir, fileURLToPath(import.meta.url), '--consumer')
  } finally { await rm(dir, { recursive: true, force: true }) }
}

async function verify(dir) {
  const pkg = join(dir, 'node_modules/groundsjs')
  const readme = await readFile(join(pkg, 'README.md'), 'utf8')
  const [, code] = readme.split('## Quick start')[1].match(/```js\r?\n([\s\S]+?)```/)
  assert.match(code, /await loadTextures\(\)/)
  await writeFile(join(dir, 'main.js'), code)
  await writeFile(join(dir, 'index.html'), '<script type="module" src="./main.js"></script>')
  run(dir, 'node_modules/vite/bin/vite.js', 'build', '--outDir', 'vite')
  run(dir, 'node_modules/esbuild/bin/esbuild', 'main.js', '--bundle', '--format=esm',
    '--conditions=grounds-assets', '--loader:.webp=file', '--outdir=esbuild')

  const require = createRequire(join(dir, 'package.json'))
  const tool = name => import(pathToFileURL(require.resolve(name)))
  const config = JSON.parse(await readFile(join(pkg, 'package.json'), 'utf8'))
  assert.ok(!config.browser && !config.imports, 'bare imports must not require browser or imports aliases')
  for (const path of Object.keys(config.exports)) {
    if (path.includes('*')) continue
    const entry = await tool('groundsjs' + path.slice(1))
    assert.ok(Object.keys(entry).length, 'empty entry ' + path)
    if (path === '.' || path === './nodes') assert.equal(typeof entry.readField, 'function')
  }
  const { default: webpack } = await tool('webpack')
  const compiler = webpack({
    context: dir, entry: './main.js', mode: 'production',
    output: { path: join(dir, 'webpack') }, optimization: { minimize: false },
  })
  try {
    const stats = await new Promise((ok, fail) => compiler.run((error, result) => error ? fail(error) : ok(result)))
    assert.ok(!stats.hasErrors(), stats.toString({ all: false, errors: true }))
  } finally { await new Promise(done => compiler.close(done)) }

  const { rollup } = await tool('rollup')
  const { nodeResolve } = await tool('@rollup/plugin-node-resolve')
  const { importMetaAssets } = await tool('@web/rollup-plugin-import-meta-assets')
  const bundle = await rollup({ input: join(dir, 'main.js'), plugins: [nodeResolve({ browser: true }), importMetaAssets()] })
  try { await bundle.write({ dir: join(dir, 'rollup'), format: 'esm' }) }
  finally { await bundle.close() }

  // Request the actual optimized dependency, then fetch the maps it references.
  const { createServer } = await tool('vite')
  const dev = await createServer({
    root: dir, configFile: false, server: { host: '127.0.0.1', port: 0 },
    optimizeDeps: { include: ['groundsjs'] },
  })
  try {
    await dev.listen()
    const base = dev.resolvedUrls.local[0]
    const entry = await (await fetch(new URL('main.js', base))).text()
    const [, route] = entry.match(/["']([^"']*groundsjs[^"']*)["']/)
    const url = new URL(route, base)
    const source = await (await fetch(url)).text()
    for (const name of ['gravel', 'gravel-normal', 'lawn']) {
      const file = name + '.webp'
      const asset = [...source.matchAll(/["']([^"']*\.webp)["']/g)].find(m => m[1].endsWith('/' + file))
      assert.ok(asset, 'Vite dev is missing ' + file)
      const bytes = await (await fetch(new URL(asset[1], url))).arrayBuffer()
      assert.ok(Buffer.from(bytes).equals(await readFile(join(pkg, 'textures', file))), 'Vite dev ' + name)
    }
  } finally { await dev.close() }

  const missing = []
  for (const build of ['vite', 'esbuild', 'webpack', 'rollup']) {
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

  // Exercise raw source imports, an older Vite-style prebundle and a relocated CDN bundle.
  // Three's image decoder needs a DOM. Check the actual resolved URLs against the files instead.
  await writeFile(join(dir, 'maps.js'), "export { loadTextures } from 'groundsjs'")
  const bundled = 'node_modules/.vite/deps/maps.mjs'
  run(dir, 'node_modules/esbuild/bin/esbuild', 'maps.js', '--bundle', '--format=esm', '--external:three',
    '--outfile=' + bundled)
  await copyFile(join(dir, bundled), join(dir, 'cdn.mjs'))
  await writeFile(join(dir, 'node-maps.js'), "export { loadTextures } from 'groundsjs/nodes'")
  run(dir, 'node_modules/esbuild/bin/esbuild', 'node-maps.js', '--bundle', '--format=esm', '--external:three',
    '--conditions=grounds-assets', '--loader:.webp=file', '--outfile=esbuild/node-maps.js')
  const three = await import(pathToFileURL(join(dir, 'node_modules/three/build/three.module.js')))
  const load = three.TextureLoader.prototype.loadAsync
  three.TextureLoader.prototype.loadAsync = async url => {
    const bytes = await readFile(new URL(url))
    assert.equal(bytes.toString('ascii', 8, 12), 'WEBP')
    return new three.Texture()
  }
  try {
    for (const entry of [join(pkg, 'src/index.js'), join(pkg, 'src/nodes/index.js'), join(dir, bundled),
      join(dir, 'esbuild/node-maps.js')]) {
      const { loadTextures } = await import(pathToFileURL(entry))
      const maps = await loadTextures()
      maps.dispose()
    }
    const cdn = await import(pathToFileURL(join(dir, 'cdn.mjs')))
    await assert.rejects(cdn.loadTextures(), /loadTextures\(baseUrl\)/)
    const base = pathToFileURL(join(pkg, 'textures'))
    for (const path of [base, base.href + '/']) (await cdn.loadTextures(path)).dispose()
  } finally { three.TextureLoader.prototype.loadAsync = load }
}
