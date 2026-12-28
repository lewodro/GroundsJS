// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
// Share the demo server with the local thumbnail generator.
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url)), port = +(process.env.PORT ?? 4720)
const types = {
  // Changed to serve the bundled launch font locally.
  '.ttf': 'font/ttf',
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.webp': 'image/webp',
  '.css': 'text/css', '.glb': 'model/gltf-binary', '.mjs': 'text/javascript', '.mp4': 'video/mp4'
}

export function localFile(url) {
  const path = decodeURIComponent(new URL(url, 'http://x').pathname)
  const file = normalize(join(root, path))
  if (!file.startsWith(root)) return null
  return file.endsWith(sep) ? join(file, 'index.html') : file
}

export function demoServer() {
  return createServer(async (req, res) => {
    try {
      const file = localFile(req.url)
      if (!file) return res.writeHead(403).end()
      const body = await readFile(file)
      res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' }).end(body)
    } catch { res.writeHead(404).end() }
  })
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  demoServer().listen(port, '127.0.0.1', () => console.log(`http://127.0.0.1:${port}/examples/launch.html`))
}
