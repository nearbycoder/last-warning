// Every picture on the homepage, taken from the game itself.
//   BASE=http://localhost:4173 node tools/media.mjs [--only cast,arms,...] [--draft] [--out DIR]
// Needs a dev server on a current dist/, Chrome with WebGPU, and ffmpeg. Two browsers at most.
// Sets: hero loop og cast arms flow room angles passes last. `flow`, `passes` and `arms` also rewrite their marked parts
// of web/index.html, because the scores, the scene and the sizes come out of what was photographed.
import { execFile } from 'node:child_process'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { browser } from './cdp.mjs'
import { rig } from './rig.mjs'

// ── the shot list ─────────────────────────────────────────────────────────────────────────────────────────────
// A run is { seeds, mode, stage }: the test bot plays it the same way every time. `t` picks a second. `when` waits
// instead for something to happen (after `from` seconds, then `lag` more), and moves on to the next seed if it never
// does, so a change to the game moves a picture rather than spoiling it. In `when`: `did('Counter')` is a scored move,
// `me` is Vale, `near` the metres to the closest enemy, `dark` whether the lights are out, `flash` whether a gun is
// going off beside them, `clear()` whether nobody else standing is between them and the lens. The room runs along z: the bar is at the low end and the street door at the high one.
// Views are the Director's cameras 0 to 4, a free camera, or `pair`, which stands side-on to Vale and whoever is nearest.
const KNEE = { seeds: [6, 12, 9, 2], mode: 4, stage: 7, from: 28, when: "did('Flying knee')", lag: 0.08 }
const HERO = { ...KNEE, view: { pair: { tight: 1.05, high: 1.0, aside: 0.26 } } }
const LOOP = { seeds: [2], mode: 4, stage: 7, t: 34, seconds: 10, fps: 30, view: { mode: 4 } }
const LAST = { seeds: [5, 4, 7, 2], mode: 4, stage: 7, from: 40, when: 'dark && !flash && me.act === 0 && Math.cos(me.yaw - 0.35) > 0.9 && clear()', view: { front: { d: 3.6, angle: -0.35, high: 0.9, aside: 0.12 } } }
const CARD = { ...KNEE, seeds: [9, 6, 12], view: { pair: { tight: 0.95, high: 1.0, aside: 0.24 } } }
const ANGLES = { ...KNEE, views: { game: { mode: 0 }, tracking: { mode: 1 }, overhead: { mode: 2 }, free: { pair: { tight: 0.9 } }, orbit: { mode: 4 } } }
const PASSES = { seeds: [1], mode: 0, stage: 5, t: 8, view: { mode: 1 } }
// The bot fights tidily, so for the room Vale is driven by hand in Sandbox, with orders to break everything on this list.
const ROOM = { seed: 2, seconds: 75, breaks: ['chandelier', 'column', 'speaker', '#pane', 'table', 'statue'], view: { mode: 3, x: 42.6, y: 5.4, z: 30.6, yaw: 3.98, pitch: 0.38, fov: 0.80 } }
// Who, the run to look for them in, and the pose to wait for. `wide(a)` is metres between the feet.
const CAST = {
  vale: { kind: 0, seeds: [4], mode: 4, stage: 7, from: 1, want: 'a.act === 0 && wide(a) > 0.75', turn: 0.5 },
  enforcer: { kind: 1, seeds: [2], stage: 1, want: 'a.plan === 1 && a.arm === 1 && a.tell < 0.45', turn: 0.45 },
  runner: { kind: 2, seeds: [1], stage: 2, want: 'a.act === 0 && wide(a) > 0.8', turn: 0.4 },
  duelist: { kind: 3, seeds: [1], stage: 3, want: 'a.act === 30 && a.tell < 0.42', turn: 0.7 },
  warden: { kind: 4, seeds: [1], stage: 4, want: 'a.act === 0 && a.mt > 1 && wide(a) > 0.45', turn: 0.95 },
  maitre: { kind: 5, seeds: [1], stage: 5, want: 'a.act === 0 && a.mt > 0.3 && wide(a) > 0.6', turn: 0.4 },
}
const ARMS = ['w_kite', 'w_magistrate', 'w_hornet', 'w_verdict', 'w_lancer', 'w_halo', 'w_baton', 'w_rapier', 'w_cue', 'bottle_c'], PAINT = { bottle_c: [0.1, 0.35, 0.16, 1], w_halo: [0.35, 0.7, 1, 0.7] }
// The first of these runs busy enough for `frames` scored moves in `span` seconds, `hands` of them not gunfire and `fresh` of them not just used, is the one on the page.
const FLOW = { seeds: [6, 2, 4, 11, 9, 12], mode: 4, stage: 7, from: 16, until: 58, span: 4.4, frames: 6, floor: 110, hands: 4, fresh: 4 }, GUNS = ['Shot', 'Precision', 'Point blank', 'Slide shot', 'Dive shot', 'Double', 'Pickup', 'Through glass']

