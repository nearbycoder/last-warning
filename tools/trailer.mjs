// Cuts the trailer from the game itself: every shot is a run and a moment in it, rendered frame by frame, with the
// sound mixed from the same simulation events. node tools/trailer.mjs OUTDIR [--fast] [--shots 3,7]
import { mkdirSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { browser } from './cdp.mjs'
import { rig } from './rig.mjs'
const out = process.argv[2] || 'dist/media', fast = process.argv.includes('--fast'), FPS = fast ? 15 : 60, W = fast ? 960 : 1920, H = fast ? 540 : 1080, BEAT = 60 / 126, SR = 44100
// ── the cut ──
// A shot starts at second `t` of a run, or `lead` beats before the first time `on` is scored after `from` seconds, in the
// first of `seeds` where that happens. Either way the blow lands on the beat, and a change to the game moves the shot
// instead of spoiling it. `view` is a Director camera (`mode`), `pair` (side-on to the fight) or `front` (facing Vale).
const SHOTS = [
  { beats: 4, seeds: [1], mode: 0, stage: 0, t: 0.15, view: { mode: 1 } },
  { beats: 2, card: 'One nightclub' },
  { beats: 4, seeds: [6, 5, 1], mode: 0, stage: 0, from: 3, on: 'Last one standing', lead: 1, view: { pair: { tight: 0.9, high: 1.2 } } },
  { beats: 4, seeds: [6, 8, 7], mode: 0, stage: 0, from: 10, on: 'Dive shot', lead: 2, view: { pair: { tight: 1.1, high: 1.1 } } },
  { beats: 2, card: 'One long fight' },
  { beats: 4, seeds: [9, 4, 2], mode: 4, stage: 7, from: 36, on: 'Perfect dodge', lead: 1, view: { pair: { tight: 1, high: 1.1 } } },
  { beats: 3, seeds: [6, 2, 5], mode: 4, stage: 7, from: 46.5, on: 'Finisher', lead: 1, view: { pair: { tight: 0.95, high: 0.9 } }, poster: true },
  { beats: 3, seeds: [4, 2, 10], mode: 4, stage: 7, from: 36.5, on: 'Kick', lead: 1, view: { pair: { tight: 1, high: 1.2 } } },
  { beats: 2, card: 'Never the same move twice' },
  { beats: 2, seeds: [6, 9, 12], mode: 4, stage: 7, from: 28, on: 'Flying knee', lead: 1, view: { pair: { tight: 0.95, high: 0.95 } } },
  { beats: 2, seeds: [3, 2], mode: 4, stage: 7, from: 26, on: 'Dive shot', lead: 1, view: { pair: { tight: 1, high: 1 } } },
  { beats: 2, seeds: [11, 1], mode: 4, stage: 7, from: 46, on: 'Sweep', lead: 1, view: { pair: { tight: 1, high: 0.8 } } },
  { beats: 2, seeds: [4, 11, 6], mode: 4, stage: 7, from: 34, on: 'Counter', lead: 1, view: { pair: { tight: 0.95, high: 1.1 } } },
  { beats: 4, seeds: [7, 3], mode: 4, stage: 7, from: 43, on: 'Bowled over', lead: 2, view: { pair: { tight: 1.2, high: 1.2 } } },
  { beats: 2, card: 'Your host', red: true },
  { beats: 4, seeds: [1], mode: 0, stage: 5, t: 7.2, view: { mode: 1 } },
  { beats: 4, seeds: [5, 6, 1], mode: 0, stage: 0, from: 56, on: 'Counter', lead: 2, view: { pair: { tight: 1, high: 1.1 } } },
  { beats: 4, seeds: [9], mode: 4, stage: 7, t: 43.5, view: { front: { d: 3.4, angle: 0.35, high: 0.95, aside: 0.08 } } },
  { beats: 8, seeds: [5], mode: 4, stage: 7, t: 41.9, view: { front: { d: 3.6, angle: -0.35, high: 0.9, aside: 0.12 } }, title: true },
]
mkdirSync(out, { recursive: true }); const tmp = `${out}/.frames`; mkdirSync(tmp, { recursive: true })
let at = 0; const plan = SHOTS.map((s, i) => { const n = Math.round((at + s.beats * BEAT) * FPS) - Math.round(at * FPS), p = { ...s, i, first: Math.round(at * FPS), n }; at += s.beats * BEAT; return p })
const total = Math.round(at * FPS), log = [], picks = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1].split(',').map(Number) : null, queue = plan.filter(s => !picks || picks.includes(s.i))
await Promise.all([0, 1].map(async () => {
  const b = await browser({ w: W, h: H, url: `${process.env.BASE || 'http://localhost:4173'}/lab/?q=low` }); await b.until('window.READY'); await b.ev(`(${rig})(${W}, ${H}, '${fast ? 'high' : 'ultra'}')`)
  await b.ev(`(async () => {
    await new FontFace('Bodoni', 'url(../fonts/bodoni-moda-italic.woff2)', { style: 'italic', weight: '400 900' }).load().then(f => document.fonts.add(f)); const film = new OffscreenCanvas(${W}, ${H}), g = film.getContext('2d'), h = ${H}, w = ${W}
    // Set by hand where the face leaves a hole: after the W.
    const words = (t, size, a, ink = '#f3e9dd') => { const bits = t.split(/(?<=W)/), set = () => bits.map((b, i) => g.measureText(b).width - (i < bits.length - 1 ? size * 0.1 : 0)); g.globalAlpha = a; g.fillStyle = ink; g.textBaseline = 'middle'; const font = () => { g.letterSpacing = -size * 0.035 + 'px'; g.font = 'italic 500 ' + size + 'px Bodoni' }; font(); const sum = l => l.reduce((a, b) => a + b); size *= Math.min(1, w * 0.88 / sum(set())); font(); const l = set(); let x = w / 2 - sum(l) / 2; bits.forEach((b, i) => { g.fillText(b, x, h / 2); x += l[i] }); g.globalAlpha = 1 }
    const out = async (snd, hud) => ({ jpg: await R.pack(await film.convertToBlob({ type: 'image/jpeg', quality: 0.93 })), snd, hud })
    // A card pushes in very slightly for as long as it is up.
    window.card = (t, k, red) => { g.fillStyle = red ? '#ff2438' : '#060508'; g.fillRect(0, 0, w, h); words(t, h * (0.17 + 0.008 * k), 1, red ? '#14020a' : undefined); return out([], Array(48).fill(0).with(22, 1)) }
    window.open_ = async s => { const run = { mode: s.mode, stage: s.stage }, hit = s.on && await R.cue({ ...run, seeds: s.seeds, from: s.from, until: s.from + 40, when: "did('" + s.on + "')" }), seed = hit?.seed ?? s.seeds[0], t = hit ? Math.max(0, hit.t - (s.lead ?? 1) * ${BEAT}) : s.t; run.seed = seed
      if (s.view.mode == null) { if (!hit) await D.seek({ ...run, t: t + s.n / ${FPS} / 2 }); const dead = hit ? Object.fromEntries(R.cast().map((a, i) => [i, 1])) : {}; window.cam = R.dolly(s.view.pair ? R.pair(dead, s.view.pair) : R.lens(s.view), 0.12) } else window.cam = () => s.view; await D.seek({ ...run, t }); D.sim.read('sounds'); D.sim.read('events'); window.tk = Math.round(t * 120); return { seed, t, hit: hit?.t } }
    window.shot = (ticks, k, title) => { for (let i = 0; i < ticks; i++) D.tick(tk++); const s = D.look({ shake: 1, ...cam(k, ticks / 120) }); D.draw(s, M.ALL, { grain: 0, aberration: 1 }); g.drawImage(R.c, 0, 0, w, h); if (title) { g.fillStyle = 'rgba(5,5,7,' + Math.min(0.5, title * 0.9) + ')'; g.fillRect(0, 0, w, h); words('Last Warning', h * 0.25, Math.min(1, title * 2.2)) } const snd = Array.from(D.sim.read('sounds')); D.sim.read('events'); return out(snd, Array.from(s.hud)) }
  })()`)
  for (let s; (s = queue.shift());) {
    if (!s.card) { Object.assign(s, await b.ev(`open_(${JSON.stringify(s)})`)); console.log(`${(s.first / FPS).toFixed(1).padStart(5)} s  shot ${s.i}: seed ${s.seed} at ${s.t.toFixed(1)} s${s.on ? `, ${s.on}` : ''}`) }
    for (let k = 0; k < s.n; k++) {
      const f = await b.ev(s.card ? `card(${JSON.stringify(s.card)}, ${k / s.n}, ${!!s.red})` : `shot(${120 / FPS}, ${k / s.n}, ${s.title ? Math.max(0, (k / s.n - 0.3) / 0.7) : 0})`), name = `${tmp}/${String(s.first + k).padStart(5, '0')}.jpg`; writeFileSync(name, Buffer.from(f.jpg, 'base64')); log[s.first + k] = { snd: f.snd, ts: f.hud[22], hud: f.hud, title: s.title }
      if (s.poster && k === Math.round((s.hit - s.t) * FPS)) execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', name, '-vf', 'scale=1600:-2:flags=lanczos', '-q:v', '5', `${out}/trailer.jpg`])
    }
  }
  for (const l of b.logs.filter(l => l.startsWith('warn'))) console.log(l); const bad = await b.ev('D.errors.slice(0, 3).join("\\n")'); if (bad) { console.error(bad); process.exitCode = 1 } b.close()
}))
if (picks) { console.log(`frames only, in ${tmp}`); process.exit() }
// ── sound ──
// Mixed by the game's own desk, in a page of its own. The band holds its tempo through slow motion because the cuts are on the beat, and each
// change is asked for half a beat early so that it lands on one. The last word is the cadence that closes a contract.
const END = at - 4.5 * BEAT, LATE = 0.012, len = at + 1.6, frames = log.map((f, i) => { const t = i / FPS, b = t / BEAT + 0.5; return { snd: i === Math.round(END * FPS) ? [...f.snd, 45, 0, 0.9, 1] : f.snd, hud: f.hud, cut: plan.some(s => s.first === i), scene: t >= END - 0.5 / FPS ? 'done' : b < 4 ? 'calm' : b < 14 ? 'fight' : b < 24 ? 'hot' : 'peak' } })
const desk = await browser({ w: 400, h: 300, url: `${process.env.BASE || 'http://localhost:4173'}/js/audio.js` }); await desk.sleep(500)
const [sound, peak] = await desk.ev(`import('/js/audio.js').then(async ({ bounce }) => {
  const { settings } = await import('/js/store.js'); Object.assign(settings, { master: 1, music: 0.8, sfx: 0.9 }); const { audio: a } = await bounce('/', ${JSON.stringify(frames)}, ${FPS}, ${len + LATE}, true), l = a.getChannelData(0), r = a.getChannelData(1), from = Math.round(${LATE} * a.sampleRate), n = a.length - from, o = new Int16Array(n * 2); let peak = 0, s = ''
  for (let i = 0; i < n; i++) { const k = Math.min(1, (n - i) / (a.sampleRate * 1.6)) * 32767; peak = Math.max(peak, Math.abs(l[i + from]), Math.abs(r[i + from])); o[i * 2] = l[i + from] * k; o[i * 2 + 1] = r[i + from] * k }
  const u = new Uint8Array(o.buffer); for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return [btoa(s), peak] })`); desk.close()
