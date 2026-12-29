// The game's own renderer with a switch on each of its techniques. The homepage runs it live; tools/media.mjs
// uses it for the pictures. Nothing here is a second renderer: the shaders are the game's, and each switch is a
// wrapper put round one function in them, so a change inside that function needs no change here.
import { loadSim } from './sim.js'
import { getGLB, MODELS } from './glb.js'
import { openGPU, Renderer, QUALITY } from './gpu.js'
export const SHADERS = ['noise', 'common', 'light', 'material', 'gi', 'scene', 'floor', 'glass', 'sprite', 'fog', 'post', 'final']
/// Bit numbers, in the order the page lists them.
export const NOISE = 0, BUMP = 1, GLOSS = 2, BOUNCE = 3, SHADOW = 4, SKIN = 5, MIRROR = 6, CAUSTIC = 7, RIM = 8, HAZE = 9, BLOOM = 10, ACES = 11, ALL = 4095
/// The first `n` techniques.
export const upto = n => (1 << n) - 1
const on = b => `on(${b}u)`
// file, function, what to do in place of (or around) the original, which keeps its name plus `_real`.
const WRAPS = [
  ['light', 'nzA', `if (!${on(NOISE)}) { return vec4f(0.0, 0.0, 0.0, 0.5); } return nzA_real(p, s);`],
  ['light', 'nzB', `if (!${on(NOISE)}) { return vec4f(0.5, 0.5, 0.0, 0.5); } return nzB_real(p, s);`],
  ['light', 'caustic', `if (!${on(CAUSTIC)}) { return vec3f(0.35); } return caustic_real(p, t);`],
  ['light', 'shade', `var s = s0; if (!${on(SKIN)}) { s.sub = vec3f(0); s.thin = 0.0; } if (!${on(RIM)}) { s.rim = 0.0; s.fuzz = vec3f(0); } return shade_real(s, full);`],
  ['material', 'bend', `if (!${on(BUMP)}) { return n; } return bend_real(n, slope);`],
  ['material', 'feel', `let r = (*s).rough; let g = feel_real(s, kind, lp, nl, wall); if (!${on(GLOSS)}) { (*s).rough = r; } return g;`],
  ['floor', 'tilt', `if (!${on(BUMP)}) { return vec3f(0.0, 1.0, 0.0); } return tilt_real(g);`],
  ['floor', 'floor_mat', `var m = floor_mat_real(p, k); if (!${on(GLOSS)}) { m.rough = select(0.14, 0.9, k > 1.5 && k < 2.5); } return m;`],
  ['final', 'enlarge', `var h = enlarge_real(uv); if (!${on(BOUNCE)}) { h.gi = vec4f(0.0, 0.0, 0.0, 1.0); } return h;`],
  ['final', 'aces', `if (!${on(ACES)}) { return saturate(x); } return aces_real(x);`],
]
/// Returns the shaders with switches in them. `lost` names any seam that is no longer there.
export function patch(sh) {
  const o = { ...sh }, lost = []
  for (const [f, name, body] of WRAPS) {
    const m = o[f].match(new RegExp(`fn ${name}\\(([^)]*(?:<[^>]*>[^)]*)*)\\)\\s*->\\s*[\\w<>]+\\s*\\{`)); if (!m) { lost.push(`${f}: ${name}`); continue }
    o[f] = o[f].replace(m[0], m[0].replace(`fn ${name}(`, `fn ${name}_real(`)) + `\n${m[0]} ${body} }\n`
  }
  const swap = (f, re, to) => { if (!re.test(o[f])) lost.push(`${f}: ${re.source}`); o[f] = o[f].replace(re, to) }
  // Saturation is always 1 in the game, so its slot carries the switches.
  swap('final', /F\.opts2\.y/g, '1.0'); swap('final', /textureSampleLevel\(bloom,\s*smp,\s*([^,]+),\s*0\.0\)/g, 'bloom_at($1)')
  o.common += `\nfn on(b: u32) -> bool { return (u32(F.opts2.y + 0.5) & (1u << b)) != 0u; }\n`
  o.final += `\nfn bloom_at(uv: vec2f) -> vec4f { if (!${on(BLOOM)}) { return vec4f(0); } return textureSampleLevel(bloom, smp, uv, 0.0); }\n`
  return { shaders: o, lost }
}
export class Darkroom {
  static async open(canvas, base, quality = 'high') {
    const d = new Darkroom(), text = async n => [n, await (await fetch(`${base}shaders/${n}.wgsl`)).text()]
    d.gpu = await openGPU(); d.errors = []; d.gpu.device.addEventListener('uncapturederror', e => d.errors.push(e.error.message))
    const [sim, sh, ...glb] = await Promise.all([loadSim(base + 'game.wasm'), Promise.all(SHADERS.map(text)).then(Object.fromEntries), ...MODELS.map(f => getGLB(`${base}assets/${f}.glb`))])
    const { shaders, lost } = patch(sh); if (lost.length) throw new Error('no seam for ' + lost.join(', '))
    d.sim = sim; d.names = sim.names(); d.models = glb.flat(); d.canvas = canvas; d.r = new Renderer(canvas, d.gpu, shaders, d.names, d.models, QUALITY[quality]); await d.r.ready; return d
  }
  /// Plays the bot to second `t` of a run, in slices so the page stays awake.
  async seek({ seed = 1, mode = 0, stage = 0, level = 1, t = 0 }) {
    const hz = 120; this.sim.open({ seed, mode, level, cinema: true, hz, stage, bot: true })
    for (let i = 0, n = Math.round(t * hz); i < n; i++) { this.tick(i); if (i % 600 === 599) await new Promise(q => setTimeout(q)) }
  }
  tick(i) { this.sim.tick({ mx: 0, my: 0, ax: 0, ay: 0, b: 0 }, Math.max(0, 1 - (i % 57) / 30), 0.5) }
  look(view) { const c = this.canvas; this.sim.view({ aspect: c.clientWidth / Math.max(1, c.clientHeight), shake: 0, mode: 0, x: 0, y: 0, z: 0, yaw: 0, pitch: 0, fov: 0.7, ...view }); return this.sim.frame() }
  /// Draws a frame with only the techniques in `mask`. `drift` moves water and smoke on while everyone holds still.
  draw(s, mask = ALL, { drift = 0, brightness = 1, grain = 0.6, aberration = 0.6, bars = false } = {}) {
    const has = b => mask >> b & 1; s.cam[19] += drift; if (!bars) s.cam[36] = 0
    if (!has(RIM)) for (let i = 23; i < s.inst.length; i += 24) s.inst[i] = 0
    this.r.render(s, { reflections: has(MIRROR), shadows: has(SHADOW), fog: has(HAZE), grain, brightness, saturation: mask, gore: 1, aberration })
  }
  close() { this.sim.close(); this.gpu.device.destroy() }
}
