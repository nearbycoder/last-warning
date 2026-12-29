// Measures everything dist/audio.wasm can play. Nobody can hear a number, but a number can catch a click, a hum or a buried gunshot.
// node tools/audio-check.mjs [--wasm FILE] [--wav DIR] [--json FILE] [--quiet]      effects, stems, sections and the layered score
// BASE=http://localhost:4173 node tools/audio-check.mjs --mix [--wav DIR]           a bot's fight through the real mixer in headless Chrome
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import * as host from '../web/js/audio.js'
const SR = 44100, db = x => 20 * Math.log10(Math.max(x, 1e-9)), pow = x => 10 * Math.log10(Math.max(x, 1e-18)), undb = x => 10 ** (x / 20)

// ── measuring ──
/// ITU-R BS.1770 K weighting: a head-shaped shelf, then a high-pass.
export function weigh(x) {
  const biquad = (x, b0, b1, b2, a1, a2) => { const y = new Float32Array(x.length); let p = 0, q = 0, r = 0, s = 0; for (let i = 0; i < x.length; i++) { const v = b0 * x[i] + b1 * p + b2 * q - a1 * r - a2 * s; q = p; p = x[i]; s = r; r = v; y[i] = v } return y }
  let K = Math.tan(Math.PI * 1681.974450955533 / SR), Q = 0.7071752369554196, V = 10 ** (3.999843853973347 / 20), W = V ** 0.4996667741545416, d = 1 + K / Q + K * K
  const y = biquad(x, (V + W * K / Q + K * K) / d, 2 * (K * K - V) / d, (V - W * K / Q + K * K) / d, 2 * (K * K - 1) / d, (1 - K / Q + K * K) / d)
  K = Math.tan(Math.PI * 38.13547087602444 / SR); Q = 0.5003270373238773; d = 1 + K / Q + K * K
  return biquad(y, 1, -2, 1, 2 * (K * K - 1) / d, (1 - K / Q + K * K) / d)
}
/// Mean square of every window, all channels summed.
function windows(chans, size, hop) { const o = [], n = chans[0].length; for (let s = 0; s + size <= n || !o.length; s += hop) { let e = 0; for (const c of chans) for (let i = s; i < Math.min(n, s + size); i++) e += c[i] * c[i]; o.push(e / size) } return o }
/// Gated programme loudness, in LUFS. A loop is measured as it plays: round and round.
export function loudness(chans) { const w = windows(chans.map(weigh), 0.4 * SR | 0, 0.1 * SR | 0), L = e => -0.691 + pow(e), mean = a => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length), a = w.filter(e => L(e) > -70), g = L(mean(a)) - 10; return L(mean(a.filter(e => L(e) > g))) }
/// The loudest moment of the given length, in the same units.
/// The same moment on a phone or a laptop, which plays nothing under about 300 Hz.
const small = x => { const k = Math.exp(-2 * Math.PI * 300 / SR); for (let n = 0; n < 2; n++) { let p = 0, y = 0; x = x.map(v => { y = k * (y + v - p); p = v; return y }) } return x }
export const moment = (chans, secs) => -0.691 + pow(Math.max(...windows(chans.map(weigh), secs * SR | 0, Math.max(1, secs * SR / 4 | 0))))
/// Peak between the samples: four times oversampled around anything loud.
const SINC = [1, 2, 3].map(k => Array.from({ length: 24 }, (_, i) => { const t = i - 11 - k / 4; return Math.sin(Math.PI * t) / (Math.PI * t) * (0.5 + 0.5 * Math.cos(Math.PI * t / 12.5)) }))
export function peaks(x) { let p = 0; for (const v of x) p = Math.max(p, Math.abs(v)); let t = p; for (let i = 0; i < x.length; i++) if (Math.abs(x[i]) > p * 0.7) for (const s of SINC) { let v = 0; for (let k = 0; k < 24; k++) v += (x[i + k - 11] || 0) * s[k]; t = Math.max(t, Math.abs(v)) } return [p, t] }
const TURN = {}
function fft(re, im) {
  const n = re.length, w = TURN[n] ||= Float64Array.from({ length: n }, (_, k) => k & 1 ? -Math.sin(Math.PI * (k - 1) / n) : Math.cos(Math.PI * k / n))
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t } }
  for (let l = 2; l <= n; l <<= 1) { const h = l >> 1, d = n / l * 2; for (let k = 0; k < h; k++) { const c = w[k * d], s = w[k * d + 1]; for (let i = k; i < n; i += l) { const j = i + h, x = re[j] * c - im[j] * s, y = re[j] * s + im[j] * c; re[j] = re[i] - x; im[j] = im[i] - y; re[i] += x; im[i] += y } } }
}
/// Power spectrum averaged over the whole sound. Long ones are sampled rather than read in full.
export function spectrum(x, N = 4096) { const p = new Float64Array(N / 2), hop = Math.max(N / 2, x.length / 160 | 0), re = new Float64Array(N), im = new Float64Array(N); for (let s = 0; s < Math.max(1, x.length - N / 2); s += hop) { im.fill(0); for (let i = 0; i < N; i++) re[i] = (x[s + i] || 0) * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / N)); fft(re, im); for (let i = 1; i < N / 2; i++) p[i] += re[i] ** 2 + im[i] ** 2 } return p }
const EDGE = [20, 60, 200, 800, 3000, 8000, 19000, 22050], BAND = ['sub', 'low', 'body', 'mid', 'high', 'air', 'top']
function shape(x) { const p = spectrum(x), hz = SR / 2 / p.length; let all = 1e-18, c = 0; const b = EDGE.slice(1).map(() => 0); p.forEach((v, i) => { const f = i * hz; all += v; c += v * f; const k = EDGE.findIndex((e, j) => f >= e && f < EDGE[j + 1]); if (k >= 0) b[k] += v }); return { centre: c / all, bands: b.map(v => pow(v / all)) } }
const lowpass = (x, hz) => { const k = 1 - Math.exp(-2 * Math.PI * hz / SR), n = x.length, y = new Float32Array(n); let a = 0, b = 0, c = 0, d = 0; for (let j = -SR; j < n; j++) { const v = x[j < 0 ? (j + n * 4) % n : j]; a += (v - a) * k; b += (a - b) * k; c += (b - c) * k; d += (c - d) * k; if (j >= 0) y[j] = d } return y }
export function together(l, r) { let a = 1e-18, b = 1e-18, c = 0; for (let i = 0; i < l.length; i++) { a += l[i] * l[i]; b += r[i] * r[i]; c += l[i] * r[i] } return c / Math.sqrt(a * b) }
const mean = x => { let s = 0; for (const v of x) s += v; return s / x.length }, rms = (...c) => { let s = 0; for (const x of c) for (const v of x) s += v * v; return Math.sqrt(s / c[0].length / c.length) }
/// Runs of identical samples near the top mean something was cut off flat.
const flat = x => { let n = 0, run = 0; for (let i = 1; i < x.length; i++) { run = x[i] === x[i - 1] && Math.abs(x[i]) > 0.5 ? run + 1 : 0; if (run === 3) n++ } return n }
/// How far the join jumps, against the biggest jumps and bends the music makes anyway. Above 1 is a click.
export function seam(a, b = a) { const n = a.length, k = (n - 2) / 7 | 0, d = new Float32Array(k), e = new Float32Array(k), top = l => l.sort()[k * 0.9995 | 0] + 1e-5; for (let i = 0; i < k; i++) { const j = 2 + i * 7; d[i] = Math.abs(a[j] - a[j - 1]); e[i] = Math.abs(a[j] - 2 * a[j - 1] + a[j - 2]) } const jump = top(d), bend = top(e); return Math.max(Math.abs(b[0] - a[n - 1]) / jump, Math.abs(b[0] - 2 * a[n - 1] + a[n - 2]) / bend, Math.abs(b[1] - 2 * b[0] + a[n - 1]) / bend) }