const body = Buffer.from(sound, 'base64'), pcm = Buffer.alloc(44 + body.length); pcm.write('RIFF', 0); pcm.writeUInt32LE(36 + body.length, 4); pcm.write('WAVEfmt ', 8); pcm.writeUInt32LE(16, 16); pcm.writeUInt16LE(1, 20); pcm.writeUInt16LE(2, 22); pcm.writeUInt32LE(SR, 24); pcm.writeUInt32LE(SR * 4, 28); pcm.writeUInt16LE(4, 32); pcm.writeUInt16LE(16, 34); pcm.write('data', 36); pcm.writeUInt32LE(body.length, 40); body.copy(pcm, 44)
writeFileSync(`${tmp}/mix.wav`, pcm)
execFileSync('ffmpeg', ['-y', '-v', 'error', '-framerate', String(FPS), '-i', `${tmp}/%05d.jpg`, '-i', `${tmp}/mix.wav`, '-vf', 'tpad=stop_mode=clone:stop_duration=1.6', '-c:v', 'libx264', '-preset', 'medium', '-crf', '27', '-maxrate', '5500k', '-bufsize', '11M', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-c:a', 'aac', '-b:a', '160k', '-shortest', `${out}/trailer.mp4`])
console.log(`${total} frames, ${at.toFixed(1)} s, peak ${peak.toFixed(2)}`); setTimeout(() => process.exit(0), 600)