// ── plumbing ──────────────────────────────────────────────────────────────────────────────────────────────────
const arg = k => { const i = process.argv.indexOf(k); return i < 0 ? null : process.argv[i + 1] || '' }, only = arg('--only')?.split(','), draft = process.argv.includes('--draft')
const root = fileURLToPath(new URL('..', import.meta.url)), out = arg('--out') || join(root, 'web/media'), base = process.env.BASE || 'http://localhost:4173', run = promisify(execFile), tmp = join(tmpdir(), `lw-media-${process.pid}`)
mkdirSync(out, { recursive: true }); mkdirSync(tmp, { recursive: true }); const jobs = [], sizes = []
const ff = (...a) => run('ffmpeg', ['-y', '-v', 'error', ...a.map(String)])
/// AVIF for browsers that take it (every one that can run the game does), JPEG for the rest. `w` may be a list.
async function save(name, png, w, { q = 30, jq = 4, pre = '' } = {}) {
  const src = join(tmp, `${name}.png`); writeFileSync(src, Buffer.from(png, 'base64'))
  await Promise.all([w].flat().flatMap(px => { const f = join(out, `${name}${Array.isArray(w) && px !== Math.max(...w) ? '-' + px : ''}`), vf = `${pre}scale=${px}:-2:flags=lanczos`; return [
    ff('-i', src, '-vf', `${vf}:out_color_matrix=bt709:out_range=full,format=yuv420p10le`, '-c:v', 'libsvtav1', '-preset', draft ? 8 : 3, '-crf', q, '-svtav1-params', 'avif=1', '-color_range', 'pc', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'iec61966-2-1', '-frames:v', 1, `${f}.avif`),
    ff('-i', src, '-vf', vf, '-q:v', jq, '-frames:v', 1, `${f}.jpg`)] })); sizes.push(name)
}
/// Rewrites one marked block of the homepage.
function weave(tag, html) { if (arg('--out')) return; const f = join(root, 'web/index.html'), s = readFileSync(f, 'utf8'), re = new RegExp(`(<!-- media:${tag} -->)[\\s\\S]*?(<!-- /media:${tag} -->)`); if (re.test(s)) writeFileSync(f, s.replace(re, (_, a, b) => `${a}${html}${b}`)) }
/// Queue work for a browser of a given size; pages are opened once per size and shared.
const shoot = (set, w, h, fn) => { if (!only || only.includes(set)) jobs.push({ set, w, h, fn }) }

// ── the sets ──────────────────────────────────────────────────────────────────────────────────────────────────
const js = JSON.stringify, still = s => `const at = await R.cue(${js(s)}); return R.snap(D.look(R.lens(${js(s.view)})))`, inside = (b, code) => b.ev(`(async () => { ${code} })()`)
shoot('hero', 2560, 1440, async b => save('hero', await inside(b, still(HERO)), [1920, 960], { q: 32 }))
shoot('last', 2560, 1440, async b => save('last', await inside(b, still(LAST)), [1920, 960], { q: 34 }))

