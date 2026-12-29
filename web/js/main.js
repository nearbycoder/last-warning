// Boot, screens and the frame loop. Game rules live in Blood; this file only hosts them.
import { loadSim } from './sim.js'
import { parseGLB, MODELS } from './glb.js'
import { openGPU, Renderer, QUALITY } from './gpu.js'
import { Input } from './input.js'
import { Audio, sceneFor } from './audio.js'
import { Hud } from './hud.js'
import { Menus, day, staged } from './menus.js'
import { Cargo, advice, touchOnly } from './load.js'
import { Desk, Film, Highlights } from './director.js'
import { GRADES, LEVELS, MODES, TAGS, num } from './text.js'
import { settings, progress, save, record, saveReplay, openTape, calm, slot, DEFAULTS } from './store.js'
const $ = id => document.getElementById(id), Q = new URLSearchParams(location.search), BASE = '../', BUILD = 'velvet-3'
const embed = Q.has('attract'); if (embed) document.body.classList.add('embed')
const S = { screen: 'load', trail: [], run: null, over: 0, ease: 1, fps: 60, q: 'high' }, IDLE = { mx: 0, my: 0, ax: 0, ay: 0, b: 0 }
// `sim` is the player's run. `bg` is a second copy that fights by itself behind the menus.
let sim, bg, r, kit, input, audio, hud, menus, desk, film, hz = 120, ticks = 1, raw = 1 / 60, acc = 0, last = 0, slowF = 0, goodF = 0, top = 1
const post = lw => parent !== window && parent.postMessage({ lw }, '*')

// ── getting in ──
const SHADERS = ['noise', 'common', 'light', 'material', 'gi', 'scene', 'floor', 'glass', 'sprite', 'fog', 'post', 'final']
const door = p => document.documentElement.style.setProperty('--p', p.toFixed(4)), mb = n => (n / 1e6).toFixed(1)
async function boot() {
  if (touchOnly() && !embed && !Q.has('pad') && !Q.has('bot')) await byHand()
  if (!navigator.gpu) return closed(...advice()); let gpu; try { gpu = await openGPU() } catch { return closed(...advice()) }
  // Counted together with the audio module, which the browser then has in its cache when the sound starts.
  const cargo = new Cargo(BASE, [['game.wasm', 431e3], ['audio.wasm', 73e3], ...SHADERS.map(n => [`shaders/${n}.wgsl`, 6e3]), ...MODELS.map((n, i) => [`assets/${n}.glb`, i ? i > 1 ? 14e5 : 8e5 : 4e6])], p => { door(p.part * 0.86); document.documentElement.style.setProperty('--b', p.part.toFixed(4)); $('bar').setAttribute('aria-valuenow', Math.round(p.part * 100)); $('loadmsg').textContent = `${mb(p.got)} of ${mb(p.size)} MB` })
  const rate = refresh(); for (;;) try { await cargo.fetch(); break } catch (e) { await missing(e); show('load') }
  $('loadmsg').textContent = 'Warming up the lights'; door(0.9); const url = cargo.url('game.wasm', 'application/wasm'); [sim, bg] = await Promise.all([loadSim(url), loadSim(url)]); URL.revokeObjectURL(url)
  kit = { shaders: Object.fromEntries(SHADERS.map(n => [n, cargo.text(`shaders/${n}.wgsl`)])), models: MODELS.flatMap(n => parseGLB(cargo.bytes(`assets/${n}.glb`).buffer)) }; cargo.drop(); await light(gpu); door(0.97)
  input = new Input($('view')); audio = new Audio(BASE); hud = new Hud(input); film = new Film(); desk = new Desk({ S, sim, hud, input, toast, r: () => r }); await rate; await document.fonts.ready
  menus = new Menus({ S, input, start, watch, changed, size: () => ({ q: S.q, w: r.w || 0, h: r.h || 0, fps: Math.round(S.fps) }) }); wire(); apply(); attract(); door(1)
  if (embed) { show('embed'); addEventListener('message', e => { if (e.source === parent && e.data?.lw === 'pause') S.busy = !!e.data.v }); post('ready') } else if (Q.get('go') && !S.hands) start(MODES.find(m => m.id === Q.get('go')) || MODES[0], +(Q.get('stage') || 0)); else show(S.hands ? 'attract' : 'title')
  document.body.classList.add('open'); setTimeout(() => $('doors').remove(), 1400); if (Q.has('debug')) await debug()
  window.LW = { S, sim, bg, get r() { return r }, input, audio, hud, menus, desk, start, quit, settings, lost }; requestAnimationFrame(t => { last = t; frame(t) })
}
async function light(gpu) {
  S.gpu = gpu; gpu.device.addEventListener('uncapturederror', e => { (window.GPUERR ||= []).push(e.error.message); console.error(e.error.message) }); gpu.device.lost.then(i => { if (i.reason !== 'destroyed') lost() })
  r = new Renderer($('view'), gpu, kit.shaders, sim.names(), kit.models, quality()); await r.ready
}
function quality() { let q = Q.get('q') || settings.quality; if (!QUALITY[q]) { const v = (S.gpu.info.vendor || '').toLowerCase(); q = S.hands ? 'low' : /apple|nvidia|amd/.test(v) ? 'high' : /intel/.test(v) ? 'medium' : 'low' } S.q = q; return { ...QUALITY[q], scale: QUALITY[q].scale * settings.scale } }
// Lock the simulation to a whole number of ticks per display frame.
async function refresh() { const d = []; let p = await new Promise(requestAnimationFrame); for (let i = 0; i < 24; i++) { const t = await new Promise(requestAnimationFrame); d.push(t - p); p = t } d.sort((a, b) => a - b); const f = 1000 / Math.max(d[12], 2), near = [60, 75, 90, 100, 120, 144, 165, 180, 240].reduce((a, b) => Math.abs(b - f) < Math.abs(a - f) ? b : a); ticks = near < 100 ? 2 : 1; hz = Math.min(240, near * ticks); raw = 1 / near }

