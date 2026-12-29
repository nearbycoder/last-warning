// Cameras and replays: the film behind the title, the best of a run behind its results, and the Director's desk.
import { TAGS, RANKS, mmss, num } from './text.js'
import { settings } from './store.js'
const $ = id => document.getElementById(id), clamp = (x, a, b) => Math.min(b, Math.max(a, x))
// angle round Vale, metres away, height, field of view, turn per second, seconds held
const SHOTS = [[0.55, 5.2, 1.55, 0.62, 0.05, 8], [-0.75, 8.6, 5.0, 0.58, -0.035, 7], [2.5, 3.9, 1.35, 0.6, 0.07, 6], [-2.3, 8.8, 2.3, 0.5, -0.05, 8], [1.35, 6.4, 3.4, 0.62, 0.06, 7]]
/// The title plays as a film. Each shot keeps Vale to one side, clear of the words.
export class Film {
  constructor() { this.i = -1; this.t = 0; this.p = null }
  cut() { this.i = (this.i + 1) % SHOTS.length; this.t = 0 }
  view(cam, dt, aspect, side, still) {
    this.t += dt; if (this.i < 0 || this.t > SHOTS[this.i][5] && cam[36] < 0.2) this.cut(); const [a0, d, h, fov, turn] = SHOTS[still ? 1 : this.i], x = cam[32] || 31, z = cam[34] || 22, p = this.p ||= [x, z, 0, 0, x, z], k = 1 - Math.exp(-dt * 6), kv = 1 - Math.exp(-dt * 4)
    // Follow softly, but lead by the smoothed speed so a sprint doesn't leave the frame.
    if (Math.hypot(x - p[0], z - p[1]) > 6) p.splice(0, 6, x, z, 0, 0, x, z); for (const [i, q] of [[0, x], [1, z]]) { if (dt > 0) p[2 + i] += ((q - p[4 + i]) / dt - p[2 + i]) * kv; p[4 + i] = q; p[i] += (q + p[2 + i] / 6 - p[i]) * k }
    // Stay inside the hall, then aim past Vale so the figure sits off centre.
    const a = a0 + (still ? 0 : turn * this.t), ex = clamp(p[0] + Math.sin(a) * d, 17.7, 42.6), ez = clamp(p[1] + Math.cos(a) * d, 14, 29), far = Math.max(1.6, Math.hypot(ex - p[0], ez - p[1])), half = Math.tan(fov / 2) * aspect * far * side, ux = (p[0] - ex) / far, uz = (p[1] - ez) / far
    const tx = p[0] + uz * half, tz = p[1] - ux * half; return { mode: 3, x: ex, y: h, z: ez, yaw: Math.atan2(tx - ex, tz - ez), pitch: Math.atan2(h - 1.0, Math.hypot(tx - ex, tz - ez)), fov }
  }
}
/// The dearest deeds of a run, far enough apart to be separate moments, in the order they happened.
export function moments(marks, hz, n = 5) { const out = []; for (const m of marks.filter(m => m[1] === 1 && ![0, 11, 16].includes(m[2])).sort((a, b) => b[3] - a[3])) { if (out.length === n) break; if (out.every(o => Math.abs(o[0] - m[0]) > hz * 3)) out.push(m) } return out.sort((a, b) => a[0] - b[0]) }
/// Plays a run's best moments in slow motion. One simulation is on screen while the other is wound on to the next.
export class Highlights {
  constructor(reel, live, spare) { this.o = reel.o; this.tape = reel.tape; this.hz = reel.o.hz; this.list = moments(reel.marks || [], this.hz); this.on = null; this.next = { sim: spare, at: -1 }; this.other = { sim: live, at: -1 }; this.i = 0; this.t = 0 }
  step(dt, wait) {
    if (!this.list.length) return null; const c = this.next, to = Math.min(this.tape.length / 2, Math.max(0, this.list[this.i][0] - Math.round(this.hz * 1.2)))
    if (c.at < 0 || c.at > to) { c.sim.open({ ...this.o, bot: false }); c.at = 0 } const stop = performance.now() + 5; while (c.at < to && performance.now() < stop) this.play(c); const ready = c.at >= to
    if (this.on) { this.t += dt; this.acc += dt * 0.5; let n = Math.floor(this.acc * this.hz); this.acc -= n / this.hz; while (n-- > 0 && this.on.at < this.tape.length / 2) this.play(this.on) }
    if (ready && (this.on ? this.t > 5.4 : !wait)) { this.other = this.on || this.other; this.on = c; this.next = this.other; this.now = this.list[this.i]; this.i = (this.i + 1) % this.list.length; this.t = this.acc = 0; this.cam = this.cam === 1 ? 4 : 1 }
    return this.on?.sim || null
  }
  play(c) { c.sim.play(this.tape[c.at * 2], this.tape[c.at * 2 + 1], 0, 0); c.at++; if (c.at % 60 === 0) { c.sim.read('sounds'); c.sim.read('events') } }
}
const SPEEDS = [0.1, 0.25, 0.5, 1, 2], CAMS = [['Game', 0], ['Tracking', 1], ['Overhead', 2], ['Free', 3], ['Orbit', 4]]
/// The Director: a replay is a seed and a list of inputs, so any moment can be reached by playing up to it.
export class Desk {
  constructor(host) { this.h = host; this.pos = 0; this.free = { x: 31, y: 3, z: 27, yaw: Math.PI, pitch: 0.25, fov: 0.8 }; this.speed = 1; this.cam = 0
    const sc = $('scrub'); sc.addEventListener('pointerdown', () => { this.drag = true }); sc.addEventListener('input', () => { $('clock').textContent = this.time(sc.value / 1000 * this.len) }); sc.addEventListener('change', async () => { await this.cue(Math.floor(sc.value / 1000 * this.len)); this.drag = false })
    // A press that moves nothing sends no change, so letting go anywhere ends the drag as well.
    for (const n of ['pointerup', 'pointercancel']) addEventListener(n, () => setTimeout(() => { this.drag = false }))
    $('marks').addEventListener('click', e => { const k = e.target.dataset?.k; if (k) this.cue(+k - this.hz) }) }
  get hz() { return this.reel.o.hz } get len() { return this.tape.length / 2 }
  time(k) { return `${mmss(k / this.hz)} / ${mmss(this.len / this.hz)}` }
  open(reel, tape) {
    this.reel = reel; this.tape = tape; this.at = -1; this.drag = false; this.playing = true; this.speed = 1; this.cam = 0; this.acc = 0; this.marks = (reel.marks || []).filter(m => [5, 6, 9, 10, 12].includes(m[1]) || m[1] === 1 && m[3] >= 100 && ![0, 1, 2, 11, 16].includes(m[2]))
    $('marks').innerHTML = this.marks.map(m => `<i class="m${m[1]}" data-k="${m[0]}" style="left:${(m[0] / this.len * 100).toFixed(2)}%;--h:${m[1] === 1 ? Math.min(1, 0.35 + m[3] / 700).toFixed(2) : 1}" title="${this.word(m)}, ${mmss(m[0] / this.hz)}"></i>`).join(''); $('reelname').textContent = `${reel.name}. ${num(reel.score)} points.`; document.body.classList.remove('bare', 'withhud'); this.cue(0); this.draw()
  }
  word(m) { return m[1] === 1 ? `${TAGS[m[2]]} ${num(m[3])}` : m[1] === 5 ? 'Hit taken' : m[1] === 6 ? RANKS[m[2]] : m[1] === 9 ? 'The Maître' : m[1] === 12 ? 'Checkpoint' : 'New wave' }
  /// Plays up to a moment. Answers false if something else was asked for on the way there.
  async cue(k) {
    const S = this.h.S, sim = this.h.sim, to = clamp(Math.floor(k), 0, this.len), mine = this.job = {}; if (this.at < 0 || to < this.at) { sim.open({ ...this.reel.o, bot: false }); this.at = 0; this.h.hud.reset() } S.busy = true; let stop = performance.now() + 14
    while (this.at < to) { sim.play(this.tape[this.at * 2], this.tape[this.at * 2 + 1], 0, 0); this.at++; if (performance.now() > stop) { $('clock').textContent = `Winding ${Math.round(this.at / to * 100)}%`; await new Promise(q => setTimeout(q)); if (this.job !== mine) return false; stop = performance.now() + 14 } }
    sim.read('sounds'); sim.read('events'); S.busy = false; this.job = null; this.acc = 0; return true
  }
  /// Give up winding, so the simulation can be used for something else.
  stop() { if (this.job) this.h.S.busy = false; this.job = null; this.acc = 0 }
  /// Advance by real seconds. Returns the simulation to draw.
  step(dt, beat, loud) { if (this.playing) { this.acc += dt * this.speed; let n = Math.floor(this.acc * this.hz); this.acc -= n / this.hz; while (n-- > 0) { if (this.at >= this.len) { this.playing = false; this.draw(); break } this.h.sim.play(this.tape[this.at * 2], this.tape[this.at * 2 + 1], beat, loud); this.at++ } } if (this.cam === 3) this.fly(dt); if (!this.drag) { const v = Math.round(this.at / this.len * 1000); if ($('scrub').value !== String(v)) { $('scrub').value = v; $('scrub').style.setProperty('--v', v / 1000); $('scrub').setAttribute('aria-valuetext', this.time(this.at)) } $('clock').textContent = this.time(this.at) } }
  nudge(ticks) { this.playing = false; this.draw(); return this.cue(this.at + ticks) }
  hop(way) { const l = this.marks.map(m => m[0] - this.hz).filter(k => way > 0 ? k > this.at + 5 : k < this.at - this.hz * 0.8); if (l.length) this.cue(way > 0 ? Math.min(...l) : Math.max(...l)); else if (way < 0) this.cue(0) }
  toggle() { if (this.at >= this.len) this.cue(0); this.playing = !this.playing; this.draw() }
  rate(s) { this.speed = s; this.draw() }
  view(c) { this.cam = c; this.h.input.flying = c === 3; if (c === 3) { const v = this.h.sim.frame().cam, x = v[16], y = v[17] * 0.6, z = v[18], dx = v[32] - x, dz = v[34] - z; Object.assign(this.free, { x, y, z, yaw: Math.atan2(dx, dz), pitch: Math.atan2(y - 1, Math.hypot(dx, dz)) }); this.h.toast(this.h.input.pad ? 'Sticks to fly and look, triggers to rise and sink' : 'WASD to fly, Q and E to sink and rise, drag to look') } this.draw() }
  draw() { const b = document.querySelector('[data-d=play]'); b.textContent = this.playing ? 'Pause' : this.at >= this.len ? 'Play again' : 'Play'; const put = (id, l) => { if (!$(id).children.length) $(id).innerHTML = l.map(([k, v, t]) => `<button data-${k}="${v}">${t}</button>`).join('') }; put('speeds', SPEEDS.map(s => ['s', s, s + '×'])); put('cams', CAMS.map(([n, i]) => ['c', i, n])); for (const e of $('speeds').children) e.setAttribute('aria-pressed', +e.dataset.s === this.speed); for (const e of $('cams').children) e.setAttribute('aria-pressed', +e.dataset.c === this.cam) }
  fly(dt) {
    const I = this.h.input, f = this.free, d = c => +I.down.has(c), g = I.pad && I.gamepad(), [m, a] = g ? I.sticks(g) : [[0, 0], [0, 0]], v = 7 * dt * (d('ShiftLeft') ? 3 : 1), x = d('KeyD') - d('KeyA') + m[0], z = d('KeyW') - d('KeyS') - m[1], y = d('KeyE') - d('KeyQ') + (g ? g.buttons[7].value - g.buttons[6].value : 0), s = Math.sin(f.yaw), c = Math.cos(f.yaw)
    f.x += (s * z - c * x) * v; f.z += (c * z + s * x) * v; f.y = Math.max(0.3, f.y + y * v); f.yaw -= a[0] * dt * 2; f.pitch = clamp(f.pitch + a[1] * dt * 1.6, -0.6, 1.5); if (I.down.has('Mouse0') || I.down.has('Mouse2')) { f.yaw -= (I.dx || 0) * 0.0032 * settings.sens; f.pitch = clamp(f.pitch + (I.dy || 0) * 0.0032 * settings.sens, -0.6, 1.5) } I.dx = I.dy = 0
  }
  key(code) {
    if (code === 'Space') this.toggle(); else if (code === 'ArrowLeft') this.nudgeSecs(-2); else if (code === 'ArrowRight') this.nudgeSecs(2); else if (code === 'Comma') this.nudge(-Math.round(this.hz / 60)); else if (code === 'Period') this.nudge(Math.round(this.hz / 60)); else if (code === 'BracketLeft') this.hop(-1); else if (code === 'BracketRight') this.hop(1)
    else if (/^Digit[1-5]$/.test(code)) this.view(CAMS[+code[5] - 1][1]); else if (code === 'KeyH') document.body.classList.toggle('bare'); else if (code === 'KeyJ') document.body.classList.toggle('withhud'); else return false; return true
  }
  nudgeSecs(s) { return this.cue(this.at + s * this.hz) }
}