// What a link looks like when somebody shares it, and the icons.
shoot('og', 1600, 840, async b => {
  await inside(b, `await R.cue(${js(CARD)}); await Promise.all([new FontFace('Bodoni', 'url(../fonts/bodoni-moda-italic.woff2)', { style: 'italic', weight: '400 900' }), new FontFace('Barlow', 'url(../fonts/barlow-condensed-600.woff2)', { weight: '600' })].map(f => f.load().then(f => document.fonts.add(f))))`)
  const png = await inside(b, `const e = new OffscreenCanvas(1200, 630), g = e.getContext('2d'); D.draw(D.look(R.lens(${js(CARD.view)}))); g.imageSmoothingQuality = 'high'; g.drawImage(R.c, 0, 0, 1200, 630)
    const s = g.createLinearGradient(0, 630, 0, 150); s.addColorStop(0, '#060508f2'); s.addColorStop(0.45, '#060508a0'); s.addColorStop(1, '#06050800'); g.fillStyle = s; g.fillRect(0, 0, 1200, 630)
    g.fillStyle = '#f3e9dd'; g.font = 'italic 500 200px Bodoni'; g.letterSpacing = '-9px'; { const k = Math.min(1, 1090 / g.measureText('Last Warning').width); g.font = 'italic 500 ' + Math.round(200 * k) + 'px Bodoni' } let x = 44; for (const t of ['Last W', 'arning']) { g.fillText(t, x, 496); x += g.measureText(t).width - 15 } g.font = '600 34px Barlow'; g.letterSpacing = '0px'; g.fillText('One nightclub. One long fight. You choreograph it.', 54, 592); g.fillStyle = '#ff2438'; g.textAlign = 'right'; g.fillText('Plays in your browser', 1146, 592)
    return R.pack(await e.convertToBlob({ type: 'image/png' }))`)
  const f = join(tmp, 'og.png'); writeFileSync(f, Buffer.from(png, 'base64')); await ff('-i', f, '-q:v', 3, '-frames:v', 1, join(out, 'og.jpg')); sizes.push('og')
  const svg = readFileSync(join(root, 'web/icon.svg'), 'utf8'); for (const n of [180, 192, 512]) { writeFileSync(join(out, `icon-${n}.png`), Buffer.from(await inside(b, `const i = new Image(); i.src = 'data:image/svg+xml;base64,' + btoa(${js(svg)}); await i.decode(); const e = new OffscreenCanvas(${n}, ${n}); const g = e.getContext('2d'); g.fillStyle = '#060508'; g.fillRect(0, 0, ${n}, ${n}); g.drawImage(i, 0, 0, ${n}, ${n}); return R.pack(await e.convertToBlob({ type: 'image/png' }))`), 'base64')); sizes.push(`icon-${n}`) }
})
// The moving picture behind the title, for browsers that cannot run the game itself there. It ends where it began.
shoot('loop', 1280, 720, async b => {
  const n = LOOP.seconds * LOOP.fps, over = LOOP.fps, dir = join(tmp, 'loop'); mkdirSync(dir, { recursive: true }); await inside(b, `await R.cue(${js(LOOP)})`)
  for (let i = 0; i < n + over; i++) writeFileSync(join(dir, `${String(i).padStart(4, '0')}.jpg`), Buffer.from(await inside(b, `for (let k = 0; k < ${120 / LOOP.fps}; k++) D.tick(k); D.draw(D.look(${js(LOOP.view)}), M.ALL, { grain: 0 }); return R.pack(await new Promise(r => R.c.toBlob(r, 'image/jpeg', 0.95)))`), 'base64'))
  await ff('-framerate', LOOP.fps, '-i', join(dir, '%04d.jpg'), '-filter_complex', `[0]split[a][b];[a]trim=start_frame=${over},setpts=PTS-STARTPTS[x];[b]trim=end_frame=${over},setpts=PTS-STARTPTS[y];[x][y]xfade=transition=fade:duration=1:offset=${LOOP.seconds - 1},format=yuv420p`, '-c:v', 'libx264', '-preset', draft ? 'fast' : 'slow', '-crf', 27, '-maxrate', '3M', '-bufsize', '6M', '-movflags', '+faststart', '-an', join(out, 'hero.mp4')); sizes.push('hero.mp4')
})

