// The renderer: a fixed list of passes over buffers the Blood frame builder fills.
import { STRIDE } from './glb.js'
/// Lights per grid cell, as in engine/rendering/frame.blood and shaders/common.wgsl. Skeletons that fit in one frame.
const GRID_CAP = 24, CAST_CAP = 96
const HDR = 'rgba16float', DEPTH = 'depth32float'
export const QUALITY = {
  // detail picks shadow, haze and occlusion sample counts in the shaders; noise is the volume's edge in texels.
  low: { scale: 0.7, msaa: 1, spot: 1024, sun: 1024, mirror: 0.35, half: 0.33, detail: 0, noise: 64 },
  medium: { scale: 0.85, msaa: 1, spot: 2048, sun: 2048, mirror: 0.5, half: 0.4, detail: 1, noise: 128 },
  high: { scale: 1, msaa: 4, spot: 4096, sun: 2048, mirror: 0.6, half: 0.5, detail: 2, noise: 128 },
  ultra: { scale: 1, msaa: 4, spot: 4096, sun: 4096, mirror: 1, half: 0.5, detail: 3, noise: 128 },
}
const MIRROR_MIPS = 5, BLOOM = 7

export async function openGPU() {
  if (!navigator.gpu) throw new Error('nogpu')
  const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' })
  if (!adapter) throw new Error('nogpu')
  const need = { maxStorageBuffersPerShaderStage: 6 }
  const device = await adapter.requestDevice({ requiredFeatures: adapter.features.has('timestamp-query') ? ['timestamp-query'] : [], requiredLimits: adapter.limits.maxStorageBuffersPerShaderStage >= 8 ? {} : need })
  return { adapter, device, info: adapter.info || {} }
}

