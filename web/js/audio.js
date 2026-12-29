// The mixer. Blood renders every sound once, in a worker; this file decides which take plays, where, how loud, and in what room.
//   voices ─► effects bus ─┬────────────► glue ─► limiter ─► ceiling ─► master volume ─► speakers
//      └────► street, foyer or hall ─┘      ▲
//   stems ─► music volume ─► side-chain ─► slow motion and low health filter
import { settings } from './store.js'
const BPM = 126, SR = 44100, BEAT = 60 / BPM, MAX = 40, NOW = 0.004
// How the score is layered. Up is quick and lands on a beat, down waits for the bar.
//            pulse perc bass arp  pad  lead street boss
export const SCENES = {
  street: [0, 0, 0, 0, 0.16, 0, 1, 0], calm: [0.22, 0.10, 0.42, 0.34, 0.70, 0, 0.30, 0], menu: [0, 0.18, 0.46, 0.80, 0.95, 0, 0.32, 0],
  fight: [0.84, 0.72, 0.80, 0.12, 0.26, 0, 0, 0], hot: [0.90, 0.88, 0.86, 0.68, 0.32, 0, 0, 0], peak: [0.92, 0.95, 0.88, 0.70, 0.34, 0.72, 0, 0],
  boss: [0.88, 0.62, 0.84, 0, 0.12, 0.34, 0, 0.90], boss2: [0.90, 0.80, 0.86, 0.30, 0.16, 0.58, 0, 0.90], boss3: [0.92, 0.95, 0.88, 0.45, 0.20, 0.80, 0, 0.86],
  dead: [0, 0, 0, 0, 0.72, 0, 0.62, 0], done: [0, 0.10, 0.34, 0.62, 0.95, 0, 0.12, 0],
}
const LEVEL = { music: 0.76, sfx: 1 }
/// Everything between a stem or an effect and the compressor, at the default volumes. tools/audio-check.mjs measures with these.
export const MUSIC = LEVEL.music * 0.7 * 0.8
const DOWN = 2 ** (-1 / 12), FOURTH = 2 ** (-5 / 12), HARD = 3, MAIN = 2, SOFT = 1, DUST = 0
// One row per sound: [how much it matters, level, room send, pitch drift, most at once, dip in the music, seconds of dip, loudest the game asks for]
const V = [
  [HARD, 1, 0.26, 0.018, 8, 0.26, 0.11, 0.95], [HARD, 1.06, 0.36, 0.015, 4, 0.48, 0.26, 0.95], [HARD, 0.96, 0.20, 0.022, 9, 0.20, 0.09, 0.95], [HARD, 1.08, 0.38, 0.015, 4, 0.50, 0.26, 0.95], [HARD, 1, 0.34, 0.018, 7, 0.32, 0.14, 0.95], [HARD, 1, 0.42, 0.012, 3, 0.50, 0.32, 0.95], // guns
  [MAIN, 0.8, 0.08, 0.03, 2, 0, 0, 0], [MAIN, 0.8, 0.10, 0.02, 2, 0, 0, 0], [HARD, 1, 0.16, 0.035, 5, 0.28, 0.12, 0.95], [HARD, 1.02, 0.20, 0.03, 5, 0.34, 0.16, 0.95], [SOFT, 0.75, 0.10, 0.05, 4, 0, 0, 0], [HARD, 1, 0.26, 0.03, 4, 0.30, 0.16, 0], // dry, reload, punch, kick, swish, bone
  [MAIN, 0.85, 0.30, 0.025, 5, 0.18, 0.12, 0], [MAIN, 0.85, 0.28, 0.04, 5, 0, 0, 0], [HARD, 1.05, 0.40, 0.03, 4, 0.30, 0.25, 1], [MAIN, 0.95, 0.24, 0.05, 5, 0.14, 0.12, 0], [HARD, 1.02, 0.34, 0.04, 4, 0.26, 0.20, 1], [MAIN, 0.92, 0.18, 0.05, 6, 0.12, 0.10, 0], // clang, glass, pane, wood, stone, body
  [DUST, 0.75, 0.12, 0.05, 6, 0, 0, 0], [MAIN, 0.85, 0.16, 0.04, 3, 0, 0, 0], [MAIN, 0.85, 0.20, 0.03, 2, 0, 0, 0], [MAIN, 0.8, 0.10, 0.03, 3, 0, 0, 0], [HARD, 0.9, 0.40, 0, 1, 0.25, 0.4, 0], [HARD, 0.85, 0.25, 0, 1, 0, 0, 0], // step, dodge, slide, pickup, focus in, focus out
  [HARD, 1, 0.45, 0, 2, 0.42, 0.45, 0], [HARD, 0.82, 0.34, 0, 1, 0.30, 0.5, 0], [HARD, 1, 0.16, 0, 4, 0.16, 0.12, 0], [HARD, 1, 0.24, 0, 3, 0.24, 0.25, 0], // perfect, rank, tell, tell heavy
  [HARD, 1.1, 0.46, 0.02, 3, 0.65, 0.55, 1], [HARD, 1, 0.22, 0.02, 2, 0.45, 0.35, 0], [HARD, 1.1, 0.46, 0, 2, 0.62, 0.55, 0], [SOFT, 0.75, 0.26, 0.06, 5, 0, 0, 0.95], [SOFT, 0.75, 0.12, 0.06, 4, 0, 0, 0], [HARD, 0.95, 0.44, 0, 2, 0.20, 0.3, 0], // blast, hurt, finish, spark, whiz, chandelier
  [HARD, 0.95, 0.42, 0.01, 2, 0.45, 0.5, 0], [DUST, 0.55, 0.22, 0.07, 3, 0, 0, 0], [MAIN, 0.88, 0.32, 0.025, 5, 0.16, 0.12, 0], [MAIN, 0.7, 0, 0, 2, 0, 0, 0], // power, casing, blade, ui
  [DUST, 0.8, 0.20, 0.05, 6, 0, 0, 0], [DUST, 0.7, 0.04, 0.05, 6, 0, 0, 0], [DUST, 0.75, 0.14, 0.05, 6, 0, 0, 0], [SOFT, 0.8, 0.22, 0.07, 4, 0, 0, 0], [HARD, 1, 0.44, 0, 2, 0.48, 0.45, 0], [MAIN, 0.8, 0, 0, 1, 0, 0, 0], [HARD, 0.95, 0.40, 0, 1, 0.6, 1.2, 0], [HARD, 0.95, 0.36, 0, 1, 0.6, 1.6, 0], [HARD, 0.75, 0.36, 0, 1, 0.22, 0.6, 0], // wet, carpet, wood and water steps, counter, heart, fallen, won, wave
]
export const GAIN = V.map(v => v[1] * LEVEL.sfx * 0.9 * 0.8)
const UI = 37, STEP = 18, SLIDE = 20, BODY = 17, WET = 38, CARPET = 39, BOARDS = 40, WATER = 41, COUNTER = 42, HEART = 43, FALLEN = 44, WON = 45, WAVE = 46, RANK = 25, KNOWN = 38
const STREET = 0, FOYER = 1, HALL = 2
// How much each space answers, and how far apart things sound in it.
const ROOM = [{ send: 0.95, wide: 0.85 }, { send: 0.60, wide: 0.62 }, { send: 1, wide: 0.72 }]
/// Three repeatable numbers in 0..1 from two integers. Variation must not need a random stream: a replay should sound the same twice.
const vary = (a, b) => { let h = Math.imul(a + 11, 0x9e3779b1) ^ Math.imul(b + 7, 0x85ebca6b); const next = () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return (h >>> 0) / 4294967296 }; next(); return [next(), next(), next()] }
const buffer = (...c) => { const b = new AudioBuffer({ numberOfChannels: c.length, length: c[0].length, sampleRate: SR }); c.forEach((x, i) => b.copyToChannel(x, i)); return b }
let HUD = null

