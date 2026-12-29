// Bare renderer harness used by tools/shot.mjs: seeks the bot to a moment and draws it.
import { loadSim } from './sim.js'
import { getGLB, MODELS } from './glb.js'
import { openGPU, Renderer, QUALITY } from './gpu.js'
const q = new URLSearchParams(location.search), num = (k, d) => +(q.get(k) ?? d)
export const shaders = async base => Object.fromEntries(await Promise.all(['noise', 'common', 'light', 'material', 'gi', 'scene', 'floor', 'glass', 'sprite', 'fog', 'post', 'final'].map(async n => [n, await (await fetch(`${base}shaders/${n}.wgsl`)).text()])))
const log = m => { (window.LOG ||= []).push(String(m)) }
try {
  const gpu = await openGPU(); gpu.device.addEventListener('uncapturederror', e => log('GPU ' + e.error.message))
  const sim = await loadSim('../game.wasm'), files = MODELS
  const models = (await Promise.all(files.map(f => getGLB(`../assets/${f}.glb`)))).flat()
  const r = new Renderer(document.querySelector('canvas'), gpu, await shaders('../'), sim.names(), models, QUALITY[q.get('q') || 'high'])
  window.R = r; await r.ready; if (r.missing.length) log('missing ' + r.missing)
  const opts = { reflections: num('refl', 1), shadows: num('shadow', 1), fog: num('fog', 1), grain: num('grain', 1), brightness: 1, saturation: 1, gore: 1, aberration: 1 }
  const hz = 120
  window.seek = async (o, t) => {
    sim.open({ seed: 1, mode: 0, level: 1, cinema: true, hz, stage: 0, bot: true, ...o }); const c = r.canvas
    window.pose = (n = 0, view = {}) => { for (let i = 0; i < n; i++) sim.tick({ mx: 0, my: 0, ax: 0, ay: 0, b: 0 }, Math.max(0, 1 - (i % 57) / 30), 0.5); sim.view({ aspect: c.clientWidth / c.clientHeight, shake: 1, mode: 0, x: 0, y: 0, z: 0, yaw: 0, pitch: 0, fov: 0.7, ...view }); const s = sim.frame(); if (window.STUDIO) { const L = s.lights; for (let i = 0; i < L.length; i += 16) { const m = (L[i + 4] + L[i + 5] + L[i + 6]) / 3; L[i + 4] = m * 1.06; L[i + 5] = m; L[i + 6] = m * 0.95 } } r.render(s, opts); return Array.from(s.hud) }
    window.pose(Math.round(t * hz)); await gpu.device.queue.onSubmittedWorkDone(); return Array.from(sim.read('hud'))
  }
  // Close-up of one actor: which, metres away, angle round them, height, aim height.
  window.close = (k = 0, d = 2, a = 0.5, h = 1.5, at = 1.1, fov = 0.6) => { const c = sim.probe('lw_cast').subarray(k * 12, k * 12 + 12), yaw = c[8] + a, x = c[2] + Math.sin(yaw) * d, z = c[3] + Math.cos(yaw) * d; const s = window.pose(0, { mode: 3, x, y: h, z, yaw: yaw + Math.PI, pitch: Math.atan2(h - at, d), fov }); return [c[0], c[2], c[3], s.length] }
  window.who = kind => { const c = sim.probe('lw_cast'); for (let k = 0; k * 12 < c.length; k++) if (c[k * 12] === kind && c[k * 12 + 1] !== 11 && c[k * 12 + 4] > 0) return k; return -1 }
  window.light = x => { opts.brightness = x }
  window.bench = async n => { const t = performance.now(); for (let i = 0; i < n; i++) { window.pose(1); if (i % 3 === 2) await gpu.device.queue.onSubmittedWorkDone() } await gpu.device.queue.onSubmittedWorkDone(); return { ms: (performance.now() - t) / n, ...r.stats, w: r.w, h: r.h } }
  // One film frame: advance, draw, and hand back the picture with everything the mixer needs.
  const film = document.createElement('canvas'), ctx = film.getContext('2d'); await new FontFace('Bodoni', 'url(../fonts/bodoni-moda-italic.woff2)', { style: 'italic', weight: '400 900' }).load().then(f => document.fonts.add(f))
  window.frame = (ticks, view, title = 0) => {
    const hud = window.pose(ticks, view), w = film.width = r.canvas.width, h = film.height = r.canvas.height; ctx.drawImage(r.canvas, 0, 0)
    if (title) { ctx.fillStyle = `rgba(5,5,7,${Math.min(0.72, title * 1.2)})`; ctx.fillRect(0, 0, w, h); ctx.globalAlpha = Math.min(1, title * 2.2); ctx.fillStyle = '#f3e9dd'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = `italic 500 ${h * 0.21}px Bodoni`; ctx.letterSpacing = `${-h * 0.007}px`; ctx.fillText('Last Warning', w / 2, h * 0.5); ctx.globalAlpha = 1 }
    const out = { jpg: film.toDataURL('image/jpeg', 0.93), snd: Array.from(sim.read('sounds')), hud }; sim.read('events'); return out
  }
  window.READY = true
} catch (e) { log(e.stack || e); window.READY = true }