export function wav(file, ...c) { const n = c[0].length, k = c.length, b = Buffer.alloc(44 + n * k * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + n * k * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(k, 22); b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * k * 2, 28); b.writeUInt16LE(k * 2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * k * 2, 40); for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) b.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(c[j][i] * 32767))), 44 + (i * k + j) * 2); writeFileSync(file, b) }

// ── rendering ──
export async function load(file) {
  const e = (await WebAssembly.instantiate(readFileSync(file), {})).instance.exports; e.__wasm_call_ctors?.()
  const n = e.syn_len(), p = e.blood_alloc(n * 8 + 64, 16) >>> 0, copy = (k, at = 0) => new Float32Array(e.memory.buffer, p + at * 4, k).slice()
  return { e, n, count: e.syn_bank?.() ?? e.syn_root(), takes: id => e.syn_takes?.(id) ?? 1, sfx: (id, take = 0) => copy(e.syn_take ? e.syn_take(id, take, p, n * 2) : e.syn_sfx(id, p, n * 2)), stems: e.syn_stems?.() ?? 7, stem: id => { const k = e.syn_stem(id, p, n * 2); return [copy(k), copy(k, k)] }, rooms: e.syn_rooms?.() ?? 0, room: id => { const k = e.syn_room(id, p, n * 2); return [copy(k), copy(k, k)] } }
}
export const layer = (stems, gains) => { const n = Math.max(...stems.map(s => s[0].length)); return [0, 1].map(c => { const o = new Float32Array(n); stems.forEach((s, k) => { const g = gains[k] || 0; if (g) for (let i = 0; i < n; i++) o[i] += s[c][i % s[c].length] * g }); return o }) }

