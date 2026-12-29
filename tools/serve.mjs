// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
// Restricted requests to local hosts and public files under the checkout.
// Share the demo server with the local thumbnail generator.
import { createServer } from 'node:http'
import { realpathSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { extname, isAbsolute, join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = realpathSync.native(new URL('..', import.meta.url)), port = +(process.env.PORT ?? 4720)
const types = {
  // Changed to serve the bundled launch font locally.
  '.ttf': 'font/ttf',
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.webp': 'image/webp',
  '.css': 'text/css', '.glb': 'model/gltf-binary', '.mjs': 'text/javascript', '.mp4': 'video/mp4'
}

export function localFile(url) {
  try {
    const path = decodeURIComponent(url.split(/[?#]/, 1)[0])
    if (!path.startsWith('/') || path.startsWith('//') || /[\\:\0]/.test(path)) return null
    if (path.split('/').some(part => part.startsWith('.'))) return null
    // Resolve the final file as well as its parent, including directory indexes.
    const file = realpathSync.native(join(root, path.endsWith('/') ? path + 'index.html' : path))
    const name = relative(root, file)
    if (isAbsolute(name) || name.split(sep).some(part => part.startsWith('.'))) return null
    return file
  } catch { return null }
}

export function demoServer() {
  return createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff')
    const host = req.headers.host?.toLowerCase()
    if (!['127.0.0.1', 'localhost'].some(name => host === name || host === name + ':' + req.socket.localPort))
      return res.writeHead(403).end()
    if (req.method !== 'GET' && req.method !== 'HEAD')
      return res.writeHead(405, { Allow: 'GET, HEAD' }).end()
    try {
      const file = localFile(req.url)
      if (!file) return res.writeHead(404).end()
      const body = await readFile(file)
      res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream',
        'content-length': body.length }).end(req.method === 'HEAD' ? undefined : body)
    } catch { res.writeHead(404).end() }
  })
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  demoServer().listen(port, '127.0.0.1', () => console.log(`http://127.0.0.1:${port}/examples/launch.html`))
}
