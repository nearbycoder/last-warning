// Thin wrapper over the Blood game module. Owns no game logic: ticks in, buffers out.
const CAP = 1 << 18
const WHAT = { cam: 0, inst: 1, draws: 2, bones: 3, lights: 4, grid: 5, sprites: 6, decals: 7, hud: 8, sounds: 9, events: 10 }
export async function loadSim(url) {
  const r = await fetch(url); if (!r.ok) throw new Error('missing ' + url)
  const { instance } = await WebAssembly.instantiateStreaming(r, {}).catch(async () => WebAssembly.instantiate(await (await fetch(url)).arrayBuffer(), {}))
  const e = instance.exports; e.__wasm_call_ctors?.(); return new Sim(e)
}
export class Sim {
  constructor(e) { this.e = e; this.at = e.blood_alloc(CAP * 4, 16) >>> 0; this.h = 0n; this.out = {}; for (const k in WHAT) this.out[k] = new Float32Array(CAP) }
  names() { const l = []; for (let i = 0; i < 92; i++) { const n = this.e.lw_mesh(i, this.at, 64); l.push(new TextDecoder().decode(new Uint8Array(this.e.memory.buffer, this.at, n))) } return l }
  open(o) { this.close(); this.opt = o; this.h = this.e.lw_open(o.seed >>> 0, o.mode, o.level, o.cinema ? 1 : 0, o.hz, o.stage, o.bot ? 1 : 0) }
  close() { if (this.h) this.e.lw_close(this.h); this.h = 0n }
  tick(i, beat, loud) { this.e.lw_tick(this.h, i.mx, i.my, i.ax, i.ay, i.b, beat, loud) }
  play(a, b, beat, loud) { this.e.lw_play(this.h, a, b, beat, loud) }
  view(v) { this.e.lw_view(this.h, v.aspect, v.shake, v.mode, v.x, v.y, v.z, v.yaw, v.pitch, v.fov) }
  read(k) { const n = this.e.lw_read(this.h, WHAT[k], this.at, CAP); const o = this.out[k]; o.set(new Float32Array(this.e.memory.buffer, this.at, n)); return o.subarray(0, n) }
  frame() { this.e.lw_present(this.h); const r = {}; for (const k of ['cam', 'inst', 'draws', 'bones', 'lights', 'grid', 'sprites', 'decals', 'hud']) r[k] = this.read(k); return r }
  tape() { const l = []; let from = 0; for (;;) { const n = this.e.lw_tape(this.h, from, this.at, CAP); if (!n) break; l.push(new Uint32Array(this.e.memory.buffer, this.at, n).slice()); from += n } const o = new Uint32Array(from); let k = 0; for (const a of l) { o.set(a, k); k += a.length } return o }
  // Read-only dumps of the room and everyone in it, for the HUD and the F3 overlay.
  probe(fn, ...a) { const n = this.e[fn](this.h, ...a, this.at, CAP); return new Float32Array(this.e.memory.buffer, this.at, n).slice() }
  digest() { return this.e.lw_digest(this.h) }
}
