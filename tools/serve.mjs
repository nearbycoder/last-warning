// Static dev server for dist/. Usage: node tools/serve.mjs [port]
import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { join, normalize, extname } from 'node:path'
import { fileURLToPath } from 'node:url'
const root = fileURLToPath(new URL('../dist/', import.meta.url)), port = +(process.argv[2] || 4173)
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary', '.wgsl': 'text/plain; charset=utf-8', '.json': 'application/json', '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.webm': 'video/webm', '.mp4': 'video/mp4' }
createServer(async (q, r) => {
  try {
    let p = normalize(join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname)))
    if (!p.startsWith(root)) throw 0
    if ((await stat(p)).isDirectory()) p = join(p, 'index.html')
    const b = await readFile(p), h = { 'content-type': types[extname(p)] || 'application/octet-stream', 'cache-control': 'no-cache', 'accept-ranges': 'bytes' }, m = /^bytes=(\d*)-(\d*)$/.exec(q.headers.range || '')
    // Without ranges a video cannot be wound on, and Safari will not play it at all.
    if (m && (m[1] || m[2])) {
      const from = m[1] ? +m[1] : Math.max(0, b.length - +m[2]), to = m[1] && m[2] ? Math.min(+m[2], b.length - 1) : b.length - 1; if (from > to) { r.writeHead(416, { 'content-range': `bytes */${b.length}` }); return r.end() }
      r.writeHead(206, { ...h, 'content-length': to - from + 1, 'content-range': `bytes ${from}-${to}/${b.length}` }); return r.end(b.subarray(from, to + 1))
    }
    r.writeHead(200, { ...h, 'content-length': b.length }); r.end(b)
  } catch { r.writeHead(404, { 'content-type': 'text/plain' }); r.end('not found') }
}).listen(port, '127.0.0.1', () => console.log(`http://localhost:${port}/`))