// Each of the cast alone on a black floor, same lens, same distance, so they stand to scale beside each other.
shoot('cast', 1000, 1500, async b => {
  for (const [name, c] of Object.entries(CAST)) {
    const png = await inside(b, `const l = await R.find(${js(c)}); if (!l) return null
      const P = [28, 0, 22], parts = R.move(l, P[0], P[2], ${c.turn})
      return R.snap(R.compose({ parts, floor: { x: 18, z: 13, w: 20, d: 20, mat: 5 }, eye: [28, 1.18, 27.4], at: [28, 0.96, 22], fov: 0.46, lamps: [
        { p: [30.6, 4.6, 25.4], to: [28, 1.05, 22], r: 13, c: [92, 82, 71], wide: 0.30 }, { p: [24.6, 3.2, 19.2], to: [28, 1.2, 22], r: 11, c: [165, 9, 19], wide: 0.45 },
        { p: [31.8, 2.4, 18.8], to: [28, 1.2, 22], r: 11, c: [13, 44, 140], wide: 0.45 }, { p: [26.4, 1.4, 26.2], r: 8, c: [3.2, 2.6, 3.4] }] }), M.ALL & ~(1 << M.HAZE), { grain: 0, aberration: 0 })`)
    if (!png) { console.log(`cast: nobody found for ${name}`); continue }
    await save(`cast-${name}`, png, 640, { q: 32, pre: 'colorlevels=rimin=0.055:gimin=0.055:bimin=0.135,' })
  }
})

// Weapons on paper, all to one scale. Shot twice, with and without, and divided: what is left is the thing and its shadow.
shoot('arms', 1600, 800, async b => {
  for (const name of ARMS) {
    const r = await inside(b, `const q = R.bounds('${name}'), k = q.lo.map((v, i) => (v + q.hi[i]) / 2), tall = '${name}'[0] !== 'w', long = tall ? (q.hi[1] - q.lo[1]) : q.hi[2] - q.lo[2], across = long * (tall ? 2.7 : 1) + 0.40
      const at = [28, 1.2, 20], m = R.chain(R.xf(28, 1.2, 20, tall ? 0.5 : Math.PI / 2 - 0.10, 0, 0), R.xf(-k[0], -k[1], -k[2])), card = { mesh: R.id('cube'), m: R.box(9, 9, 0.05, 28, 1.2, 19.84), tint: [0.9, 0.9, 0.9, 1] }
      const set = parts => R.compose({ parts, eye: [28, 1.32, 27], at, fov: 2 * Math.atan(across / 4 / 7), lamps: [{ p: [25.4, 4.6, 24.4], to: at, r: 16, c: [118, 114, 108], wide: 0.62, edge: 1 }, { p: [31.5, 0.4, 25], r: 14, c: [15, 15, 17] }, { p: [28, 1.2, 28], r: 14, c: [8, 8, 8] }] }), no = M.ALL & ~(1 << M.HAZE | 1 << M.BLOOM | 1 << M.BOUNCE), o = { grain: 0, aberration: 0 }
      const read = parts => { const e = new OffscreenCanvas(R.c.width || 1600, R.c.height || 800); D.draw(set(parts), no, o); const g = e.getContext('2d'); g.drawImage(R.c, 0, 0, e.width, e.height); return [e, g, g.getImageData(0, 0, e.width, e.height)] }
      read([card]); const bare = read([card])[2].data, [e, g, im] = read([card, { mesh: R.id('${name}'), m, tint: ${js(PAINT[name] || [1, 1, 1, 0.5])} }]), d = im.data
      for (let i = 0; i < d.length; i++) if (i % 4 < 3) d[i] = Math.min(255, d[i] * 252 / Math.max(bare[i], 1) + (d[i] / bare[i] > 0.985 ? 4 : 0)); g.putImageData(im, 0, 0)
      return { png: await R.pack(await e.convertToBlob({ type: 'image/png' })), across }`)
    await save(`arm-${name.replace('w_', '')}`, r.png, 1100, { q: 34 }); mark('data-arm', name, { '--l': r.across.toFixed(2) })
  }
})
/// Sets custom properties on the element carrying `attr="value"` in the homepage.
function mark(attr, value, props) { if (arg('--out')) return; const f = join(root, 'web/index.html'), s = readFileSync(f, 'utf8'); writeFileSync(f, s.replace(new RegExp(`(<[^>]*${attr}="${value}"[^>]*style=")[^"]*(")`), (_, a, b) => a + Object.entries(props).map(e => e.join(':')).join(';') + b)) }