export class Audio {
  constructor(base) {
    this.base = base; this.sfx = []; this.own = []; this.stems = []; this.rooms = []; this.voices = []; this.said = {}; this.heard = {}; this.slow = 1; this.space = HALL
    this.loaded = new Promise(ok => this.isLoaded = ok)
    // Render while the title is up, so the music is there when it is wanted. A page that only shows the game off stays silent, so it skips the work.
    if (!new URLSearchParams(location.search).has('attract')) this.render()
  }
  render() {
    if (this.worker) return; const w = this.worker = new Worker(new URL('./audio-worker.js', import.meta.url)); w.postMessage(new URL(this.base + 'audio.wasm', location.href).href); w.onerror = e => { console.warn('sound is off:', e.message || 'the worker failed'); this.isLoaded() }
    w.onmessage = ({ data: d }) => {
      if (d.sfx != null) (d.sfx < KNOWN ? this.sfx : this.own)[d.sfx < KNOWN ? d.sfx : d.sfx - KNOWN] = d.takes.map(a => buffer(a))
      else if (d.room != null) { this.rooms[d.room] = buffer(d.l, d.r); this.furnish() } else if (d.stem != null) this.stems[d.stem] = d.r ? buffer(d.l, d.r) : buffer(d.l)
      else if (d.done) { this.ms = d.ms; this.isLoaded(); this.band() } else if (d.error) { console.warn('sound is off:', d.error); this.isLoaded() }
    }
  }
  /// Called from a click or a key press. Browsers will not let a page make noise before that, and neither should we.
  start() {
    if (this.off) return; this.held = false; if (this.ctx) { this.wake(); return }
    try {
      let c; try { c = new AudioContext({ latencyHint: 'interactive', sampleRate: SR }) } catch { c = new AudioContext({ latencyHint: 'interactive' }) }
      this.render(); this.open(c); this.tap = c.createMediaStreamDestination(); this.master.connect(this.tap)
      // Some browsers only believe a press that lands on this very page, and phone calls or a changed headset can stop the sound later.
      for (const n of ['pointerdown', 'pointerup', 'keydown']) addEventListener(n, () => this.wake(), { capture: true, passive: true })
    } catch (e) { this.off = true; this.ctx = this.parts = null; console.warn('sound is off:', e.message) } // a silent game beats no game
  }
  wake() { if (this.ctx && !this.held && this.ctx.state !== 'running') this.ctx.resume().catch(() => {}) }
  /// Build the desk on any context. tools/ use an offline one, so what they measure and what the trailer plays is this mix.
  open(c) {
    this.ctx = c; const gain = (v = 1) => { const g = c.createGain(); g.gain.value = v; return g }, squash = (threshold, knee, ratio, attack, release) => { const k = c.createDynamicsCompressor(); Object.entries({ threshold, knee, ratio, attack, release }).forEach(([n, v]) => k[n].value = v); return k }
    this.music = gain(0); this.duck = gain(); this.hush = gain(); this.low = c.createBiquadFilter(); this.low.type = 'lowpass'; this.low.frequency.value = 20000; this.low.Q.value = 0.5
    this.fx = gain(0); this.glue = squash(-15, 12, 1.8, 0.015, 0.2); this.limit = squash(-1.5, 1.5, 20, 0.001, 0.06); this.master = gain(0)
    // Both compressors add make-up gain of their own; take it back out so quiet things stay where they were put.
    const even = gain(GLUE), even2 = gain(LIMIT), top = c.createWaveShaper(), n = 4097; top.curve = Float32Array.from({ length: n }, (_, i) => { const x = i / (n - 1) * 2 - 1, a = Math.abs(x) * 1.6; return Math.sign(x) * (a < 0.70 ? a : 0.70 + 0.185 * Math.tanh((a - 0.70) / 0.185)) })
    const into = gain(1 / 1.6); this.music.connect(this.duck).connect(this.hush).connect(this.low).connect(this.glue); this.fx.connect(this.glue); this.glue.connect(even).connect(this.limit).connect(even2).connect(into).connect(top).connect(this.master).connect(c.destination)
    this.an = c.createAnalyser(); this.an.fftSize = 256; this.low.connect(this.an)
    this.wet = gain(); this.wet.connect(this.fx); this.sends = ROOM.map((r, i) => gain(i === this.space ? r.send : 0)); this.halls = []; this.furnish(); this.volumes(); this.band()
  }
  /// Hang the rooms. A convolver insists on its context's own sample rate, so a browser that would not give us 44.1 kHz goes without.
  furnish() { if (this.ctx?.sampleRate === SR) this.rooms.forEach((b, i) => { if (this.halls[i]) return; const v = this.halls[i] = this.ctx.createConvolver(); v.normalize = false; v.buffer = b; this.sends[i].connect(v).connect(this.wet) }) }
  /// Start every stem on the same sample, silent, from bar one.
  band() {
    const c = this.ctx; if (!c || !this.ms || !this.stems.length) return; const t = c.currentTime, last = this.parts; last?.forEach(p => { p.gain.gain.cancelScheduledValues(t); p.gain.gain.setTargetAtTime(0, t, 0.08); p.src.stop(t + 0.6) })
    this.rest = 0; for (const v of this.voices) if (v.id === FALLEN || v.id === WON) this.drop(v, t) // a quick retry should not start under the last one's ending
    this.t0 = t + (c.startRendering ? 0 : 0.05); this.clock = { at: this.t0, pos: 0, from: 1, to: 1, tau: 1 }; this.parts = this.stems.map(b => { const src = c.createBufferSource(), g = c.createGain(); src.buffer = b; src.loop = true; g.gain.value = 0; src.connect(g).connect(this.music); src.start(this.t0); return { src, gain: g } })
    this.gains = this.parts.slice(0, 7).map(p => p.gain); this.now = null; this.scene(this.want || 'menu')
  }
  volumes() { if (!this.ctx) return; const t = this.ctx.currentTime, s = (p, v) => p.setTargetAtTime(v, t, 0.03); s(this.master.gain, settings.master); s(this.music.gain, settings.music * LEVEL.music); s(this.fx.gain, settings.sfx * LEVEL.sfx) }