// ── when it won't start ──
function closed(head, why, steps = [], again, act) {
  $('sorryhead').textContent = head; $('why').textContent = why; $('steps').innerHTML = steps.map(() => '<li></li>').join(''); steps.forEach((t, i) => { $('steps').children[i].textContent = t }); const b = $('retry'); b.hidden = !again; b.textContent = again || ''; b.onclick = act || (() => location.reload()); show('sorry'); post('unsupported')
}
const missing = e => new Promise(ok => closed(navigator.onLine === false ? 'You seem to be offline' : 'Part of the game didn’t arrive', navigator.onLine === false ? 'The game needs a connection the first time. What has already arrived is kept.' : `${e.path ? `One file, ${e.path},` : 'A file'} ${e.status ? `answered with error ${e.status}` : 'stopped partway'}. What has already arrived is kept, so trying again only fetches the rest.`, [], 'Try again', () => { addEventListener('online', ok, { once: true }); ok() }))
// The graphics card can be taken away by a driver update or a long sleep. The run is safe: it lives in memory, so only the renderer is rebuilt.
async function lost() {
  if (S.dark) return; pause(); S.dark = S.busy = true; toast('The graphics card was reset. Bringing the lights back.', 9000)
  try { const gpu = await openGPU(); await light(gpu); S.busy = S.dark = false; toast('The lights are back') } catch { closed('The graphics card stopped answering', 'Something reset it while the game was running: a driver update, or a long sleep. Your settings, scores and replays are safe.', ['Reload the page.', 'If it happens again, lower Quality in Settings.'], 'Reload') }
}
// No keyboard, mouse or pad in sight: say so before downloading anything, and offer the show instead.
function byHand() {
  return new Promise(ok => {
    show('touch'); $('look').hidden = $('nolook').hidden = false; (navigator.gpu ? $('nolook') : $('look')).hidden = true; const go = hands => { removeEventListener('keydown', key); removeEventListener('gamepadconnected', pad); S.hands = hands; show('load'); ok() }, key = () => go(false), pad = () => go(false)
    addEventListener('keydown', key); addEventListener('gamepadconnected', pad); $('look').onclick = () => go(true)
    $('send').onclick = async () => { const url = location.href.split('?')[0]; try { if (navigator.share) await navigator.share({ title: 'Last Warning', url }); else { await navigator.clipboard.writeText(url); toast('Link copied') } } catch (e) { if (e.name !== 'AbortError') toast(url, 8000) } }
  })
}