export class Renderer {
  constructor(canvas, gpu, shaders, meshNames, models, quality) {
    this.canvas = canvas; this.dev = gpu.device; this.sh = shaders; this.q = { ...quality }; this.dyn = 1
    this.ctx = canvas.getContext('webgpu'); this.format = navigator.gpu.getPreferredCanvasFormat()
    this.ctx.configure({ device: this.dev, format: this.format, alphaMode: 'opaque', usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC })
    this.geometry(meshNames, models); this.buffers(); this.layouts(); this.stats = { draws: 0, tris: 0 }
  }
  geometry(names, models) {
    const d = this.dev; let nv = 0, ni = 0; for (const m of models) { nv += m.count; ni += m.index.length }
    const V = new Uint8Array(nv * STRIDE), I = new Uint32Array(ni), by = {}; nv = ni = 0
    for (const m of models) { V.set(m.verts, nv * STRIDE); I.set(m.index, ni); by[m.name] = { base: nv, first: ni, n: m.index.length }; nv += m.count; ni += m.index.length }
    this.vb = d.createBuffer({ size: V.length, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST }); d.queue.writeBuffer(this.vb, 0, V)
    this.ib = d.createBuffer({ size: I.byteLength, usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST }); d.queue.writeBuffer(this.ib, 0, I)
    this.missing = []
    this.mesh = names.map(n => n[0] === '#' ? { special: n } : by[n] ? { hi: by[n], mid: by[n + '_mid'] || by[n], lo: by[n + '_lod'] || by[n + '_mid'] || by[n] } : (this.missing.push(n), { special: '?' }))
  }
  buffers() {
    const S = GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST, U = GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST, mk = (size, usage) => this.dev.createBuffer({ size, usage })
    this.b = { frame: mk(1024, U), pass: mk(256 * 8, U), inst: mk(2600 * 96, S), bones: mk(CAST_CAP * 20 * 48, S), lights: mk(128 * 64, S), grid: mk(28 * 20 * GRID_CAP * 4, S), sprites: mk(6000 * 48, S), decals: mk(420 * 48, S) }
    this.frame = new Float32Array(256); this.k = []
  }
  // Grow the noise volumes on the GPU: about 60 ms once, instead of megabytes of textures to download.
  noise() {
    const d = this.dev, n = this.q.noise; if (this.noiseN === n) return; this.noiseN = n; const U = GPUTextureUsage, levels = Math.log2(n) - 1, m = d.createShaderModule({ code: this.sh.noise, label: 'noise' })
    const vol = () => d.createTexture({ dimension: '3d', size: [n, n, n], format: 'rgba8unorm', mipLevelCount: levels, usage: U.TEXTURE_BINDING | U.STORAGE_BINDING }), view = (t, i) => t.createView({ baseMipLevel: i, mipLevelCount: 1 }), pipe = entryPoint => d.createComputePipeline({ layout: 'auto', compute: { module: m, entryPoint } })
    this.nA?.destroy(); this.nB?.destroy(); this.nA = vol(); this.nB = vol(); const e = d.createCommandEncoder(), p = e.beginComputePass(), make = pipe('make'), shrink = pipe('shrink'), run = (pl, a, b, k) => { p.setPipeline(pl); p.setBindGroup(0, d.createBindGroup({ layout: pl.getBindGroupLayout(0), entries: [{ binding: 0, resource: a }, { binding: 1, resource: b }] })); p.dispatchWorkgroups(k, k, k) }
    run(make, view(this.nA, 0), view(this.nB, 0), n / 4); for (let i = 1; i < levels; i++) for (const t of [this.nA, this.nB]) run(shrink, view(t, i - 1), view(t, i), Math.max(1, (n >> i) / 4)); p.end(); d.queue.submit([e.finish()])
  }
  layouts() {
    this.noise()
    const d = this.dev, V = GPUShaderStage.VERTEX, P = GPUShaderStage.FRAGMENT, VF = V | P
    const buf = (binding, type, visibility = VF, dyn) => ({ binding, visibility, buffer: { type, hasDynamicOffset: !!dyn } })
    const tex = (binding, sampleType = 'float', ms = false, viewDimension = '2d') => ({ binding, visibility: P, texture: { sampleType, multisampled: ms, viewDimension } }), smp = binding => ({ binding, visibility: P, sampler: {} })
    const ro = 'read-only-storage', L = e => d.createBindGroupLayout({ entries: e }), ms = this.q.msaa > 1
    this.lin = d.createSampler({ magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear' }); this.rep = d.createSampler({ magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear', addressModeU: 'repeat', addressModeV: 'repeat', addressModeW: 'repeat' }); this.cmpS = d.createSampler({ compare: 'less', magFilter: 'linear', minFilter: 'linear' })
    this.L = {
      cast: L([buf(0, 'uniform'), buf(1, ro), buf(2, ro, V), buf(3, ro), buf(4, ro)]),
      main: L([buf(0, 'uniform'), buf(1, ro), buf(2, ro, V), buf(3, ro), buf(4, ro), tex(5, 'depth'), tex(6, 'depth'), { binding: 7, visibility: P, sampler: { type: 'comparison' } }, smp(8), tex(9, 'float', false, '3d'), tex(10, 'float', false, '3d'), smp(11)]),
      pass: L([buf(0, 'uniform', VF, true)]), floor: L([tex(0), buf(1, ro)]), sprite: L([buf(0, ro, V)]), depth: L([tex(0, 'depth', ms)]),
      post: L([tex(0), { binding: 1, visibility: P, sampler: {} }, buf(2, 'uniform', P)]), final: L([tex(0), tex(1), tex(2), tex(3), smp(4), tex(5)]), pair: L([tex(0), tex(1), smp(2)]), one: L([tex(0)]), none: L([]),
    }
    const T = this.L, PL = g => d.createPipelineLayout({ bindGroupLayouts: g }), sh = this.sh, D = ms ? 'texture_depth_multisampled_2d' : 'texture_depth_2d'
    const mod = (code, label) => d.createShaderModule({ code: code.replaceAll('DEPTH_T', D).replaceAll('DEPTH_N', ms ? this.q.msaa : 1), label })
    const lit = sh.common + sh.light, bare = sh.common.replace(/@group\(1\) @binding\(0\) var<uniform> P: Pass;/, ''), M = { scene: mod(lit + sh.material + sh.scene, 'scene'), floor: mod(lit + sh.material + sh.floor, 'floor'), glass: mod(lit + sh.glass, 'glass'), sprite: mod(lit + sh.sprite, 'sprite'), fog: mod(lit + sh.fog, 'fog'), post: mod(sh.post, 'post'), gi: mod(bare + sh.gi, 'gi'), final: mod(bare + sh.final, 'final') }
    this.modules = M
    const vb = [{ arrayStride: STRIDE, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }, { shaderLocation: 1, offset: 12, format: 'snorm8x4' }, { shaderLocation: 2, offset: 16, format: 'unorm8x4' }, { shaderLocation: 3, offset: 20, format: 'unorm8x4' }, { shaderLocation: 4, offset: 24, format: 'uint8x4' }, { shaderLocation: 5, offset: 28, format: 'unorm8x4' }] }]
    const ds = (write = true, extra = {}) => ({ format: DEPTH, depthWriteEnabled: write, depthCompare: 'less', ...extra }), mult = { count: this.q.msaa }
    const over = { color: { srcFactor: 'src-alpha', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'zero', dstFactor: 'one-minus-src-alpha' } }, pre = { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'zero', dstFactor: 'one-minus-src-alpha' } }
    const make = o => d.createRenderPipelineAsync(o), full = (m, entry, format, layout) => make({ layout: PL(layout), vertex: { module: m }, fragment: { module: m, entryPoint: entry, targets: [{ format }] }, label: entry })
    const main = [T.main, T.pass]
    this.ready = Promise.all(Object.entries({
      shadow: make({ label: 'shadow', layout: PL([T.cast, T.pass]), vertex: { module: M.scene, entryPoint: 'vs_shadow', buffers: vb }, primitive: { cullMode: 'none' }, depthStencil: ds(true, { depthBias: 2, depthBiasSlopeScale: 2.2 }) }),
      scene: make({ label: 'scene', layout: PL(main), vertex: { module: M.scene, entryPoint: 'vs', buffers: vb }, fragment: { module: M.scene, entryPoint: 'fs', targets: [{ format: HDR }] }, primitive: { cullMode: 'back' }, depthStencil: ds(), multisample: mult }),
      mirror: make({ label: 'mirror', layout: PL(main), vertex: { module: M.scene, entryPoint: 'vs', buffers: vb }, fragment: { module: M.scene, entryPoint: 'fs_mirror', targets: [{ format: HDR }] }, primitive: { cullMode: 'front' }, depthStencil: ds() }),
      floor: make({ label: 'floor', layout: PL([...main, T.floor]), vertex: { module: M.floor, entryPoint: 'vs' }, fragment: { module: M.floor, entryPoint: 'fs', targets: [{ format: HDR }] }, depthStencil: ds(), multisample: mult }),
      decal: make({ label: 'decal', layout: PL([...main, T.floor]), vertex: { module: M.floor, entryPoint: 'vs_decal' }, fragment: { module: M.floor, entryPoint: 'fs_decal', targets: [{ format: HDR, blend: over }] }, depthStencil: ds(false), multisample: mult }),
      glass: make({ label: 'glass', layout: PL(main), vertex: { module: M.glass, entryPoint: 'vs' }, fragment: { module: M.glass, entryPoint: 'fs', targets: [{ format: HDR, blend: pre }] }, depthStencil: ds(false), multisample: mult }),
      sprite: make({ label: 'sprite', layout: PL([...main, T.sprite]), vertex: { module: M.sprite, entryPoint: 'vs' }, fragment: { module: M.sprite, entryPoint: 'fs', targets: [{ format: HDR, blend: pre }] }, depthStencil: ds(false), multisample: mult }),
      spriteM: make({ label: 'spriteM', layout: PL([...main, T.sprite]), vertex: { module: M.sprite, entryPoint: 'vs' }, fragment: { module: M.sprite, entryPoint: 'fs', targets: [{ format: HDR, blend: pre, writeMask: 7 }] }, depthStencil: ds(false) }),
      fog: full(M.fog, 'fs', HDR, [...main, T.depth]), down: full(M.post, 'down', HDR, [T.post]), soft: full(M.post, 'soft', HDR, [T.post]), keep: full(M.post, 'keep', HDR, [T.post]), blur: full(M.gi, 'blur', HDR, [T.cast, T.none, T.pair]),
      gi: make({ label: 'gi', layout: PL([T.cast, T.depth, T.pair]), vertex: { module: M.gi }, fragment: { module: M.gi, entryPoint: 'fs', targets: [{ format: HDR }, { format: 'r16float' }] } }),
      up: make({ label: 'up', layout: PL([T.post]), vertex: { module: M.post }, fragment: { module: M.post, entryPoint: 'up', targets: [{ format: HDR, blend: { color: { srcFactor: 'one', dstFactor: 'one' }, alpha: { srcFactor: 'one', dstFactor: 'one' } } }] } }),
      final: full(M.final, 'fs', this.format, [T.cast, T.final, T.depth]), fxaa: full(M.final, 'fs_fxaa', this.format, [T.none, T.final, T.none, T.one]),
    }).map(async ([k, p]) => [k, await p])).then(l => { this.p = Object.fromEntries(l); this.fixed() })
  }
  // Size-independent targets.
  fixed() {
    const d = this.dev, A = GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING
    this.spotT?.destroy(); this.sunT?.destroy()
    this.spotT = d.createTexture({ size: [this.q.spot, this.q.spot], format: DEPTH, usage: A }); this.sunT = d.createTexture({ size: [this.q.sun, this.q.sun], format: DEPTH, usage: A })
    const b = this.b, five = [b.frame, b.inst, b.bones, b.lights, b.grid].map((buffer, binding) => ({ binding, resource: { buffer } }))
    this.g = { cast: d.createBindGroup({ layout: this.L.cast, entries: five }), main: d.createBindGroup({ layout: this.L.main, entries: [...five, { binding: 5, resource: this.spotT.createView() }, { binding: 6, resource: this.sunT.createView() }, { binding: 7, resource: this.cmpS }, { binding: 8, resource: this.lin }, { binding: 9, resource: this.nA.createView() }, { binding: 10, resource: this.nB.createView() }, { binding: 11, resource: this.rep }] }),
      pass: d.createBindGroup({ layout: this.L.pass, entries: [{ binding: 0, resource: { buffer: b.pass, size: 80 } }] }), sprite: d.createBindGroup({ layout: this.L.sprite, entries: [{ binding: 0, resource: { buffer: b.sprites } }] }), none: d.createBindGroup({ layout: this.L.none, entries: [] }) }
    this.w = 0
  }
  resize() {
    const c = this.canvas, dpr = Math.min(devicePixelRatio || 1, 2, this.dev.limits.maxTextureDimension2D / Math.max(1, c.clientWidth, c.clientHeight)), W = Math.max(2, Math.floor(c.clientWidth * dpr)), H = Math.max(2, Math.floor(c.clientHeight * dpr))
    if (c.width !== W || c.height !== H) { c.width = W; c.height = H }
    const cap = Math.min(1, Math.sqrt(3.7e6 / (W * H))), w = Math.max(2, Math.round(W * this.q.scale * this.dyn * cap)), h = Math.max(2, Math.round(H * this.q.scale * this.dyn * cap))
    if (w === this.w && h === this.h) return
    this.w = w; this.h = h; const d = this.dev, A = GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING, ms = this.q.msaa
    for (const t of this.targets || []) t.destroy(); this.targets = []
    const T = (tw, th, format, o = {}) => { const t = d.createTexture({ size: [Math.max(1, tw | 0), Math.max(1, th | 0)], format, usage: A, ...o }); this.targets.push(t); return t }
    this.color = T(w, h, HDR); this.msc = ms > 1 ? T(w, h, HDR, { sampleCount: ms, usage: GPUTextureUsage.RENDER_ATTACHMENT }) : null; this.depth = T(w, h, DEPTH, { sampleCount: ms })
    const mw = w * this.q.mirror, mh = h * this.q.mirror; this.mir = T(mw, mh, HDR, { mipLevelCount: MIRROR_MIPS }); this.mirD = T(mw, mh, DEPTH); const hw = w * this.q.half, hh = h * this.q.half; this.fogT = T(hw, hh, HDR); this.fogB = T(hw, hh, HDR); this.giT = T(hw, hh, HDR); this.giB = T(hw, hh, HDR); this.giz = T(hw, hh, 'r16float')
    this.bl = []; for (let i = 0; i < BLOOM; i++) this.bl.push(T(w >> (i + 1), h >> (i + 1), HDR)); this.near = T(w >> 2, h >> 2, HDR); this.hot = T(w >> 1, h >> 1, HDR); this.ldr = ms > 1 ? null : T(c.width, c.height, this.format)
    const mv = i => this.mir.createView({ baseMipLevel: i, mipLevelCount: 1 }), lin = this.lin; this.k.forEach(b => b.destroy()); this.k = []
    const post = (view, tw, th, first, str) => { const b = d.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }); this.k.push(b); d.queue.writeBuffer(b, 0, new Float32Array([1 / tw, 1 / th, first, str])); return d.createBindGroup({ layout: this.L.post, entries: [{ binding: 0, resource: view }, { binding: 1, resource: lin }, { binding: 2, resource: { buffer: b } }] }) }
    this.v = { color: this.color.createView(), msc: this.msc?.createView(), depth: this.depth.createView(), mir0: mv(0), mirD: this.mirD.createView(), fog: this.fogT.createView(), fogB: this.fogB.createView(), gi: this.giT.createView(), giB: this.giB.createView(), giz: this.giz.createView(), near: this.near.createView(), hot: this.hot.createView(), bl: this.bl.map(t => t.createView()), mirs: Array.from({ length: MIRROR_MIPS }, (_, i) => mv(i)), ldr: this.ldr?.createView() }
    this.mg = Array.from({ length: MIRROR_MIPS - 1 }, (_, i) => post(this.v.mirs[i], this.mir.width >> i || 1, this.mir.height >> i || 1, 0, 1))
    this.hotG = post(this.v.color, w, h, 1, 1); this.nearG = post(this.v.hot, this.hot.width, this.hot.height, 0, 1); this.dg = this.bl.map((t, i) => i ? post(this.v.bl[i - 1], this.bl[i - 1].width, this.bl[i - 1].height, 0, 1) : this.nearG)
    const pair = (a, b) => d.createBindGroup({ layout: this.L.pair, entries: [{ binding: 0, resource: a }, { binding: 1, resource: b }, { binding: 2, resource: lin }] }); this.giG = pair(this.v.near, this.v.near); this.giBG = pair(this.v.gi, this.v.giz); this.fogBG = pair(this.v.fog, this.v.giz); this.ug = this.bl.map((t, i) => post(this.v.bl[i], t.width, t.height, 0, [1, 0.9, 0.85, 0.85, 0.8, 0.75, 0.7][i]))
    this.floorG = d.createBindGroup({ layout: this.L.floor, entries: [{ binding: 0, resource: this.mir.createView() }, { binding: 1, resource: { buffer: this.b.decals } }] }); this.depthG = d.createBindGroup({ layout: this.L.depth, entries: [{ binding: 0, resource: this.v.depth }] })
    this.finalG = d.createBindGroup({ layout: this.L.final, entries: [this.v.color, this.v.bl[0], this.v.fogB, this.v.giB].map((resource, binding) => ({ binding, resource })).concat({ binding: 4, resource: lin }, { binding: 5, resource: this.v.giz }) }); if (this.ldr) this.ldrG = d.createBindGroup({ layout: this.L.one, entries: [{ binding: 0, resource: this.v.ldr }] })
  }
  meshes(p, draws, lod, skip) {
    p.setVertexBuffer(0, this.vb); p.setIndexBuffer(this.ib, 'uint32')
    for (let i = 0; i < draws.length; i += 3) { const m = this.mesh[draws[i]]; if (!m || m.special) continue; if (skip && skip.has(draws[i])) continue; const g = lod ? m.lo : m[this.near_]; p.drawIndexed(g.n, draws[i + 2], g.first, g.base, draws[i + 1]); this.stats.draws++; this.stats.tris += g.n / 3 * draws[i + 2] }
  }
  special(draws, name) { for (let i = 0; i < draws.length; i += 3) if (this.mesh[draws[i]]?.special === name) return [draws[i + 2], draws[i + 1]]; return null }
  render(s, opts) {
    if (this.busy) return // the canvas keeps its last picture while pipelines are being swapped
    this.resize(); const d = this.dev, q = d.queue, b = this.b, F = this.frame; this.stats.draws = this.stats.tris = 0
    F.set(s.cam.subarray(0, 128)); F.set(s.cam.subarray(128, 200), 152); F.set([this.w, this.h, 1 / this.w, 1 / this.h, opts.reflections ? 1 : 0, opts.shadows ? 1 : 0, opts.grain, this.q.detail, opts.brightness, opts.saturation, opts.gore, opts.aberration], 128)
    // Haze is lit by the strongest dozen lights with fog weight, shadowed ones first.
    const c = s.cam, w = Math.max(0.1, c[3] * c[32] + c[7] * c[33] + c[11] * c[34] + c[15]), ppm = this.h * 0.5 * Math.hypot(c[1], c[5], c[9]) / w; this.near_ = ppm > (this.q.detail > 1 ? 230 : 420) ? 'hi' : 'mid'
    const L = s.lights, ids = []; for (let i = 0; i < L.length / 16; i++) if (L[i * 16 + 14] > 0.4) ids.push([i, (L[i * 16 + 13] >= 0 ? -1e6 : 0) - L[i * 16 + 14] * (L[i * 16 + 4] + L[i * 16 + 5] + L[i * 16 + 6])]); ids.sort((x, y) => x[1] - y[1]); for (let i = 0; i < 12; i++) F[140 + i] = i < ids.length ? ids[i][0] : -1
    q.writeBuffer(b.frame, 0, F); const W = (buf, a, n = a.length) => n && q.writeBuffer(buf, 0, a.buffer, a.byteOffset, n * 4)
    W(b.inst, s.inst, Math.min(s.inst.length, 2600 * 24)); W(b.bones, s.bones, Math.min(s.bones.length, CAST_CAP * 240)); W(b.lights, s.lights); W(b.grid, s.grid); W(b.sprites, s.sprites); W(b.decals, s.decals)
    const pass = this.passData ||= new Float32Array(64 * 8), vps = [F.subarray(0, 16), F.subarray(0, 16), F.subarray(44, 60), F.subarray(60, 76), F.subarray(76, 92), F.subarray(92, 108), F.subarray(108, 124)]
    vps.forEach((m, i) => { pass.set(m, i * 64); pass[i * 64 + 16] = i === 0 ? 0 : i === 1 ? 1 : 2 }); q.writeBuffer(b.pass, 0, pass)
    const e = d.createCommandEncoder(), nSp = s.sprites.length / 12, nD = s.decals.length / 12, G = this.g, V = this.v, draws = this.last = s.draws, floors = this.special(draws, '#floor'), panes = this.special(draws, '#pane')
    const bind = (p, group, i) => { p.setBindGroup(0, group); p.setBindGroup(1, G.pass, [i * 256]) }
    if (opts.shadows) {
      let p = e.beginRenderPass({ colorAttachments: [], depthStencilAttachment: { view: this.sunT.createView(), depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'store' } }); p.setPipeline(this.p.shadow); bind(p, G.cast, 2); this.meshes(p, draws, true); p.end()
      p = e.beginRenderPass({ colorAttachments: [], depthStencilAttachment: { view: this.spotT.createView(), depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'store' } }); p.setPipeline(this.p.shadow); const h = this.q.spot / 2
      for (let i = 0; i < 4; i++) { p.setViewport((i & 1) * h, (i >> 1) * h, h, h, 0, 1); bind(p, G.cast, 3 + i); this.meshes(p, draws, true, this.noSpot) } p.end()
    }
    if (opts.reflections) {
      let p = e.beginRenderPass({ colorAttachments: [{ view: V.mir0, loadOp: 'clear', storeOp: 'store', clearValue: [0.004, 0.005, 0.009, 1] }], depthStencilAttachment: { view: V.mirD, depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'discard' } })
      p.setPipeline(this.p.mirror); bind(p, G.main, 1); this.meshes(p, draws, true); if (nSp) { p.setPipeline(this.p.spriteM); p.setBindGroup(2, G.sprite); p.draw(6, nSp) } p.end()
      for (let i = 0; i < MIRROR_MIPS - 1; i++) this.quad(e, V.mirs[i + 1], this.p.soft, this.mg[i])
    }
    { const att = this.msc ? { view: V.msc, resolveTarget: V.color, storeOp: 'discard' } : { view: V.color, storeOp: 'store' }
      const p = e.beginRenderPass({ colorAttachments: [{ ...att, loadOp: 'clear', clearValue: [0.002, 0.0025, 0.005, 1] }], depthStencilAttachment: { view: V.depth, depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'store' } })
      p.setPipeline(this.p.scene); bind(p, G.main, 0); this.meshes(p, draws, false); p.setBindGroup(2, this.floorG); if (floors) { p.setPipeline(this.p.floor); p.draw(6, floors[0], 0, floors[1]) } if (nD) { p.setPipeline(this.p.decal); p.draw(6, nD) }
      if (panes) { p.setPipeline(this.p.glass); p.draw(6, panes[0], 0, panes[1]) } if (nSp) { p.setPipeline(this.p.sprite); p.setBindGroup(2, G.sprite); p.draw(6, nSp) } p.end() }
    { const p = e.beginRenderPass({ colorAttachments: [{ view: V.fog, loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 1] }] }); if (opts.fog) { p.setPipeline(this.p.fog); bind(p, G.main, 0); p.setBindGroup(2, this.depthG); p.draw(3) } p.end() }
    // A small, clean copy of the picture feeds both the bounce light and the bloom.
    this.quad(e, V.hot, this.p.down, this.hotG); this.quad(e, V.near, this.p.down, this.nearG)
    { const p = e.beginRenderPass({ colorAttachments: [V.gi, V.giz].map(view => ({ view, loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 1] })) }); p.setPipeline(this.p.gi); p.setBindGroup(0, G.cast); p.setBindGroup(1, this.depthG); p.setBindGroup(2, this.giG); p.draw(3); p.end() }
    for (const [view, group] of [[V.giB, this.giBG], [V.fogB, this.fogBG]]) { const p = e.beginRenderPass({ colorAttachments: [{ view, loadOp: 'clear', storeOp: 'store' }] }); p.setPipeline(this.p.blur); p.setBindGroup(0, G.cast); p.setBindGroup(1, G.none); p.setBindGroup(2, group); p.draw(3); p.end() }
    this.quad(e, V.bl[0], this.p.keep, this.nearG)
    for (let i = 1; i < BLOOM; i++) this.quad(e, V.bl[i], this.p.down, this.dg[i]); for (let i = BLOOM - 1; i > 0; i--) this.quad(e, V.bl[i - 1], this.p.up, this.ug[i], 'load')
    const out = this.ctx.getCurrentTexture().createView(); { const p = e.beginRenderPass({ colorAttachments: [{ view: this.ldr ? V.ldr : out, loadOp: 'clear', storeOp: 'store' }] }); p.setPipeline(this.p.final); p.setBindGroup(0, G.cast); p.setBindGroup(1, this.finalG); p.setBindGroup(2, this.depthG); p.draw(3); p.end() }
    if (this.ldr) { const p = e.beginRenderPass({ colorAttachments: [{ view: out, loadOp: 'clear', storeOp: 'store' }] }); p.setPipeline(this.p.fxaa); p.setBindGroup(0, G.none); p.setBindGroup(1, this.finalG); p.setBindGroup(2, G.none); p.setBindGroup(3, this.ldrG); p.draw(3); p.end() }
    q.submit([e.finish()])
  }
  quad(e, view, pipe, group, load = 'clear') { const p = e.beginRenderPass({ colorAttachments: [{ view, loadOp: load, storeOp: 'store', clearValue: [0, 0, 0, 1] }] }); p.setPipeline(pipe); p.setBindGroup(0, group); p.draw(3); p.end() }
  /// One switch at a time; asking again while one is under way only changes where it ends up.
  setQuality(q) {
    this.want = q
    return this.busy ||= (async () => { while (this.want) { const n = this.want; this.want = null; await this.dev.queue.onSubmittedWorkDone(); this.q = { ...n }; this.w = 0; this.layouts(); await this.ready } })().finally(() => { this.busy = null })
  }
}