  // ── score ──
  /// Seconds of music played so far. Slow motion bends the tape, so this is not the clock on the wall.
  played(t = this.ctx.currentTime) { const k = this.clock, d = Math.max(0, t - k.at); return k.pos + k.to * d + (k.from - k.to) * k.tau * (1 - Math.exp(-d / k.tau)) }
  bend(rate, tau) { const k = this.clock; if (!k || this.steady || Math.abs(rate - k.to) < 0.004) return; const t = Math.max(this.ctx.currentTime, k.at), d = t - k.at, from = k.to + (k.from - k.to) * Math.exp(-d / k.tau); this.clock = { at: t, pos: this.played(t), from, to: rate, tau }; for (const p of this.parts) p.src.playbackRate.setTargetAtTime(rate, t, tau) }
  /// Wall time of the next line in the music, `beats` apart.
  next(beats) { const t = this.ctx.currentTime; if (!this.clock) return t; const len = beats * BEAT, p = this.played(t); return t + (len - p % len) / Math.max(0.5, this.clock.to) }
  scene(n) {
    const h = HUD; HUD = null; if (h) this.watch(h, n); if (n === 'boss' && h) n = h[15] < 0.34 ? 'boss3' : h[15] < 0.67 ? 'boss2' : 'boss'
    this.want = n; if (!this.parts || this.now === n) return; const a = SCENES[this.now], b = SCENES[n], first = !a, sum = x => x[0] + x[1] + x[5] + x[7], up = first || sum(b) >= sum(a), t = first ? this.ctx.currentTime : up ? this.next(1) : n === 'dead' || n === 'menu' || n === 'calm' ? this.ctx.currentTime : this.next(4)
    this.now = n
    // After the last word the band waits for it to finish, then comes back in.
    if (this.rest > this.ctx.currentTime) { this.parts.forEach((p, i) => { const g = p.gain.gain; g.cancelScheduledValues(this.ctx.currentTime); g.setTargetAtTime(0, this.ctx.currentTime, 0.07); g.setTargetAtTime(b[i], this.rest, 0.9) }); return }
    this.parts.forEach((p, i) => { p.gain.gain.cancelScheduledValues(this.ctx.currentTime); p.gain.gain.setTargetAtTime(b[i], Math.max(this.ctx.currentTime, t - 0.012), first ? 0.5 : up ? (b[i] > a[i] ? 0.010 : 0.10) : 0.45) })
  }
  /// Some moments have no sound of their own in the game: they are only numbers in the HUD that changed.
  watch(h, n) {
    const o = this.heard, f = h[19], fresh = o.t == null || h[31] < o.t - 0.5; this.hp = f & 12 ? 1 : h[0]; this.stage = h[17]
    if (fresh) { if (o.t != null && this.parts && h[31] < 1) this.band() } else if (this.ctx) {
      if (h[36] === o.counters + 1) this.play(COUNTER, 0, 0.95, 1)
      if (f & 8 && !(o.f & 8)) this.play(FALLEN, 0, 0.9, 1); if (f & 4 && !(o.f & 4)) this.play(WON, 0, 0.9, 1)
      if (h[18] > o.wave || h[17] >= 2 && h[17] <= 4 && f & 2 && (h[17] !== o.fought)) this.play(WAVE, 0, 0.8, 1)
    }
    if (f & 2) o.fought = h[17]; else if (fresh) o.fought = -1
    o.t = h[31]; o.counters = h[36]; o.f = f; o.wave = h[18]; this.rank = h[6]
    this.stand()
    // A heartbeat on every other beat, and every beat when it is nearly over.
    if (this.clock && this.hp > 0 && this.hp < 0.3 && n !== 'calm') { const every = this.hp < 0.15 ? 1 : 2, k = Math.floor(this.played() / BEAT / every); if (k !== o.beat) { o.beat = k; this.play(HEART, 0, 0.55 + (0.3 - this.hp) * 1.3, 1) } }
  }
  /// Where Vale is standing. The page publishes its state as window.LW, and the camera buffer in it carries the position; without one, the stage says which room.
  stand() {
    const F = this.cam || globalThis.LW?.r?.frame, x = F?.[32], z = F?.[34], known = x || z; this.at = known ? { x, z, look: F[16], dark: F[31] } : null
    const s = known ? (z > 30 ? STREET : x < 15 ? FOYER : HALL) : this.stage === 0 ? STREET : this.stage === 1 ? FOYER : HALL
    this.floor = known ? (POOLS.some(([a, b, c, d]) => x > a && x < c && z > b && z < d) ? WATER : z > 30 ? WET : x < 15 ? (z > 20 ? CARPET : BOARDS) : x > 45 || x > 34 && x < 44 && z < 12.4 ? BOARDS : STEP) : s === STREET ? WET : s === FOYER ? CARPET : STEP
    if (s !== this.space) { this.space = s; const t = this.ctx?.currentTime; if (t != null) this.sends.forEach((g, i) => g.gain.setTargetAtTime(i === s ? ROOM[i].send : 0, t, 0.25)) }
  }
  /// Called every frame with the speed of time. Slow motion pulls a blanket over the room and bends everything still ringing.
  time(ts, focus) {
    if (!this.ctx) return; const t = this.ctx.currentTime; if (focus == null) { this.hp = 1; this.at = null } // screens outside a fight leave it out
    // Two hundredths is hit-stop: the picture freezes for a few frames, but the sound of the hit should not.
    const k = ts < 0.05 ? this.slow : Math.min(1, ts), hurt = this.hp > 0 && this.hp < 0.3 ? (0.3 - this.hp) / 0.3 : 0, dark = this.at?.dark > 0.2, was = this.slow; this.slow = k
    const hz = Math.min(k > 0.93 ? 20000 : 700 * 14 ** k, focus ? 1700 : 20000, hurt ? 5200 - 3400 * hurt : 20000, dark ? 2400 : 20000), calm = (1 - 0.26 * (1 - k)) * (1 - 0.22 * hurt)
    if (hz !== this.hz) { this.low.frequency.setTargetAtTime(hz, t, hz < (this.hz ?? 2e4) ? 0.035 : 0.13); this.hz = hz } if (calm !== this.lull) { this.hush.gain.setTargetAtTime(calm, t, 0.06); this.lull = calm }
    // The band drops a semitone and stays in tune with itself. Anything less is just wrong notes.
    this.bend(k > 0.93 ? 1 : k < 0.5 ? DOWN : 1 - (1 - DOWN) * (0.93 - k) / 0.43, k < 0.9 ? 0.05 : 0.12); this.wet.gain.setTargetAtTime(k < 0.9 ? 1.5 : 1, t, 0.08)
    if (Math.abs(k - (this.bent ?? 1)) > 0.03) { const r = this.pitch(k) / this.pitch(this.bent ?? 1); this.bent = k; for (const v of this.voices) if (v.end - t > 0.06 && V[v.id][3]) { v.rate *= r; v.end = t + (v.end - t) / r; v.src.playbackRate.setTargetAtTime(v.rate, t, was > k ? 0.03 : 0.08) } }
  }
  pitch(k) { return 0.60 + 0.40 * k }

