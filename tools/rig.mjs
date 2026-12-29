// The studio shared by tools/media.mjs and tools/trailer.mjs. `rig` is sent to the lab page and runs there: it opens the
// game's renderer on a canvas of its own and leaves `D` (the darkroom) and `R` (the helpers below) on the window.
// Frames are composed by hand from things lifted out of real ones, then drawn by the game's renderer.
export const rig = async (w, h, q) => {
  const M = await import('../js/darkroom.js'), { TAGS } = await import('../js/text.js'), c = document.createElement('canvas'); c.style.cssText = `position:fixed;left:0;top:0;width:${w}px;height:${h}px;z-index:9`; document.body.append(c)
  const D = await M.Darkroom.open(c, '../', q), id = n => D.names.indexOf(n), sim = D.sim, CAP = 24
  // Small maths, matching engine/core/math.blood and engine/rendering/camera.blood.
  const sub = (a, b) => a.map((x, i) => x - b[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = a => { const l = Math.hypot(...a) || 1; return a.map(x => x / l) }
  const frame = (f, up = [0, 1, 0]) => { const z = unit(f); if (Math.abs(z[1]) > 0.95) up = [0, 0, 1]; const x = unit(cross(up, z)); return { x, y: cross(z, x), z } }
  const mul = (a, b) => { const r = new Float32Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) r[i * 4 + j] += a[k * 4 + j] * b[i * 4 + k]; return r }
  const view = (e, f) => { const r = f.x.map(v => -v), u = f.y, z = f.z; return [r[0], u[0], z[0], 0, r[1], u[1], z[1], 0, r[2], u[2], z[2], 0, -dot(r, e), -dot(u, e), -dot(z, e), 1] }
  const persp = (fov, a, n, f) => { const t = 1 / Math.tan(fov / 2); return [t / a, 0, 0, 0, 0, t, 0, 0, 0, 0, f / (f - n), 1, 0, 0, -n * f / (f - n), 0] }, ortho = (W, H, n, f) => [2 / W, 0, 0, 0, 0, 2 / H, 0, 0, 0, 0, 1 / (f - n), 0, 0, 0, -n / (f - n), 1]
  // 3x4 transforms, row major, as the instance and bone buffers store them. Yaw, then pitch, then roll.
  const xf = (x, y, z, yaw = 0, pitch = 0, roll = 0, s = 1) => { const [cy, sy, cp, sp, cr, sr] = [yaw, pitch, roll].flatMap(v => [Math.cos(v), Math.sin(v)]), ry = v => [v[0] * cy + v[2] * sy, v[1], -v[0] * sy + v[2] * cy], [a, b, d] = [[cr, sr * cp, sr * sp], [-sr, cr * cp, cr * sp], [0, -sp, cp]].map(ry); return [a[0] * s, b[0] * s, d[0] * s, x, a[1] * s, b[1] * s, d[1] * s, y, a[2] * s, b[2] * s, d[2] * s, z] }
  const chain = (a, b) => { const r = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) r.push(a[i * 4] * b[j] + a[i * 4 + 1] * b[4 + j] + a[i * 4 + 2] * b[8 + j] + (j === 3 ? a[i * 4 + 3] : 0)); return r }
  const box = (sx, sy, sz, x, y, z) => [sx, 0, 0, x, 0, sy, 0, y, 0, 0, sz, z], HELD = D.names.map((n, i) => /^w_|^bottle_a$|^stool$|^bucket$/.test(n) ? i : -1).filter(i => i >= 0)
  const cast = () => { const v = sim.probe('lw_cast'), l = []; for (let i = 0; i < v.length; i += 12) l.push({ k: i / 12, kind: v[i], st: v[i + 1], x: v[i + 2], z: v[i + 3], hp: v[i + 4], plan: v[i + 5], tell: v[i + 6], arm: v[i + 7], yaw: v[i + 8], act: v[i + 9], mt: v[i + 10] }); return l }
  /// Lifts one actor, with whatever they hold, out of the scene: standing at the origin and facing +z.
  const lift = a => {
    const s = D.look({ mode: 3, x: a.x, y: 2, z: a.z + 4, yaw: Math.PI, pitch: 0.2 }), home = chain(xf(0, 0, 0, -a.yaw), xf(-a.x, 0, -a.z)), n = s.inst.length / 24, mesh = new Int32Array(n), row = (i, o, l) => [...s.inst.subarray(i * 24 + o, i * 24 + o + l)]
    for (let i = 0; i < s.draws.length; i += 3) for (let k = 0; k < s.draws[i + 2]; k++) mesh[s.draws[i + 1] + k] = s.draws[i]
    let best = 1.5, body = -1; for (let i = 0; i < n; i++) { const b = s.inst[i * 24 + 16]; if (mesh[i] !== a.kind || b < 0) continue; const m = s.bones.subarray(b * 12, b * 12 + 12), d = Math.hypot(m[1] * 0.96 + m[3] - a.x, m[9] * 0.96 + m[11] - a.z); if (d < best) { best = d; body = i } }
    if (body < 0) return null
    const b = s.inst[body * 24 + 16], bones = []; for (let k = 0; k < 20; k++) bones.push(...chain(home, s.bones.subarray((b + k) * 12, (b + k + 1) * 12)))
    const list = [{ mesh: a.kind, bones, tint: row(body, 12, 4), rim: row(body, 20, 4) }]
    for (let i = 0; i < n; i++) if (HELD.includes(mesh[i]) && Math.hypot(s.inst[i * 24 + 3] - a.x, s.inst[i * 24 + 11] - a.z) < 1.1 && s.inst[i * 24 + 7] > 0.35 && !s.inst[i * 24 + 23]) list.push({ mesh: mesh[i], m: chain(home, s.inst.subarray(i * 24, i * 24 + 12)), tint: row(i, 12, 4) })
    return list
  }
  const move = (list, x, z, yaw = 0, y = 0) => { const t = xf(x, y, z, yaw); return list.map(p => ({ ...p, bones: p.bones && Array.from({ length: 20 }, (_, k) => chain(t, p.bones.slice(k * 12, k * 12 + 12))).flat(), m: p.m && chain(t, p.m) })) }
  /// Metres between somebody's feet: a stride reads better than a stand.
  const wide = a => { const l = lift(a); if (!l) return 0; const at = (k, x) => { const m = l[0].bones.slice(k * 12, k * 12 + 12); return [m[0] * x + m[1] * 0.08 + m[3], m[8] * x + m[9] * 0.08 + m[11]] }, p = at(12, 0.12), q = at(15, -0.12); return Math.hypot(p[0] - q[0], p[1] - q[1]) }
  /// Plays until somebody of `kind` is in the pose wanted, and lifts them.
  const find = async ({ kind, want, from = 0, seconds = 40, ...o }) => { const ok = new Function('a', 'wide', `return ${want}`); await D.seek({ ...o, seed: o.seeds[0], t: from }); let spare = null; for (let i = 0; i < seconds * 120; i++) { D.tick(i); const l = cast().filter(a => a.kind === kind && a.hp > 0 && a.st <= 1); if (i % 4) continue; if (!spare && l[0]) spare = lift(l[0]); const a = l.find(a => ok(a, wide)); if (a) return lift(a); if (i % 240 === 0) await new Promise(q => setTimeout(q)) } return spare }
  /// Takes a run to its moment. Returns the seed and second it settled on.
  const cue = async ({ seeds, from = 0, when, lag = 0, t, until = 50, view, ...o }) => {
    const clear = () => { const v = lens(view), l = cast(), sx = Math.sin(v.yaw), cz = Math.cos(v.yaw), deep = a => (a.x - v.x) * sx + (a.z - v.z) * cz; return l.slice(1).every(a => a.st === 11 || deep(a) < -0.3 || deep(a) > deep(l[0]) + 2.5 || Math.abs((a.x - v.x) * cz - (a.z - v.z) * sx) > Math.max(0.7, deep(a)) * 0.85) }
    if (!when) { await D.seek({ ...o, seed: seeds[0], t }); return { seed: seeds[0], t } }
    const ok = new Function('did', 'me', 'near', 'dark', 'flash', 'clear', `return ${when}`)
    for (const seed of seeds) { await D.seek({ ...o, seed, t: from }); D.sim.read('events'); for (let i = 0; i < (until - from) * 120; i++) { D.tick(i); const e = D.sim.read('events'), tags = []; for (let k = 0; k + 3 < e.length; k += 4) if (e[k] === 1) tags.push(TAGS[e[k + 1]]); if (i % 4 && !tags.length) continue; const l = cast(), me = l[0], near = Math.min(9, ...l.slice(1).filter(a => a.st !== 11).map(a => Math.hypot(a.x - me.x, a.z - me.z))); let dark = false, flash = false; if (when.includes('dark')) { const f = D.look({}), L = f.lights; dark = f.cam[31] > 0.6; for (let k = 0; k < L.length; k += 16) if (Math.hypot(L[k] - me.x, L[k + 2] - me.z) < 1.8 && Math.max(L[k + 4], L[k + 5], L[k + 6]) > 14) flash = true } if (ok(n => tags.includes(n), me, near, dark, flash, clear)) { const n = Math.round(lag * 120); for (let k = 0; k < n; k++) D.tick(k); return { seed, t: from + (i + 1 + n) / 120 } } if (i % 480 === 0) await new Promise(q => setTimeout(q)) } }
    console.warn(`never saw ${when} in seeds ${seeds}`); await D.seek({ ...o, seed: seeds[0], t: from }); return { seed: seeds[0], t: from }
  }
  /// Plays Sandbox with ordinary inputs, walking up to each breakable thing and firing until it gives.
  const wreck = async ({ seed, seconds, breaks }) => {
    D.sim.open({ seed, mode: 6, level: 0, cinema: false, hz: 120, stage: 3, bot: false }); const want = breaks.map(id), lamp = id('chandelier'), skip = new Set(); let goal = null, since = 0, cmd = { mx: 0, my: 0, ax: 0, ay: 0, b: 0 }, first = 0
    for (let i = 0, n = seconds * 120; i < n; i++) {
      if (i % 6 === 0) {
        const s = D.look({}), me = cast()[0], m = s.cam, asp = c.clientWidth / c.clientHeight, left = []; for (let k = 0; k < s.draws.length; k += 3) if (want.includes(s.draws[k])) for (let j = 0; j < s.draws[k + 2]; j++) { const o = (s.draws[k + 1] + j) * 24, x = s.inst[o + 3], z = s.inst[o + 11], key = `${s.draws[k]} ${x.toFixed(0)} ${z.toFixed(0)}`; if (!skip.has(key)) left.push({ key, x, z, mesh: s.draws[k], d: Math.hypot(x - me.x, z - me.z) }) }
        first ||= left.length; const same = left.find(t => t.key === goal); if (!same) { goal = left.sort((a, b) => (a.mesh === lamp ? 0 : a.d) - (b.mesh === lamp ? 0 : b.d))[0]?.key; since = i } else if (i - since > 900) { skip.add(goal); goal = null }
        const t = i > n - 300 ? null : left.find(t => t.key === goal), to = t || { x: 31, z: 20, d: 9 }, d = Math.hypot(to.x - me.x, to.z - me.z) || 1, dry = s.hud[2] < 1 && s.hud[3] < 1, go = d > (!t ? 0.8 : dry ? 1.1 : 4.2) ? 1 : 0, side = i - since > 300 ? Math.sin(i / 90) : 0, p = [to.x, 1.1, to.z], q = r => m[r] * p[0] + m[4 + r] * p[1] + m[8 + r] * p[2] + m[12 + r], ux = (to.x - me.x) / d, uz = (to.z - me.z) / d, h = s.hud
        cmd = { mx: ux * go + uz * side, my: uz * go - ux * side, ax: q(0) / q(3) * asp, ay: q(1) / q(3), b: (t && d < 6.5 && i % 12 < 6 ? 1 : 0) | (h[2] < 1 && h[3] > 0 ? 64 : 0) | (h[2] < 1 && i % 24 < 6 ? 16 : 0) | (t && dry && d < 2 && i % 24 > 11 ? 2 : 0) }
        if (i % 480 === 0) await new Promise(q => setTimeout(q))
      }
      D.sim.tick(cmd, 0.4, 0.5)
    }
    return { first, left: skip.size }
  }
  /// Facing Vale, a little off to one side.
  const front = ({ d = 3.4, angle = 0.35, high = 1.05, aside = 0, fov = 0.8 }) => { const me = cast()[0], a = me.yaw + angle; return { mode: 3, x: me.x + Math.sin(a) * d, y: high, z: me.z + Math.cos(a) * d, yaw: a + Math.PI + aside, pitch: Math.atan2(high - 0.98, d), fov } }
  const lens = v => v.front ? front(v.front) : v.pair ? pair({ 1: 1, 2: 1, 3: 1, 4: 1, 5: 1, 6: 1, 7: 1, 8: 1, 9: 1, 10: 1, 11: 1, 12: 1 }, v.pair) : v
  /// A frame built by hand: things, lamps and a lens. Nothing from the room comes along unless asked.
  const compose = ({ parts, lamps, eye, at, fov = 0.6, roll = 0, floor, sun = 0 }) => {
    const all = parts.map(p => ({ tint: [1, 1, 1, 1], rim: [0, 0, 0, 0], mat: 0, ...p })), bones = [], inst = [], draws = [], L = [], maps = []
    if (floor) all.push({ mesh: id('#floor'), m: box(floor.w, 1, floor.d, floor.x, 0, floor.z), tint: [1, 1, 1, 1], rim: [0, 0, 0, 0], mat: floor.mat })
    all.sort((a, b) => a.mesh - b.mesh).forEach((p, i) => { let b = -1; if (p.bones) { b = bones.length / 12; bones.push(...p.bones) } if (draws.at(-3) === p.mesh) draws[draws.length - 1]++; else draws.push(p.mesh, i, 1); inst.push(...(p.m || box(1, 1, 1, 0, 0, 0)), ...p.tint, b, 0, 0, p.mat, ...p.rim) })
    for (const l of lamps) { const d = unit(sub(l.to || [l.p[0], 0, l.p[2]], l.p)), outer = Math.cos(l.wide || 0.5), k = l.to && l.shadow !== false && maps.length < 4 ? maps.length : -1; if (k >= 0) maps.push(mul(persp(Math.min(2.6, 2 * Math.acos(outer) + 0.06), 1, 0.35, l.r + 2), view(l.p, frame(d)))); L.push(...l.p, l.r, ...l.c, l.to ? 1 : 0, ...d, outer, outer + (1 - outer) * (l.edge ?? 0.45), k, l.fog || 0, 0) }
    const grid = new Float32Array(28 * 20 * CAP).fill(-1); lamps.forEach((l, i) => { for (let z = 0; z < 20; z++) for (let x = 0; x < 28; x++) { const o = (z * 28 + x) * CAP; for (let u = 0; u < CAP; u++) if (grid[o + u] < 0) { grid[o + u] = i; break } } })
    const f = frame(sub(at, eye)), t = Math.tan(fov / 2), a = w / h, s = unit([-0.36, -0.86, -0.36]), I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
    if (roll) { const c = Math.cos(roll), n = Math.sin(roll), X = f.x, Y = f.y; f.x = X.map((v, i) => v * c + Y[i] * n); f.y = Y.map((v, i) => v * c - X[i] * n) }
    // The order is the Frame struct in shaders/common.wgsl. Vale is put where the lens is, so nothing is cut away for them.
    const cam = Float32Array.from([...mul(persp(fov, a, 0.5, 90), view(eye, f)), ...eye, 3.7, ...f.x.map(v => -v), t * a, ...f.y, t, ...f.z, 0, ...eye, 0, 0, 0, 0, 0, ...s, sun, ...mul(ortho(40, 40, 1, 50), view(sub(at, s.map(v => v * 25)), frame(s, [0, 0, -1]))), ...Array.from({ length: 4 }, (_, i) => [...(maps[i] || I)]).flat(), 0, 0, 0, 0, ...Array(12).fill([0, 0, 0, -1]).flat(), ...Array(24).fill(0)])
    return { cam, inst: Float32Array.from(inst), draws: Float32Array.from(draws), bones: Float32Array.from(bones.length ? bones : Array(12).fill(0)), lights: Float32Array.from(L), grid, sprites: new Float32Array(0), decals: new Float32Array(0) }
  }
  /// How far across a frame Vale stands, 0 to 1, so a narrow crop can keep them in it.
  const across = s => { const m = s.cam, a = cast()[0], q = k => m[k] * a.x + m[4 + k] * 1.1 + m[8 + k] * a.z + m[12 + k]; return q(0) / q(3) / 2 + 0.5 }
  const pack = async b => { const a = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let i = 0; i < a.length; i += 32768) s += String.fromCharCode(...a.subarray(i, i + 32768)); return btoa(s) }
  /// Draws and hands back a PNG. The canvas has to be read in the same task it was drawn in.
  const snap = async (s, mask = M.ALL, o) => { D.draw(s, mask, o); const b = new Promise(r => c.toBlob(r, 'image/png')); return pack(await b) }
  const bounds = name => { const m = D.models.find(m => m.name === name), f = new Float32Array(m.verts.buffer), lo = [9e9, 9e9, 9e9], hi = [-9e9, -9e9, -9e9]; for (let i = 0; i < m.count; i++) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], f[i * 8 + k]); hi[k] = Math.max(hi[k], f[i * 8 + k]) } return { lo, hi } }
  /// A free camera side-on to Vale and whoever matters most to them, on whichever side has the clearer view.
  const pair = (dead = {}, { tight = 1, high = 1.45, side, aside = 0 } = {}) => {
    const all = cast(), me = all[0], solids = sim.probe('lw_debug', 0), foe = all.slice(1).filter(a => a.st !== 11 || dead[a.k]).map(a => { const x = a.x - me.x, z = a.z - me.z, d = Math.hypot(x, z) || 0.01; return { a, s: d - 1.6 * (x * Math.sin(me.yaw) + z * Math.cos(me.yaw)) / d } }).sort((p, q) => p.s - q.s)[0]?.a
    const near = foe && Math.hypot(foe.x - me.x, foe.z - me.z) < 5.5 ? foe : { x: me.x + Math.sin(me.yaw) * 1.4, z: me.z + Math.cos(me.yaw) * 1.4 }, sep = Math.hypot(near.x - me.x, near.z - me.z), mx = (me.x * 1.15 + near.x * 0.85) / 2, mz = (me.z * 1.15 + near.z * 0.85) / 2, along = Math.atan2(near.x - me.x, near.z - me.z), dist = (2.7 + sep * 0.75) * tight
    const eye = a => { let clear = 1; for (let i = 0; i < solids.length; i += 7) if (solids[i + 5] > 1.3) for (let t = 0.15; t < 1; t += 0.05) { const x = mx + Math.sin(a) * dist * t - solids[i], z = mz + Math.cos(a) * dist * t - solids[i + 1], c = Math.cos(solids[i + 4]), s = Math.sin(solids[i + 4]); if (Math.abs(x * c - z * s) < solids[i + 2] + 0.25 && Math.abs(x * s + z * c) < solids[i + 3] + 0.25) clear = Math.min(clear, t - 0.1) } return { a, clear } }
    const best = [1.35, -1.35, 1.0, -1.0, 1.75, -1.75].map(o => eye(along + o)).sort((p, q) => q.clear - p.clear || (Math.cos(p.a) < Math.cos(q.a) ? 1 : -1)), v = side ? eye(along + side) : best[0], d = dist * Math.max(0.55, v.clear)
    return { mode: 3, x: mx + Math.sin(v.a) * d, y: high, z: mz + Math.cos(v.a) * d, yaw: v.a + Math.PI + aside, pitch: Math.atan2(high - 0.98, d), fov: 0.80 }
  }
  /// A camera that keeps its side of the fight: placed for the moment that matters, then carried along with Vale.
  const dolly = (v, push = 0) => { const at = cast()[0], off = [v.x - at.x, v.z - at.z]; let x = null, z = 0; return (k, dt) => { const me = cast()[0], q = Math.min(1, dt * 5), far = 1 + push * (0.5 - k); if (x === null) [x, z] = [me.x, me.z]; x += (me.x - x) * q; z += (me.z - z) * q; return { ...v, x: x + off[0] * far, z: z + off[1] * far } } }
  Object.assign(window, { M, D, R: { id, cast, lift, move, wide, find, cue, wreck, lens, compose, snap, pack, bounds, pair, across, dolly, xf, chain, box, c } }); return D.r.missing
}