// ── moving between screens ──
const SUB = ['how', 'settings', 'reels']
function show(s) {
  S.screen = document.body.dataset.screen = s; S.since = performance.now(); if (!SUB.includes(s)) S.trail = []; if (!input) { $(s)?.querySelector('button:not([hidden]),a')?.focus({ preventScroll: true }); return }
  input.on = s === 'play'; input.box = null; input.flying = false; if (s !== 'play') input.loose()
  menus.keys(); const p = $(s); if (p?.classList.contains('panel')) {
    // If the first choice is below the fold, start at the top of the page instead.
    p.scrollTop = 0; const a = p.querySelector('[data-first]') || p.querySelector('nav button,nav a'), tall = p.scrollHeight > p.clientHeight + 4; document.body.classList.toggle('tall', tall); if (tall && a && a.getBoundingClientRect().bottom > innerHeight) { p.tabIndex = -1; p.focus({ preventScroll: true }) } else a?.focus({ preventScroll: true })
  } else if (s === 'replay') document.querySelector('[data-d=play]').focus({ preventScroll: true }); else document.activeElement?.blur()
}
const open = s => { const from = S.screen; ({ settings: () => menus.settings(), how: () => menus.how(), reels: () => menus.reels().then(() => S.screen === 'reels' && document.querySelector('#reellist .open')?.focus()) })[s]?.(); const t = [...S.trail, from]; if (s === 'settings') ready(); show(s); S.trail = t }
const back = () => { const t = S.trail, was = S.screen, to = t.pop() || 'title'; if (to === 'title') menus.pick(menus.mode); show(to); if (SUB.includes(to)) { if (to === 'settings') menus.settings(); S.trail = t } $(to).querySelector(`[data-go=${was}]`)?.focus({ preventScroll: true }) }
const toast = (t, ms = 2600) => { const e = $('toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), ms) }
const pause = () => { if (S.screen === 'play' && !S.over) { menus.paused(S.h, S.run); show('pause') } }, resume = () => { S.ease = 0; show('play'); input.quiet() }

// ── a run ──
function attract() { bg.open({ seed: (Math.random() * 1e6) | 0, mode: 4, level: 1, cinema: settings.cinema, hz, stage: 7, bot: true }); S.show = 'film'; S.bgOver = 0; S.hl = null; film.p = null; film.cut() }
const ready = () => { if (S.show !== 'film') attract() }
function start(m, stage = 0, seed) {
  desk.stop(); settle(); audio.start(); const o = { seed: seed ?? (m.id === 'daily' ? day() : (Math.random() * 2 ** 31) | 0), mode: m.mode, level: settings.level, cinema: settings.cinema, hz, stage, bot: Q.has('bot') }
  sim.open(o); Object.assign(S, { run: { m, o }, over: 0, stage, n: 0, marks: [], peak: 0, thumb: null, hurt: null, killer: 0, ease: 1, hl: null, show: '' }); acc = 0; hud.reset(); hud.bot = o.bot; progress.mode = m.id; progress.runs++; save(); show('play'); input.quiet()
}
const later = () => staged(S.run.m.id) ? Math.min(S.stage, 5) : 0, retry = () => { if (S.screen === 'play' && S.over) finish(S.h, false); start(S.run.m, later()) }
const results = h => ({ score: Math.round(h[10]), letter: h[30], sum: h[29], time: h[31], wave: h[18], axes: Array.from(h.slice(24, 29)), kills: h[32], best: h[33], perfect: h[34], fin: h[35], counters: h[36], hits: h[37], kinds: h[39] })
function finish(h, won) {
  const x = results(h), id = S.run.m.id, bot = S.run.o.bot, run = S.run; S.reel = { at: Date.now(), build: BUILD, o: { ...run.o, bot: false }, name: run.m.name, id, letter: x.letter, score: x.score, won, marks: S.marks }; S.open = true
  if (won || h[17] === 7) { settle(); const { was, better } = bot ? { was: null, better: false } : record(slot(id, run.o.stage), run.o.level, x, id === 'daily' ? run.o.seed : null); S.x = x; menus.results(x, run, won, was, better); S.hl = calm() ? null : new Highlights(S.reel, sim, bg); S.show = 'best'; show('done'); setTimeout(() => S.screen === 'done' && audio.play(25, 0, 0.8, 0.7), 420) }
  else { menus.dead(h, run, S.killer, id === 'onetake'); show('dead') }
}
// The tape keeps running for a moment after a fall, so the replay has the landing in it. Close it before anything else opens.
function settle() { if (!S.open) return; S.open = false; const x = S.reel; x.tape = sim.tape(); x.time = x.tape.length / 2 / x.o.hz; const keep = () => { if (!S.run?.o.bot) saveReplay(x) }; if (S.thumb) S.thumb.toBlob(b => { x.thumb = b; keep() }, 'image/jpeg', 0.8); else keep() }
// Whoever stood where the last hit came from.
function blame() { const c = sim.probe('lw_cast'), d = S.hurt; let best = 0.55, k = 0; if (d) for (let i = 12; i + 12 <= c.length; i += 12) { if (c[i + 1] === 11) continue; const x = c[2] - c[i + 2], z = c[3] - c[i + 3], l = Math.hypot(x, z) || 1, s = (x * d[0] + z * d[1]) / l - l * 0.015; if (s > best) { best = s; k = c[i] } } S.killer = k; if (!S.thumb) S.grab ||= snap }

// ── the loop ──
function frame(t) {
  requestAnimationFrame(frame); const dt = Math.min(0.1, (t - last) / 1000); last = t; if (S.busy) return; const scr = S.screen, live = scr === 'play', cmd = input.read(), [beat, loud] = audio.beat(); S.fps += (1 / Math.max(dt, 0.001) - S.fps) * 0.05
  if (document.hidden && !live) return; const c = $('view'), aspect = c.clientWidth / Math.max(1, c.clientHeight), under = scr === 'pause' || S.trail.includes('pause') && scr !== 'settings'
  let src = sim, view = { mode: 0 }, shake = settings.shake
  if (live || scr === 'dead') {
    // Coming back from pause, the room takes half a second to get up to speed. The tape only sees ticks, so replays don't care.
    S.ease = Math.min(1, S.ease + dt / 0.55); acc += dt * (S.ease < 1 ? 0.12 + 0.88 * S.ease * S.ease : 1); let n = Math.round(acc * hz); acc -= n / hz; n = Math.min(n, ticks * 4); for (let i = 0; i < n; i++) sim.tick(live ? cmd : IDLE, beat, loud); S.n += n; if (n && live) input.after()
  } else if (scr === 'replay') { desk.step(dt, beat, loud); view = { mode: desk.cam, ...desk.free } }
  else if (scr === 'done') { S.over += dt; const h = S.hl?.step(dt, S.over < 4.6); if (h) { src = h; view = { mode: S.hl.cam }; shake *= 0.5 } else run(sim, dt, beat, loud) }
  else if (!under) { src = bg; run(bg, dt, beat, loud); if (scr === 'settings') view = { mode: 0 }; else { view = embed ? { mode: 4 } : film.view(bg.out.cam, dt, aspect, scr === 'attract' || aspect < 1 ? 0 : 0.46, calm()); shake = settings.shake * 0.4 } }
  src.e.lw_calm(src.h, settings.flashes); src.view({ aspect, shake, x: 0, y: 0, z: 0, yaw: 0, pitch: 0, fov: 0.7, ...view }); const s = src.frame(), h = s.hud; if (!h.length) return; if (src === sim) S.h = h
  drain(src, live || scr === 'replay' || scr === 'dead', live)
  r.render(s, { reflections: settings.reflections, shadows: settings.shadows, fog: settings.fog, grain: settings.grain, brightness: settings.brightness, saturation: 1, gore: settings.gore, aberration: settings.aberration * settings.flashes }); if (S.grab) { const g = S.grab; S.grab = null; g(c) }
  if (S.debug) S.debug.draw(src, s.cam, h); if (live || scr === 'replay' && document.body.classList.contains('withhud')) hud.draw(h, dt, live, s.cam, h[19] & 2 && (settings.threats || settings.tells) ? src.probe('lw_cast') : null)
  sound(scr, h, under); if (live) watchOver(h, dt); else if (scr === 'dead' && S.open && (S.over += dt) > 2.8) settle()
  if (src === bg && S.show === 'film' && h[19] & 12 && (S.bgOver += dt) > 2.5) attract()
  if (scr === 'settings' && t > (S.told || 0)) { S.told = t + 500; menus.live() } pace(dt)
}
function run(q, dt, beat, loud) { acc += dt; let n = Math.min(Math.round(acc * hz), ticks * 4); acc = Math.max(0, acc - n / hz) % (4 / hz); while (n-- > 0) q.tick(IDLE, beat, loud) }
function sound(scr, h, under) { if (scr === 'replay' && !desk.playing) { audio.scene('calm'); audio.time(1, 0) } else if (scr === 'play' || scr === 'dead' || scr === 'replay') { audio.scene(sceneFor(h, h[19])); audio.time(h[22] * (scr === 'replay' ? Math.min(1, desk.speed) : 1), h[19] & 1) } else { audio.scene(scr === 'done' ? 'done' : under || S.trail.includes('pause') ? 'calm' : 'menu'); audio.time(1) } }
function watchOver(h, dt) {
  if (h[17] !== S.stage && h[17] < 6) { S.stage = h[17]; if (S.run.m.id === 'story' && S.stage > progress.stage) { progress.stage = S.stage; save() } }
  if (h[19] & 12) { const won = !!(h[19] & 4); S.over += dt; if (S.over > (won ? 2.6 : h[17] === 7 ? 1.5 : 0.7)) finish(Array.from(h), won) }
}
function drain(src, heard, live) {
  const a = src.read('sounds'), e = src.read('events'); if (!heard) return; for (let i = 0; i + 3 < a.length; i += 4) audio.play(a[i], a[i + 1], a[i + 2], a[i + 3])
  for (let i = 0; i + 3 < e.length; i += 4) {
    const k = e[i], x = e[i + 1], y = e[i + 2], z = e[i + 3]; hud.event(k, x, y, z); if (!live) continue; if (k === 5) { S.hurt = [x, y]; input.rumble(0.9, 0.7, 180) } else if (k === 8) blame(); else if (k === 14) input.rumble(y ? 0.6 : 0.25, 0.3, y ? 110 : 50)
    // Marks for the Director's timeline, and a picture of the best one for the shelf.
    if ([1, 5, 6, 9, 10, 12].includes(k)) { S.marks.push([S.n, k, x, Math.round(k === 1 ? y : 0)]); if (k === 1 && y > S.peak * 1.15 && y > 90) { S.peak = y; S.grab ||= snap } }
  }
}
const snap = c => { const p = S.thumb ||= Object.assign(document.createElement('canvas'), { width: 320, height: 180 }); cover(p.getContext('2d'), c, 320, 180) }
const cover = (g, c, w, h) => { const k = Math.max(w / c.width, h / c.height); g.drawImage(c, (w - c.width * k) / 2, (h - c.height * k) / 2, c.width * k, c.height * k) }
// Trade pixels for frames when the display starts missing beats.
function pace(dt) { if (!settings.adaptive || document.hidden) return; if (dt > raw * 1.45) { slowF++; goodF = 0 } else { slowF = Math.max(0, slowF - 0.25); goodF++ } if (slowF > 14 && r.dyn > 0.5) { r.dyn = Math.max(0.5, r.dyn - 0.1); top = r.dyn; slowF = 0 } else if (goodF > 1500 && r.dyn < Math.min(1, top + 0.1)) { r.dyn = Math.min(1, r.dyn + 0.05); goodF = 0 } }

// ── taking it home ──
async function watch(reel) { settle(); if (reel.build !== BUILD) return toast('That replay was made with an older version, which played differently.', 4200); S.from = S.screen; audio.start(); S.hl = null; S.show = ''; desk.open(reel, reel.tape instanceof Uint32Array ? reel.tape : await openTape(reel)); show('replay') }
const hand = (blob, name) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 9000) }
/// A picture of whatever is on screen now. From the results it carries the title, the grade and the score.
function still(card) {
  S.grab = c => {
    const w = 1920, h = 1080, p = Object.assign(document.createElement('canvas'), { width: w, height: h }), g = p.getContext('2d'); cover(g, c, w, h)
    if (card) {
      const x = S.x, k = GRADES[x.letter], run = S.run, grad = g.createLinearGradient(0, 0, w * 0.8, 0); grad.addColorStop(0, '#050507f5'); grad.addColorStop(0.4, '#050507b0'); grad.addColorStop(1, '#05050700'); g.fillStyle = grad; g.fillRect(0, 0, w, h); const say = (t, f, col, x, y, ls = 0) => { g.font = f; g.fillStyle = col; g.letterSpacing = ls + 'px'; g.fillText(t, x, y); return g.measureText(t).width }
      say('Last Warning', 'italic 500 76px Bodoni', '#f3e9dd', 96, 158, -2); const end = 88 + say(k.replace('+', ''), `italic 500 ${k.length > 2 ? 250 : 560}px Bodoni`, '#ff2438', 88, k.length > 2 ? 610 : 700, -14); if (k.includes('+')) { g.save(); g.transform(1, 0, -0.23, 1, end + 90, 420); g.fillRect(-62, -16, 124, 32); g.fillRect(-16, -62, 32, 124); g.restore() } say(num(x.score), 'italic 600 112px Bodoni', '#f3e9dd', 96, 868, -3); say(`${run.m.name}, ${LEVELS[run.o.level].name}. Longest chain ${x.best}. ${x.hits ? x.hits === 1 ? 'One hit taken' : x.hits + ' hits taken' : 'Never hit'}.`, '600 38px Barlow', '#d9b36c', 98, 934); const m = S.hl?.now; if (m) say(`${TAGS[m[2]]}, ${num(m[3])}`, '600 30px Barlow', '#c6bcb2', 98, 986)
    }
    p.toBlob(b => { hand(b, `last-warning-${card ? GRADES[S.x.letter].replace('+', 'plus').toLowerCase() + '-' + S.x.score : 'still-' + Date.now()}.jpg`); toast('Picture saved to your downloads') }, 'image/jpeg', 0.93)
  }
}
function clip() { const b = document.querySelector('[data-d=record]'); if (S.rec) { S.rec.stop(); return } const st = $('view').captureStream(60); audio.tap?.stream.getAudioTracks().forEach(t => st.addTrack(t)); const type = ['video/mp4;codecs=avc1,mp4a.40.2', 'video/webm;codecs=vp9,opus', 'video/webm'].find(t => MediaRecorder.isTypeSupported(t)), m = S.rec = new MediaRecorder(st, { mimeType: type, videoBitsPerSecond: 24e6 }), parts = []; m.ondataavailable = e => parts.push(e.data); m.onstop = () => { S.rec = null; b.textContent = 'Record clip'; b.classList.remove('live'); hand(new Blob(parts, { type }), `last-warning-${Date.now()}.${type.includes('mp4') ? 'mp4' : 'webm'}`); toast('Clip saved to your downloads') }; m.start(); b.textContent = 'Stop recording'; b.classList.add('live') }