  // ── effects ──
  /// One sound from the game: which, where across the screen (-1..1), how loud after distance, and how fast.
  play(id, pan, gain, rate) {
    const c = this.ctx; if (!c || gain < 0.015) return
    if (id === STEP && this.floor) id = this.floor; else if (this.floor === WATER && (id === SLIDE || id === BODY && gain > 0.5)) this.play(WATER, pan, gain * 0.9, 0.8)
    const v = V[id], takes = id < KNOWN ? this.sfx[id] : this.own[id - KNOWN]; if (!v || !takes) return; const [weight, level, send, drift, most, dip, dipT, full] = v, t = c.currentTime, last = this.said[id] ||= { n: 0, t: -1 }
    // Nine pellets land in one frame. One louder thud is what that sounds like; nine copies is a phaser.
    if (t - last.t < 0.018 && last.voice) { const g = last.voice.g; if (last.sum < 1.35) { last.sum += 0.10; g.gain.setTargetAtTime(last.voice.level * last.sum, t, 0.002) } return }
    // Room for one more? The least important, oldest voice gives way; a scuff never displaces a gunshot.
    const live = this.voices = this.voices.filter(x => x.end > t), same = live.filter(x => x.id === id); if (same.length >= most) this.drop(same[0], t)
    if (this.voices.length >= MAX) { const worst = this.voices.reduce((a, b) => b.weight < a.weight || b.weight === a.weight && b.end < a.end ? b : a); if (worst.weight > weight) return; this.drop(worst, t) }
    const n = last.n++, [a, b, d] = vary(id, n), own = weight === HARD && id < 6 && gain > 0.6
    const take = id === RANK ? Math.max(0, Math.min(3, (this.rank ?? 1) - 1 + (this.heard.t != null ? 1 : 0))) : (n + (a * (takes.length - 1) | 0) * (n % takes.length === 0 ? 1 : 0)) % takes.length
    // Anything tuned to the score plays at its own pitch or a fourth away. The rest drifts a little further each time than the game asks.
    const tuned = drift === 0, speed = Math.max(0.2, id === UI ? rate : tuned ? (id === RANK || rate > 0.9 && rate < 1.1 ? 1 : rate < 1 ? FOURTH : 1 / FOURTH) * (this.clock?.to ?? 1) : rate * (1 + drift * (a * 2 - 1)) * this.pitch(this.slow))
    // How far away? The pan gives it sideways; for loud things, so does how much the game turned them down.
    const nominal = full && id < 6 && !own ? 0.55 : full, far = Math.max(Math.abs(pan) * 11, nominal > gain ? Math.sqrt((nominal / gain - 1) / 0.006) : 0), wall = this.at && id !== UI && (this.at.x < 15) !== (this.at.look + pan * 11 < 15) && Math.abs(this.at.look + pan * 11 - 15) > 0.8 && Math.abs(this.at.look - this.at.x) < 6 && Math.abs(this.at.z - 25) > 3
    const src = c.createBufferSource(), g = c.createGain(), f = c.createBiquadFilter(), p = c.createStereoPanner(), room = ROOM[this.space], loud = Math.min(1.2, gain) * level * (0.94 + 0.12 * b) * (wall ? 0.55 : 1)
    f.type = 'lowpass'; f.Q.value = 0.4; f.frequency.value = Math.min(20000, (far > 3.5 ? 19000 * Math.exp(-(far - 3.5) * 0.15) : 20000) * (0.90 + 0.10 * d), wall ? 1100 : 20000)
    src.buffer = takes[take]; src.playbackRate.value = speed; g.gain.value = loud; p.pan.value = Math.sign(pan) * Math.min(1, Math.abs(pan) ** 1.15) * room.wide; src.connect(f).connect(g).connect(p).connect(this.fx)
    // Further off means more room and less of the thing itself.
    if (send) { const w = c.createGain(); w.gain.value = send * (1 + far * 0.07); g.connect(w); this.sends.forEach(x => w.connect(x)) }
    // Fanfares wait for the next sixteenth, a tenth of a second at most, and arrive as part of the tune.
    const when = id === RANK || id === WAVE || id === WON ? this.next(0.25) : weight === HARD || id === UI ? t : t + d * 0.004; if (id === WON || id === FALLEN) this.rest = when + (id === WON ? 3.6 : 2.4)
    src.start(when); const voice = { id, src, g, weight, rate: speed, level: loud, end: when + takes[take].duration / speed }; this.voices.push(voice); Object.assign(last, { t, voice, sum: 1 })
    src.onended = () => { p.disconnect(); g.disconnect() }
    if (dip && gain > 0.3) this.dip(dip * Math.min(1, gain), dipT)
    return voice
  }
  drop(v, t) { v.g.gain.setTargetAtTime(0, t, 0.006); try { v.src.stop(t + 0.05) } catch {} v.end = 0; this.voices = this.voices.filter(x => x !== v) }
  /// Big hits make their own room: the music steps back at once and eases in again.
  dip(depth, secs) { const t = this.ctx.currentTime, k = this.dipped; if (k && t < k.until && depth < k.depth) return; const g = this.duck.gain; g.cancelScheduledValues(t); g.setTargetAtTime(1 - depth, t, NOW); g.setTargetAtTime(1, t + 0.03 + secs * 0.35, secs * 0.6); this.dipped = { depth, until: t + 0.03 + secs * 0.35 } }
  ui(up) { this.play(UI, 0, 0.35, up ? 1.25 : 1) }
  /// Where we are in the beat (1 on it, falling to 0) and how loud the music is: the lights in the club follow these.
  beat() {
    if (!this.parts || this.ctx.state !== 'running') return [Math.exp(-((performance.now() / 1000 / BEAT) % 1) * 3.5), 0.3]
    const b = Math.max(0, this.played() / BEAT) % 1, a = this.buf ||= new Uint8Array(128); this.an.getByteFrequencyData(a); let s = 0; for (let i = 0; i < 40; i++) s += a[i]; return [Math.exp(-b * 3.5), s / 10200]
  }
  pause(p) { this.held = !!p; if (this.ctx) p ? this.ctx.suspend() : this.wake() }
}
// What Chrome's compressors do to a quiet sound at these settings, undone.
const GLUE = 0.7676, LIMIT = 0.9327
// The reflecting pools, as laid out in game/worlds/velvet.blood: x, z to x, z.
const POOLS = [[23.3, 13.3, 38.7, 14.8], [23.3, 25.2, 38.7, 26.7], [23.3, 14.8, 24.8, 25.2], [37.2, 14.8, 38.7, 25.2], [46.4, 11.4, 50, 17], [46.4, 23, 50, 29.4]]
/// Which arrangement the moment calls for. Also remembers the numbers, for `scene` to look through.
export const sceneFor = (h, flags) => { HUD = h; const st = h[17], m = h[6]; if (flags & 8) return 'dead'; if (flags & 4) return 'done'; if (st === 5 && h[15] >= 0) return 'boss'; if (st === 0) return flags & 2 && h[20] > 0 && m > 1 ? 'fight' : 'street'; if (!(flags & 2)) return 'calm'; return m >= 3 ? 'peak' : m >= 2 ? 'hot' : 'fight' }
/// Play a list of frames through the desk without speakers: [{ snd, hud, cam?, scene?, cut? }], `fps` of them a second. A `cut` is a jump
/// to another fight. `steady` keeps the band on the clock through slow motion. Resolves with the sound and the most voices that ever overlapped.
export async function bounce(base, frames, fps, secs, steady = false) {
  const a = new Audio(base), c = new OfflineAudioContext(2, Math.ceil(secs * SR), SR); let voices = 0; a.steady = steady; a.render(); await a.loaded; if (!a.ms) throw new Error('audio.wasm did not render'); a.open(c)
  const step = f => { a.cam = f.cam; if (f.cut) a.heard = {}; for (let i = 0; i + 3 < f.snd.length; i += 4) a.play(f.snd[i], f.snd[i + 1], f.snd[i + 2], f.snd[i + 3]); const n = sceneFor(f.hud, f.hud[19]); a.scene(f.scene || n); a.time(f.hud[22], f.hud[19] & 1); voices = Math.max(voices, a.voices.length) }
  frames.forEach((f, i) => { if (!f) return; if (i) c.suspend(i / fps).then(() => { step(f); c.resume() }); else step(f) }); return { audio: await c.startRendering(), voices }
}