// One run, photographed each time it scored. The strip on the page is as wide as the points.
shoot('flow', 1200, 1000, async b => {
  const { TAGS } = await import('../web/js/text.js')
  const got = await inside(b, `const F = ${js({ ...FLOW, guns: TAGS.flatMap((t, i) => GUNS.includes(t) ? [i] : []) })}; let pick, spare
    for (const seed of F.seeds) { await D.seek({ seed, mode: F.mode, stage: F.stage, t: F.from }); D.sim.read('events'); const l = []
      for (let i = 0; i < (F.until - F.from) * 120 && !pick; i++) { D.tick(i); const e = D.sim.read('events'); for (let k = 0; k + 3 < e.length; k += 4) if (e[k] === 1 && e[k + 2] >= F.floor) { l.push({ i, tag: e[k + 1], pts: Math.round(e[k + 2]), nov: e[k + 3] }); const w = l.slice(-F.frames), s = (w.at(-1).i - w[0].i) / 120, kinds = new Set(w.map(x => x.tag)).size, hands = w.filter(x => !F.guns.includes(x.tag)).length, apart = new Set(w.map(x => x.i)).size; if (w.length === F.frames && s <= F.span * 1.6 && kinds >= F.frames - 2 && hands >= F.hands && apart >= F.frames - 1 && w.filter(x => x.nov >= 0.5).length >= F.fresh) { const c = { seed, w, s }; spare ||= c; if (s <= F.span && w.some(x => x.nov < 0.5)) pick = c } } if (i % 600 === 0) await new Promise(q => setTimeout(q)) }
      if (pick) break }
    pick ||= spare; if (!pick) return null; const { seed, w } = pick, shots = [], dead = {}; await D.seek({ seed, mode: F.mode, stage: F.stage, t: F.from })
    for (let i = 0, k = 0; k < w.length; i++) { D.tick(i); for (const a of R.cast()) if (a.st === 11) dead[a.k] ||= i; while (k < w.length && i >= w[k].i + 4 + (w[k + 1]?.i === w[k].i ? 0 : 3)) { const fresh = Object.fromEntries(Object.entries(dead).filter(([, t]) => i - t < 70)), dup = k && w[k - 1].i === w[k].i; const f = D.look(R.pair(fresh, dup ? { tight: 1.25, high: 2.6 } : { tight: 0.92 })); w[k].x = +R.across(f).toFixed(3); shots.push(await R.snap(f)); k++ } }
    return { seed, w, shots, from: F.from }`)
  if (!got) return console.log('flow: no stretch of these runs is busy enough; add seeds to FLOW')
  const names = got.w.map(x => TAGS[x.tag]), n = Math.min(...got.w.map(x => x.i)); for (const [k, png] of got.shots.entries()) await save(`flow-${k + 1}`, png, 900, { q: 34 })
  weave('flow', got.w.map((x, k) => `\n    <li style="--v:${x.pts};--x:${x.x}"${x.nov < 0.5 ? ' class="again"' : ''}><picture><source srcset="media/flow-${k + 1}.avif" type="image/avif"><img src="media/flow-${k + 1}.jpg" alt="" loading="lazy" width="900" height="750"></picture><b>${x.pts}</b><span>${names[k]}${x.nov < 0.5 ? ', again' : ''}</span><i>${((x.i - n) / 120).toFixed(1)} s</i></li>`).join('') + '\n  ')
  weave('flownote', `The test bot’s work: ${((got.w.at(-1).i - n) / 120).toFixed(1)} seconds of Endless, seed ${got.seed}. Each frame is sized by the points it paid. A move you have just used pays less.`)
  console.log(`flow: seed ${got.seed}, ${((got.w.at(-1).i - n) / 120).toFixed(1)} s, ` + got.w.map((x, k) => `${names[k]} ${x.pts}`).join(', '))
})