// ── settings and wiring ──
function dress() { const d = document.documentElement.style; d.setProperty('--hs', settings.hudScale); d.setProperty('--ts', settings.textScale); d.setProperty('--sight', settings.sight); document.body.classList.toggle('calm', calm()); if (hud) hud.em = 0; audio?.volumes() }
const apply = () => { dress(); save() }
async function changed(k) { apply(); if (k === 'cinema') attract(); else if (k === 'scale') r.q.scale = QUALITY[S.q].scale * settings.scale; else if (k === 'quality') { S.busy = true; try { await r.setQuality(quality()) } finally { S.busy = false } menus.live() } }
// F3 steps the developer overlay through its layers; the module only loads when asked for.
async function debug() { S.debug ||= new (await import('./debug.js')).Debug($('view')); const n = S.debug.next(); if (n) toast(n) }
function quit() { desk.stop(); settle(); if (S.rec) S.rec.stop(); hud.reset(); S.run = null; attract(); menus.pick(menus.mode); show('title') }
// Leaving throws away the run, so it asks once, in place.
function leave(b) { if (S.screen === 'pause' && !b.classList.contains('sure')) { b.classList.add('sure'); b.textContent = 'Leave and lose this run?'; b.onblur = () => { b.classList.remove('sure'); b.textContent = 'Leave the club' }; return } b.blur(); quit() }
// Back to wherever the replay was opened from. After a fall that means the fall itself, so wind on to it.
async function leaveDesk() { desk.stop(); if (S.rec) S.rec.stop(); document.body.classList.remove('bare', 'withhud'); const f = S.from; if (f === 'done') { S.hl = calm() ? null : new Highlights(S.reel, sim, bg); S.show = 'best'; S.over = 9; show('done') } else if (f === 'dead') { if (await desk.cue(desk.len)) { hud.reset(); show('dead') } } else quit() }
const full = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.().catch(() => toast('This browser wouldn’t allow fullscreen'))
const acts = { resume, retry, again: () => start(S.run.m, 0), watch: () => { settle(); watch(S.reel) }, quit: leave, back, full, still: () => still(true), angle: () => film.cut(), home: () => window.lwHosted ? post('home') : location.assign(BASE), defaults: () => { const b = settings.binds, l = settings.level; Object.assign(settings, structuredClone(DEFAULTS), { binds: b, level: l }); menus.settings(); changed('quality'); r.q.scale = QUALITY[S.q].scale; toast('Settings are back to their defaults. Keys were left alone.') } }
const deck = { play: () => desk.toggle(), prev: () => desk.hop(-1), next: () => desk.hop(1), record: clip, still: () => still(false), hide: () => { document.body.classList.add('bare'); toast('Press H to bring the controls back') }, exit: () => leaveDesk() }
function wire() {
  document.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) { if (S.screen === 'attract') film.cut(); return } audio.start(); audio.ui(1); const { act, go, d, s, c, bind, tab, pick, v } = b.dataset; if (act) acts[act]?.(b); else if (go) open(go); else if (bind) menus.rebind(b); else if (s) desk.rate(+s); else if (c) desk.view(+c); else if (tab) { menus.settings(+tab); $('tab' + tab).focus() } else if (pick) { menus.set(pick, v); for (const x of b.parentNode.children) { x.setAttribute('aria-checked', x === b); x.tabIndex = x === b ? 0 : -1 } } else if (d) deck[d]?.() })
  $('opts').addEventListener('input', e => { const t = e.target; menus.set(t.name, t.type === 'checkbox' ? t.checked : +t.value, t) }); $('opts').addEventListener('submit', e => e.preventDefault())
  // One cursor: pointing at something in a menu is the same as moving to it. A menu opening under a mouse that is lying still is not pointing.
  $('ui').addEventListener('pointermove', e => { if (e.pointerType !== 'mouse' || !(e.movementX || e.movementY)) return; const b = e.target.closest('nav button,nav a'); if (b && b !== document.activeElement && b.offsetParent) b.focus({ preventScroll: true }) }); $('ui').addEventListener('focusin', () => { if (performance.now() - S.since > 150) audio.play(37, 0, 0.12, 1) })
  addEventListener('storage', () => { dress(); if (S.screen === 'title') menus.pick(menus.mode) }) // another tab saved: store.js has read it by now
  const step = k => { menus.step(k) }, seg = n => { if (S.screen === 'settings') { const t = (menus.tab + n + 5) % 5; menus.settings(t); $('tab' + t).focus() } }
  input.onNav = (k, again) => {
    if (document.body.classList.contains('embed')) return // only a backdrop: the homepage is in front
    const s = S.screen; if (!again) audio.start(); if (s === 'play') { if (k === 'pause') pause(); else if (k === 'more' && S.over > 0.15 && S.h[19] & 8) retry(); return } if (k === 'pause') return s === 'pause' ? resume() : s === 'replay' ? desk.toggle() : 0
    if (s === 'replay') { document.body.classList.remove('bare'); if (k === 'back') return leaveDesk(); if (k === 'prev' || k === 'next') { const o = [0, 1, 2, 3, 4], i = o.indexOf(desk.cam) + (k === 'next' ? 1 : 4); return desk.view(o[i % 5]) } if (k === 'alt') return desk.hop(-1); if (k === 'more') return desk.hop(1) }
    if (k === 'more' && (s === 'done' || s === 'dead')) return s === 'done' ? acts.again() : retry(); if (k === 'prev' || k === 'next') return seg(k === 'next' ? 1 : -1); if (k === 'ok') document.activeElement?.click(); else if (k === 'back') { if (SUB.includes(s)) back(); else if (s === 'pause') resume() } else if (k !== 'alt' && k !== 'more') step(k)
  }
  input.onBlur = () => { if (!embed && !Q.has('bot')) pause() }; input.onLost = () => { if (S.screen === 'play') { pause(); toast('The controller was disconnected') } }; input.onDevice = p => { document.body.classList.toggle('pad', p); hud.c = { ...hud.c, ak: null, mags: null, sx: null }; menus.keys(); if (S.screen === 'how') menus.binds() }
  const ARROWS = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right' }
  addEventListener('keydown', e => {
    const s = S.screen; if (input.capture || input.hot || e.metaKey || e.ctrlKey || e.altKey) return; audio.start(); const again = e.code === settings.binds.reload && !e.repeat, k = ARROWS[e.code]
    if (e.code === 'F3') { e.preventDefault(); debug() } else if (e.code === 'Escape') { if (e.repeat) return; if (SUB.includes(s)) back(); else if (s === 'pause') resume(); else if (s === 'replay') document.body.classList.contains('bare') ? document.body.classList.remove('bare') : leaveDesk(); else pause() }
    else if (again && (s === 'dead' || s === 'play' && S.over > 0.15 && S.h[19] & 8)) retry(); else if (again && s === 'done') acts.again()
    else if (s === 'replay') { if ((e.code !== 'Space' || document.activeElement?.tagName !== 'BUTTON' || document.activeElement.dataset.d === 'play') && !(k && desk.cam === 3 && e.code[0] === 'K') && desk.key(e.code)) { e.preventDefault(); if (e.code === 'Space') document.activeElement?.blur() } }
    else if (k && s !== 'play') { e.preventDefault(); step(k) }
  })
  addEventListener('pointerdown', () => { if (!document.body.classList.contains('embed')) audio.start() }); addEventListener('resize', () => { input.box = null; hud.em = 0 }); document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); audio.pause(document.hidden || document.body.classList.contains('embed')) })
  // In fullscreen, Escape should pause the fight, not leave fullscreen. Holding it still leaves.
  document.addEventListener('fullscreenchange', () => { const on = !!document.fullscreenElement; if (!on) pause(); on ? navigator.keyboard?.lock?.(['Escape']).catch(() => {}) : navigator.keyboard?.unlock?.(); for (const b of document.querySelectorAll('[data-act=full]')) b.textContent = on ? 'Leave fullscreen' : 'Fullscreen' })
  document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && S.screen === 'play' && settings.lock && document.hasFocus()) pause() })
}
boot().catch(e => { console.error(e); closed('Something went wrong while starting', 'That is a fault in the game, not in anything you did.', [`What it said: ${e.message}`], 'Try again') })