export const SOUND = 'Kite,Magistrate,Hornet,Verdict,Lancer,Halo,dry,reload,punch,kick,swish,bone,clang,glass,pane,wood,stone,body,step marble,dodge,slide,pickup,focus in,focus out,perfect,rank,tell,tell heavy,blast,hurt,finish,spark,whiz,chandelier,power,casing,blade,ui,step wet,step carpet,step wood,step water,counter,heart,fallen,won,wave'.split(',')
export const STEM = ['pulse', 'perc', 'bass', 'arp', 'pad', 'lead', 'street', 'boss']

async function bank() {
  const arg = k => { const i = process.argv.indexOf(k); return i < 0 ? null : process.argv[i + 1] }, dir = arg('--wav'), quiet = process.argv.includes('--quiet'), say = quiet ? () => {} : console.log
  const s = await load(arg('--wasm') || new URL('../dist/audio.wasm', import.meta.url)), bad = [], out = { sfx: [], stems: [], scenes: {} }, must = (ok, why) => { if (!ok) bad.push(why) }, f = (v, w = 6, d = 1) => v.toFixed(d).padStart(w)
  if (dir) mkdirSync(dir, { recursive: true })
  const cpu = () => process.cpuUsage().user / 1000, t0 = cpu(), all = Array.from({ length: s.count }, (_, id) => Array.from({ length: s.takes(id) }, (_, t) => s.sfx(id, t))), t1 = cpu(), stems = Array.from({ length: s.stems }, (_, i) => s.stem(i)), t2 = cpu()
  // Effects. Peaks are between samples; "punch" is the loudest 30 ms and "loud" the loudest 400 ms, both K weighted; "small" is punch without the bottom.
  say(`${'effect'.padEnd(16)}${'secs'.padStart(5)}${'peak'.padStart(7)}${'rms'.padStart(7)}${'punch'.padStart(7)}${'small'.padStart(7)}${'loud'.padStart(7)}${'crest'.padStart(6)}${'centre'.padStart(7)}  ${BAND.map(b => b.padStart(5)).join('')}   dc      start   end`)
  all.forEach((takes, id) => takes.forEach((x, t) => {
    const name = (SOUND[id] || 'effect ' + id) + (t ? ' ' + 'abcdefgh'[t] : ''), [p, tp] = peaks(x), r = rms(x), sh = shape(x), dc = mean(x), end = Math.max(...x.slice(-24).map(Math.abs)), row = { id, take: t, name, secs: x.length / SR, peak: db(tp), rms: db(r), punch: moment([x], 0.03), small: moment([small(x)], 0.03), loud: moment([x], 0.4), crest: db(p / r), centre: sh.centre, bands: sh.bands, dc, start: Math.abs(x[0]), end }
    out.sfx.push(row); if (dir) wav(`${dir}/sfx-${String(id).padStart(2, '0')}${t ? 'abcdefgh'[t] : ''}-${(SOUND[id] || 'x').replace(/ /g, '-')}.wav`, x)
    must(tp <= undb(-1) + 1e-4, `${name}: peak ${f(db(tp), 0, 2)} dBFS is over -1`); must(tp > undb(-24), `${name}: silent`); must(Math.abs(dc) < 0.001, `${name}: DC ${dc.toFixed(5)}`); must(row.start < 0.01, `${name}: starts with a click, ${row.start.toFixed(4)}`); must(end < 0.002, `${name}: cut off at the end, ${end.toFixed(4)}`)
    must(!flat(x), `${name}: ${flat(x)} clipped runs`); must(sh.bands[6] < -14, `${name}: ${f(sh.bands[6], 0)} dB above 19 kHz`); must(x.every(Number.isFinite), `${name}: not a number`)
    if (!t || t === 1) say(`${name.padEnd(16)}${f(row.secs, 5, 2)}${f(row.peak, 7)}${f(row.rms, 7)}${f(row.punch, 7)}${f(row.small, 7)}${f(row.loud, 7)}${f(row.crest)}${f(sh.centre, 7, 0)}  ${sh.bands.map(v => f(Math.max(v, -99), 5, 0)).join('')}   ${dc.toFixed(5).padStart(8)} ${row.start.toFixed(3)} ${end.toFixed(4)}`)
  }))
  say(`\n${'stem'.padEnd(10)}${'bars'.padStart(5)}${'LUFS'.padStart(7)}${'peak'.padStart(7)}${'crest'.padStart(6)}${'centre'.padStart(7)}  ${BAND.map(b => b.padStart(5)).join('')}   seam  width  bass`)
  stems.forEach(([l, r], i) => {
    const name = STEM[i] || 'stem ' + i, mid = l.map((v, k) => (v + r[k]) / 2), sh = shape(mid), tp = Math.max(peaks(l)[1], peaks(r)[1]), L = loudness([l, r]), sm = Math.max(seam(l), seam(r)), cor = together(l, r), ll = lowpass(l, 80), lr = lowpass(r, 80), low = together(ll, lr), deep = db(rms(ll, lr) / rms(l, r)), dc = Math.max(Math.abs(mean(l)), Math.abs(mean(r)))
    out.stems.push({ name, bars: l.length / SR * 126 / 240, lufs: L, peak: db(tp), centre: sh.centre, bands: sh.bands, seam: sm, cor, low, dc }); if (dir) wav(`${dir}/stem-${i}-${name}.wav`, l.map(v => v * 0.8), r.map(v => v * 0.8))
    must(sm < 1, `${name}: the loop clicks, ${f(sm, 0, 2)}`); must(cor > 0, `${name}: left and right cancel, ${f(cor, 0, 2)}`); must(low > 0.9 || deep < -20, `${name}: bass is not mono, ${f(low, 0, 2)}`); must(dc < 0.001, `${name}: DC ${dc.toFixed(5)}`); must(Math.abs(l.length * 126 / SR / 240 % 1) < 1e-3 || l.length * 126 / SR / 240 % 1 > 0.999, `${name}: not a whole number of bars`); must(sh.bands[6] < -14, `${name}: ${f(sh.bands[6], 0)} dB above 19 kHz`)
    say(`${name.padEnd(10)}${f(l.length / SR * 126 / 240, 5, 0)}${f(L, 7)}${f(db(tp), 7)}${f(db(tp / rms(l, r)))}${f(sh.centre, 7, 0)}  ${sh.bands.map(v => f(Math.max(v, -99), 5, 0)).join('')}  ${f(sm, 5, 2)}  ${f(cor, 5, 2)} ${f(low, 5, 2)}`)
  })
  // The score as the mixer layers it, at the default volumes and before the compressor. Guns are measured against it.
  if (host.SCENES) {
    say(`\n${'scene'.padEnd(10)}${'LUFS'.padStart(7)}${'peak'.padStart(7)}  ${BAND.map(b => b.padStart(5)).join('')}`); const { SCENES, MUSIC, GAIN } = host
    for (const [name, g] of Object.entries(SCENES)) { const m = layer(stems, g.map(v => v * MUSIC)), L = loudness(m), tp = Math.max(...m.map(c => peaks(c)[1])), sh = shape(m[0].map((v, i) => (v + m[1][i]) / 2)); out.scenes[name] = { lufs: L, peak: db(tp), bands: sh.bands }; if (dir) wav(`${dir}/scene-${name}.wav`, ...m); say(`${name.padEnd(10)}${f(L, 7)}${f(db(tp), 7)}  ${sh.bands.map(v => f(Math.max(v, -99), 5, 0)).join('')}`); must(tp < 1, `${name}: the layers clip, ${f(db(tp), 0)} dBFS`) }
    for (const n of ['peak', 'boss3']) if (out.scenes[n]) must(Math.abs(out.scenes[n].lufs + 16) <= 1.5, `${n}: ${f(out.scenes[n].lufs, 0)} LUFS, wanted about -16`)
    const bed = out.scenes.peak.lufs; out.guns = out.sfx.filter(x => x.id < 6 && !x.take).map(x => ({ name: x.name, over: x.punch + db(0.95 * GAIN[x.id]) - bed })); say('\nguns over the music at full intensity, before ducking (dB): ' + out.guns.map(g => `${g.name} ${f(g.over, 0)}`).join(', ')); for (const g of out.guns) must(g.over >= 6, `${g.name}: only ${f(g.over, 0)} dB over the music`)
  }
  for (let i = 0; i < s.rooms; i++) { const [l, r] = s.room(i), c = together(l, r); must(Math.abs(c) < 0.5, `room ${i}: not wide, ${f(c, 0, 2)}`); if (dir) wav(`${dir}/room-${i}.wav`, l, r); say(`room ${i}: ${f(l.length / SR, 0, 2)} s, energy ${f(pow(l.reduce((a, v) => a + v * v, 0)), 0)} dB, correlation ${f(c, 0, 2)}`) }
  out.ms = { effects: t1 - t0, stems: t2 - t1 }; must(t2 - t0 < 3000 * (process.env.CI ? 2 : 1), `took ${(t2 - t0) | 0} ms of processor time to render`)
  if (arg('--json')) writeFileSync(arg('--json'), JSON.stringify(out))
  if (bad.length) console.log('\n' + bad.map(b => 'FAIL  ' + b).join('\n'))
  console.log(`${bad.length ? bad.length + ' problems' : 'all good'}: ${out.sfx.length} effects (${s.count} ids) in ${(t1 - t0) | 0} ms, ${s.stems} stems in ${(t2 - t1) | 0} ms`); return bad.length
}
// ── the real thing ──
/// A bot fights in headless Chrome; every sound it causes goes through the page's own mixer, four times: all of it, music alone, effects alone, and all of it with every slider up.
async function mix() {
  const { browser } = await import('./cdp.mjs'), arg = k => { const i = process.argv.indexOf(k); return i < 0 ? null : process.argv[i + 1] }, dir = arg('--wav'), bad = [], must = (ok, why) => { if (!ok) bad.push(why) }, f = (v, d = 1) => v.toFixed(d)
  const b = await browser({ w: 400, h: 300, url: (process.env.BASE || 'http://localhost:4173') + '/js/audio.js' }), [seed, mode, stage, from, secs] = (arg('--fight') || '1,0,0,26,24').split(',').map(Number); await b.sleep(500); if (dir) mkdirSync(dir, { recursive: true })
  const info = await b.ev(`(async () => {
    const [{ bounce, Audio }, { loadSim }, { settings }] = await Promise.all([import('/js/audio.js'), import('/js/sim.js'), import('/js/store.js')]), sim = await loadSim('/game.wasm'), frames = []
    sim.open({ seed: ${seed}, mode: ${mode}, level: 1, cinema: true, hz: 120, stage: ${stage}, bot: true }); for (let i = 0; i < ${from} * 120; i++) { sim.tick({ mx: 0, my: 0, ax: 0, ay: 0, b: 0 }, 0, 0.5); if (i % 2) { sim.frame(); sim.read('sounds'); sim.read('events') } }
    for (let i = 0; i < ${secs} * 60; i++) { for (let k = 0; k < 2; k++) sim.tick({ mx: 0, my: 0, ax: 0, ay: 0, b: 0 }, 0, 0.5); sim.view({ aspect: 16 / 9, shake: 1, mode: 0, x: 0, y: 0, z: 0, yaw: 0, pitch: 0, fov: 0.7 }); const s = sim.frame(); frames.push({ snd: Array.from(sim.read('sounds')), hud: Array.from(s.hud), cam: Array.from(s.cam.subarray(0, 64)) }); sim.read('events') }
    const a = new Audio('/'); a.render(); await a.loaded; window.MIX = {}; const was = { ...settings }, t = []
    for (const [n, o] of [['all', {}], ['music', { sfx: 0 }], ['effects', { music: 0 }], ['loud', { master: 1, music: 1, sfx: 1 }]]) { Object.assign(settings, { master: 0.8, music: 0.7, sfx: 0.9 }, o); const t0 = performance.now(); MIX[n] = await bounce('/', frames, 60, ${secs}); t.push(performance.now() - t0) } Object.assign(settings, was)
    return { ms: a.ms, voices: MIX.all.voices, plays: frames.reduce((s, f) => s + f.snd.length / 4, 0), shots: frames.flatMap((f, i) => { for (let k = 0; k < f.snd.length; k += 4) if (f.snd[k] < 6 && f.snd[k + 2] > 0.6) return [i / 60]; return [] }), slow: frames.map(f => f.hud[22]), scenes: frames.map(f => f.hud[23]), t } })()`)
  const get = async n => { const s = await b.ev(`(() => { const a = MIX['${n}'].audio, o = new Int16Array(a.length * 2), l = a.getChannelData(0), r = a.getChannelData(1); for (let i = 0; i < a.length; i++) { o[i * 2] = l[i] * 32767; o[i * 2 + 1] = r[i] * 32767 } const u = new Uint8Array(o.buffer); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s) })()`), q = Buffer.from(s, 'base64'), v = new Int16Array(q.buffer, q.byteOffset, q.length / 2), n2 = v.length / 2, l = new Float32Array(n2), r = new Float32Array(n2); for (let i = 0; i < n2; i++) { l[i] = v[i * 2] / 32767; r[i] = v[i * 2 + 1] / 32767 } if (dir) wav(`${dir}/mix-${n}.wav`, l, r); return [l, r] }
  const all = await get('all'), music = await get('music'), fx = await get('effects'), loud = await get('loud'); b.close()
  const L = loudness(all), tp = db(Math.max(...all.map(c => peaks(c)[1]))), width = together(...all), dc = Math.max(...all.map(c => Math.abs(mean(c)))), M = loudness(music), clip = all.reduce((s, c) => s + flat(c), 0)
  // Each of Vale's shots: the 30 ms after it, with everything playing, against the music in the 400 ms before it.
  const cut = (c, t, d) => c.map(x => weigh(x.subarray(Math.max(0, t * SR | 0), (t + d) * SR | 0))), level = c => -0.691 + pow(rms(...c) ** 2 * 2), over = info.shots.filter(t => t > 1.5).map(t => level(cut(all, t + 0.012, 0.04)) - level(cut(music, t - 0.4, 0.4))).sort((x, y) => x - y)
  console.log(`seed ${seed}, ${secs} s from ${from}: ${info.plays} sounds, ${info.voices} voices at most, worker ${info.ms | 0} ms, bounced in ${info.t.map(v => v | 0).join('/')} ms\nmix ${f(L)} LUFS, true peak ${f(tp)} dBFS, crest ${f(tp - db(rms(...all)))} dB, correlation ${f(width, 2)}, DC ${dc.toFixed(5)}; music alone ${f(M)} LUFS, effects alone ${f(loudness(fx))} LUFS\n${over.length} of Vale's shots stand over the music by ${over.length ? `${f(over[0])} to ${f(over.at(-1))} dB, middle ${f(over[over.length >> 1])}` : 'nothing, there were none'}`)
  const top = db(Math.max(...loud.map(c => peaks(c)[1]))); console.log(`every slider up: ${f(loudness(loud))} LUFS, true peak ${f(top)} dBFS`); must(top <= 0, `true peak ${f(top)} dBFS with every slider up`); must(!clip, `${clip} clipped runs`); must(dc < 0.001, `DC ${dc.toFixed(5)}`); must(info.voices <= 40, `${info.voices} voices`); must(!over.length || over[over.length >> 1] >= 6, `the middle shot is only ${f(over[over.length >> 1] ?? 0)} dB over the music`); must(L > -20 && L < -9, `${f(L)} LUFS`); must(info.ms < 3000 * (process.env.CI ? 2 : 1), `the worker took ${info.ms | 0} ms`); must(!b.logs.length, 'console: ' + b.logs.slice(0, 3).join(' | '))
  if (bad.length) console.log('\n' + bad.map(b => 'FAIL  ' + b).join('\n')); console.log(bad.length ? bad.length + ' problems' : 'all good'); setTimeout(() => process.exit(bad.length ? 1 : 0), 600)
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) { if (process.argv.includes('--mix')) await mix(); else process.exit(await bank() ? 1 : 0) }