shoot('room', 2200, 1240, async b => {
  await save('room-before', await inside(b, `D.sim.open({ seed: ${ROOM.seed}, mode: 6, level: 0, cinema: false, hz: 120, stage: 3, bot: false }); for (let i = 0; i < 60; i++) D.tick(i); return R.snap(D.look(${js(ROOM.view)}))`), 1600, { q: 34 })
  const r = await inside(b, `const r = await R.wreck(${js(ROOM)}); return { ...r, png: await R.snap(D.look(${js(ROOM.view)})) }`); await save('room-after', r.png, 1600, { q: 34 }); console.log(`room: ${r.first} things to break, gave up on ${r.left}`)
})
shoot('angles', 1920, 1080, async b => {
  await inside(b, `await R.cue(${js(ANGLES)})`); for (const [name, view] of Object.entries(ANGLES.views)) await save(`angle-${name}`, await inside(b, `return R.snap(D.look(R.lens(${js(view)})))`), 1400, { q: 34 })
})
// The same frame thirteen times, with one more technique switched on in each.
shoot('passes', 1920, 1080, async b => {
  const at = await inside(b, `return R.cue(${js(PASSES)})`), view = await inside(b, `return R.lens(${js(PASSES.view)})`)
  for (let n = 0; n <= 12; n++) await save(`pass-${n}`, await inside(b, `return R.snap(D.look(${js(view)}), M.upto(${n}), { grain: ${n > 11 ? 0.6 : 0} })`), 1280, { q: 36 })
  weave('scene', `<figure class="lab" id="lab" data-scene='${js({ seed: at.seed, mode: PASSES.mode, stage: PASSES.stage, t: +at.t.toFixed(4), view })}'>`)
})

// ── go ────────────────────────────────────────────────────────────────────────────────────────────────────────
const t0 = Date.now(), groups = Object.values(Object.groupBy(jobs, j => `${j.w}x${j.h}`))
await Promise.all([0, 1].map(async () => {
  for (let g; (g = groups.shift());) {
    const { w, h } = g[0], b = await browser({ w, h, url: `${base}/lab/?q=low` }); if (!await b.until('window.READY')) throw new Error('the lab did not open: is the dev server running?')
    const missing = await b.ev(`(${rig})(${w}, ${h}, '${draft ? 'high' : 'ultra'}')`); if (missing.length) console.log('no model for', missing.join(', '))
    for (const j of g) { const t = Date.now(); try { await j.fn(b) } catch (e) { console.error(`${j.set}: ${e.message}`); process.exitCode = 1 } console.log(`${j.set}  ${((Date.now() - t) / 1000).toFixed(1)} s`) }
    for (const l of b.logs.filter(l => l.startsWith('warn'))) console.log(l); const bad = await b.ev('D.errors.slice(0, 3).join("\\n")'); if (bad) { console.error(bad); process.exitCode = 1 } b.close()
  }
}))
rmSync(tmp, { recursive: true, force: true }); console.log(`${sizes.length} pictures in ${((Date.now() - t0) / 1000).toFixed(0)} s`); setTimeout(() => process.exit(), 500)
