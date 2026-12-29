// Downloads, with progress counted in bytes that have really arrived, and plain advice when something can't start.
import { packed, unpack } from './glb.js'
const wait = ms => new Promise(r => setTimeout(r, ms))
export class Cargo {
  /// `files` is [path, rough size in bytes]. The guess only stands in until the server says how big the file is.
  constructor(base, files, on) { this.base = base; this.on = on; this.all = new Map(files.map(([path, size]) => [path, { path, size, got: 0 }])); this.top = 0 }
  tell() { let got = 0, size = 0; for (const f of this.all.values()) { got += f.done ? f.size : Math.min(f.got, f.size * 0.99); size += f.size } this.top = Math.max(this.top, got / size); this.on({ part: this.top, got, size }) }
  /// Fetch everything that hasn't arrived yet. Safe to call again after a failure: finished files are kept.
  fetch() { return Promise.all([...this.all.values()].map(f => f.task ||= this.one(f).then(d => { f.data = d; f.done = true; this.tell() }, e => { f.task = null; throw e }))) }
  async one(f) {
    for (let go = 0; ; go++) {
      const stop = f.stop = new AbortController(); let idle, slow = () => { clearTimeout(idle); idle = setTimeout(() => stop.abort(), 20000) }; slow(); f.got = 0
      try {
        // The last try accepts a copy the browser already has, however old: better than nothing on a dead connection.
        const small = packed && !f.plain && f.path.endsWith('.glb'), r = await fetch(this.base + f.path + (small ? packed : ''), { signal: stop.signal, cache: go === 2 ? 'force-cache' : 'default' }); if (!r.ok && small) { clearTimeout(idle); f.plain = true; go--; continue }
        if (!r.ok) throw Object.assign(new Error(`${f.path}: ${r.status}`), { status: r.status })
        // A compressed file arrives as more bytes than its header says, so only an uncompressed length can be trusted.
        const n = r.headers.get('content-encoding') ? 0 : +r.headers.get('content-length'); if (n) f.size = n; const parts = [], rd = r.body.getReader()
        for (;;) { const { done, value } = await rd.read(); if (done) break; slow(); parts.push(value); f.got += value.length; if (f.got > f.size) f.size = f.got; this.tell() }
        clearTimeout(idle); f.size = f.got; const out = new Uint8Array(f.got); let at = 0; for (const p of parts) { out.set(p, at); at += p.length } return small ? new Uint8Array(await unpack(out)) : out
      } catch (e) { clearTimeout(idle); if (go === 2 || e.status === 404 || this.over) throw Object.assign(new Error(f.path), { kind: 'download', path: f.path, status: e.status }); await wait(500 + go * 1200) }
    }
  }
  stop() { this.over = true; for (const f of this.all.values()) f.stop?.abort() }
  bytes(path) { return this.all.get(path).data }
  text(path) { return new TextDecoder().decode(this.bytes(path)) }
  url(path, type) { return URL.createObjectURL(new Blob([this.bytes(path)], { type })) }
  drop() { for (const f of this.all.values()) f.data = null }
}

/// What to tell someone whose browser can't draw the game, most likely cause first.
export function advice() {
  const u = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(u) || /Macintosh/.test(u) && navigator.maxTouchPoints > 1, fire = /Firefox\//.test(u), saf = /Safari\//.test(u) && !/Chrom(e|ium)|Edg\//.test(u), v = +(u.match(/(?:Chrome|Firefox|Version)\/(\d+)/)?.[1] || 0), linux = /Linux/.test(u) && !/Android/.test(u)
  if (!isSecureContext) return ['The address needs to be secure', 'Browsers only allow WebGPU on https pages. Open this page again with https:// at the front.', []]
  if (navigator.gpu) return ['The graphics card is out of reach', 'Your browser supports WebGPU, but it wasn’t given a graphics card to use.', ['Open your browser’s settings, search for “graphics acceleration” and turn it on.', 'Restart the browser completely.', linux ? 'On Linux, WebGPU may also need switching on at chrome://flags.' : 'If that doesn’t do it, update your graphics driver or your system.']]
  if (ios) return ['This version of iOS is too old', 'Last Warning is drawn with WebGPU, which arrived in Safari 26.', ['Update to iOS or iPadOS 26 or newer in Settings, General, Software Update.']]
  if (saf) return ['This version of Safari is too old', 'Last Warning is drawn with WebGPU, which arrived in Safari 26.', ['Update macOS in System Settings, General, Software Update.', 'Or open this page in a current Chrome or Edge.']]
  if (fire) return ['Firefox can’t draw this here yet', 'Last Warning is drawn with WebGPU. Firefox has it on Windows and on recent Macs.', [...v < 145 ? ['Update Firefox to its newest version.'] : [], 'Or open this page in a current Chrome or Edge.']]
  return ['This browser can’t draw the game', 'Last Warning is drawn with WebGPU, a newer way for pages to use the graphics card.', [v && v < 113 ? `You have version ${v}. It needs 113 or newer.` : 'Update your browser.', 'Or open this page in a current Chrome, Edge or Safari.']]
}
/// Only a touch screen: no mouse, no controller. A keyboard case or a pad changes the answer.
export const touchOnly = () => navigator.maxTouchPoints > 0 && !matchMedia('(any-pointer:fine)').matches && ![...navigator.getGamepads?.() || []].some(Boolean)
