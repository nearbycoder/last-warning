// Reads the GLBs the Bloodshot pipeline writes and packs them into one 32-byte vertex stream.
export const STRIDE = 32
/// Every model file. The game, the lab and the homepage all load this list.
export const MODELS = ['set', 'arms', 'vale', 'enforcer', 'runner', 'duelist', 'warden', 'maitre']
/// The build ships each model twice: as it is, and gzipped to under half. Ask for the small one where it can be unpacked.
export const packed = typeof DecompressionStream === 'function' ? '.gz' : ''
/// Some hosts unpack on the way and some don't, so look at the bytes instead of the headers.
export async function unpack(b) { const u = new Uint8Array(b); return u[0] === 0x1f && u[1] === 0x8b ? new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : u.byteLength === u.buffer.byteLength ? u.buffer : u.slice().buffer }
/// One model file, by its plain address.
export async function getGLB(url) {
  if (packed) try { const r = await fetch(url + packed); if (r.ok) return parseGLB(await unpack(await r.arrayBuffer())) } catch {}
  const r = await fetch(url); if (!r.ok) throw new Error(`${url}: ${r.status}`); return parseGLB(await r.arrayBuffer())
}
export function parseGLB(buf) {
  const dv = new DataView(buf), n = dv.getUint32(12, true)
  const g = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, n))), bin = 28 + n
  const view = i => {
    const a = g.accessors[i], v = g.bufferViews[a.bufferView], off = bin + (v.byteOffset || 0) + (a.byteOffset || 0)
    const comps = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type]
    const T = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array, 5120: Int8Array, 5122: Int16Array }[a.componentType]
    const step = v.byteStride ? v.byteStride / T.BYTES_PER_ELEMENT : comps
    return { d: new T(buf, off, (a.count - 1) * step + comps), n: a.count, step, k: a.normalized ? 1 / { 5121: 255, 5123: 65535, 5120: 127, 5122: 32767 }[a.componentType] : 1 }
  }
  return g.meshes.map(m => {
    const p = m.primitives[0], at = p.attributes, P = view(at.POSITION), N = view(at.NORMAL), C = view(at.COLOR_0), M = view(at._MATERIAL)
    const J = at.JOINTS_0 != null && view(at.JOINTS_0), W = at.WEIGHTS_0 != null && view(at.WEIGHTS_0), I = view(p.indices)
    const out = new ArrayBuffer(P.n * STRIDE), f = new Float32Array(out), i8 = new Int8Array(out), u8 = new Uint8Array(out)
    for (let i = 0; i < P.n; i++) {
      const o = i * 8, b = i * 32
      for (let k = 0; k < 3; k++) { f[o + k] = P.d[i * P.step + k]; i8[b + 12 + k] = Math.max(-127, Math.min(127, Math.round(N.d[i * N.step + k] * N.k * 127))) }
      // Square-root encode so eight bits are enough for near-black fabrics.
      for (let k = 0; k < 3; k++) u8[b + 16 + k] = Math.round(Math.sqrt(Math.max(0, C.d[i * C.step + k] * C.k)) * 255)
      u8[b + 19] = Math.round(C.d[i * C.step + 3] * C.k * 255)
      const mk = M.k === 1 ? 1 : 255 * M.k
      for (let k = 0; k < 4; k++) u8[b + 20 + k] = M.d[i * M.step + k] * mk
      if (J) { let s = 0; for (let k = 0; k < 4; k++) { u8[b + 24 + k] = J.d[i * J.step + k]; const w = k < 3 ? Math.min(255 - s, Math.round(W.d[i * W.step + k] * W.k * 255)) : 255 - s; s += w; u8[b + 28 + k] = w } }
      else u8[b + 28] = 255
    }
    return { name: m.name, verts: u8, index: Uint32Array.from(I.d.subarray(0, I.n)), count: P.n }
  })
}
