@group(2) @binding(0) var mirror: texture_2d<f32>;
struct Fout { @builtin(position) clip: vec4f, @location(0) p: vec3f, @location(1) @interpolate(flat) id: u32 };
@vertex fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) id: u32) -> Fout {
  let q = array<vec2f, 6>(vec2f(0, 0), vec2f(0, 1), vec2f(1, 0), vec2f(1, 0), vec2f(0, 1), vec2f(1, 1))[vi];
  let k = id * 6u; var o: Fout;
  o.p = rows(inst[k], inst[k + 1u], inst[k + 2u], vec4f(q.x, 0, q.y, 1)); o.clip = P.vp * vec4f(o.p, 1); o.id = id; return o;
}
struct Mat { base: vec3f, rough: f32, metal: f32, n: vec3f, glow: vec3f, gloss: f32, fuzz: f32, cave: f32 };
fn line(x: f32, w: f32) -> f32 { let f = fwidth(x); return 1.0 - smoothstep(w - f, w + f, abs(x)); }
fn flat3(p: vec2f) -> vec3f { return vec3f(p.x, 0.37, p.y); }
fn tilt(g: vec2f) -> vec3f { return normalize(vec3f(-g.x, 1.0, -g.y)); }
/// Shoe scuffs, wiped arcs and dried spills: where a polished floor stops being perfect.
fn wear(p: vec2f) -> f32 { let a = nzA(flat3(p), 0.23).a; let b = nzA(vec3f(p.x * 0.6 + p.y * 0.8, 2.0, (p.y * 0.6 - p.x * 0.8) * 5.0), 0.45).a; return saturate((a - 0.46) * 3.4) * 0.7 + saturate((b - 0.56) * 4.0) * 0.5; }

fn marble(p: vec2f) -> Mat {
  let t = p / 1.5; let c = floor(t); let f = fract(t) - 0.5;
  let dark = (i32(c.x) + i32(c.y)) & 1;
  let h = hash22(c); let q = vec3f(p.x * 0.5 + h.x * 7.0, h.y * 5.0, p.y * 0.5 + h.y * 3.0);
  let w = nzA(q, 0.8); let v = nzB(q + w.rgb * 0.16, 0.42); let v2 = nzB(q * 1.7 + w.brg * 0.10, 0.9); let vein = v.b; let fine = v2.b; let cloud = w.a;
  let e = 0.5 - abs(f); let joint = max(line(e.x, 0.006), line(e.y, 0.006)); let lip = vec2f(sign(f.x), sign(f.y)) * (1.0 - smoothstep(vec2f(0.004), vec2f(0.016), e));
  var m: Mat;
  if (dark == 1) { m.base = mix(vec3f(0.010, 0.010, 0.014) * (0.6 + 0.9 * cloud), vec3f(0.42, 0.26, 0.11), saturate(vein * vein * 0.95 + fine * fine * 0.35)); }
  else { m.base = mix(vec3f(0.115, 0.106, 0.112) * (0.55 + 0.8 * cloud), vec3f(0.014, 0.014, 0.020), saturate(vein * vein + fine * 0.35)); }
  let d = wear(p); m.base = mix(m.base, vec3f(0.36, 0.23, 0.10), joint); m.metal = joint * 0.9;
  m.rough = 0.075 + 0.05 * cloud + d * 0.20 + joint * 0.18; let g = nzA(flat3(p), 1.7); m.n = tilt(g.xz * 0.010 + lip * 0.30 + (h - 0.5) * 0.012); m.gloss = 1.0; m.cave = joint * 0.5; return m;
}
fn dance(p: vec2f) -> Mat {
  let c = floor(p); let f = fract(p) - 0.5; let time = F.eye.w; let beat = F.player.w;
  let edge = max(abs(f.x), abs(f.y));
  let d = length(c + 0.5 - vec2f(31.0, 20.0));
  let wave = 0.5 + 0.5 * sin(d * 1.15 - time * 3.1);
  let pick = hash21(c + floor(time * 1.05) * 0.37);
  let hue = select(select(vec3f(0.05, 0.20, 1.0), vec3f(1.0, 0.03, 0.10), pick > 0.52), vec3f(0.9, 0.05, 0.55), pick > 0.82);
  let on = smoothstep(0.55, 1.0, wave) * (0.25 + 0.75 * beat) * step(0.30, hash21(c * 1.7 + floor(time * 0.53)));
  // Thick glass over a grid of lamps: the lamps sit below the surface, so they slide as you move.
  let v = normalize(F.eye.xyz - vec3f(p.x, 0.0, p.y)); let deep = f - v.xz / max(v.y, 0.25) * 0.075; let cell = fract(deep * 8.0) - 0.5; let bulb = exp(-dot(cell, cell) * 16.0) * seen_f(0.12); let g = nzA(flat3(p), 2.2);
  var m: Mat; let scuff = wear(p); m.base = vec3f(0.012, 0.012, 0.017) + scuff * 0.012; m.rough = 0.06 + scuff * 0.22; m.metal = 0.0; m.gloss = 1.0;
  let inside = 1.0 - smoothstep(0.43, 0.475, max(abs(deep.x), abs(deep.y))); let bevel = smoothstep(0.468, 0.492, edge); m.n = tilt(vec2f(sign(f.x) * step(abs(f.y), abs(f.x)), sign(f.y) * step(abs(f.x), abs(f.y))) * bevel * 0.45 + g.xz * 0.010);
  let body = inside * (0.42 + 0.58 * smoothstep(0.0, 0.46, edge)); let live = 1.0 - F.extra.w;
  m.glow = hue * on * body * (0.52 + 1.15 * bulb) * live + hue * inside * bulb * 0.030 * live;
  m.glow += vec3f(0.05, 0.14, 0.50) * line(0.5 - edge, 0.010) * 0.55 * (1.0 - F.extra.w * 0.8);
  return m;
}
fn seen_f(period: f32) -> f32 { return 1.0 - smoothstep(0.25, 0.6, FW / period); }
fn carpet(p: vec2f) -> Mat {
  // Overlapping scallops, woven in gold on oxblood; the pile leans where people walked.
  let s = 1.0; var q = p / s; let row = floor(q.y * 2.0); q.x += 0.5 * (row - 2.0 * floor(row * 0.5));
  let c = vec2f(fract(q.x) - 0.5, fract(q.y * 2.0) * 0.5);
  let r = length(vec2f(c.x, c.y)); let ring = abs(fract(r * 6.0) - 0.5); let ink = (1.0 - smoothstep(0.06, 0.13, ring)) * step(r, 0.5);
  let ray = (1.0 - smoothstep(0.03, 0.08, abs(fract(atan2(c.x, c.y) * 3.2) - 0.5))) * step(r, 0.5) * step(0.12, r) * 0.5;
  let pile = nzA(flat3(p), 5.0); let lean = nzA(flat3(p), 0.42); let tuft = nzB(flat3(p), 4.0); let k = saturate(ink + ray) * 0.8;
  var m: Mat; m.base = mix(vec3f(0.115, 0.009, 0.016), vec3f(0.34, 0.185, 0.060), k) * (0.45 + 0.55 * tuft.a + 0.5 * pile.a) * (0.62 + 0.7 * lean.a);
  m.rough = 0.95; m.metal = 0.0; m.n = tilt(pile.xz * 0.45 + lean.xz * 0.10 + (vec2f(tuft.a, tuft.r) - 0.5) * 0.35); m.gloss = 0.0; m.fuzz = 1.6; m.cave = saturate(0.6 - pile.a) * 0.8; return m;
}
fn asphalt(p: vec2f) -> Mat {
  let stone = nzB(flat3(p), 1.6); let n = nzA(flat3(p), 2.6); let low = nzA(flat3(p), 0.12); let wet = smoothstep(0.46, 0.57, low.a + (n.a - 0.5) * 0.10); let t = F.eye.w;
  var ripple = vec2f(0);
  for (var i = 0; i < 3; i++) {
    let s = 1.5 + f32(i) * 0.7; let g = floor(p * s + f32(i) * 0.37); let h = hash22(g + f32(i) * 19.0); let age = fract(t * 1.05 + h.x); let c = (g - f32(i) * 0.37 + 0.25 + 0.5 * h.yx) / s;
    let d = p - c; let l = length(d); let w = sin((l - age * 0.42) * 70.0) * exp(-sq((l - age * 0.42) * 22.0)) * (1.0 - age); ripple += d / max(l, 0.001) * w;
  }
  let crack = 1.0 - smoothstep(0.0, 0.05, nzB(flat3(p) + n.rgb * 0.05, 0.09).g);
  var m: Mat; m.base = mix(vec3f(0.034, 0.033, 0.037) * (0.35 + 0.6 * n.a + 0.5 * (1.0 - stone.r)) * (1.0 - crack * 0.7), vec3f(0.008, 0.009, 0.013), wet);
  m.rough = mix(0.50 + 0.25 * stone.r, 0.035, wet); m.metal = 0.0; m.gloss = wet * 0.95 + 0.10; m.cave = crack * 0.6 * (1.0 - wet);
  m.n = tilt((n.xz * 0.26 + (vec2f(stone.r, stone.a) - 0.5) * 0.40) * (1.0 - wet * 0.985) + ripple * 0.20 * wet); return m;
}
fn wood(p: vec2f) -> Mat {
  // Herringbone.
  let w = 0.16; let q = vec2f(p.x + p.y, p.x - p.y) * 0.7071 / w; let n = 5.0;
  let i = floor(q); let k = (i.x - i.y) - floor((i.x - i.y) / (2.0 * n)) * 2.0 * n; var u: f32; var v: f32; var id: vec2f; var along: vec2f;
  if (k < n) { u = q.x - i.x + k; v = fract(q.y); id = vec2f(i.x - k, i.y); along = vec2f(0.7071, 0.7071); } else { u = q.y - i.y + (2.0 * n - 1.0 - k); v = fract(q.x); id = vec2f(i.x, i.y - (2.0 * n - 1.0 - k)) + 71.0; along = vec2f(0.7071, -0.7071); }
  let h = hash21(id); let h2 = hash22(id + 3.0); let across = vec2f(along.y, -along.x); let gr = nzA(vec3f(u * 0.05 + h * 9.0, h * 5.0, v * 0.30 + h * 3.0), 1.0); let ring = abs(fract(gr.a * 6.0) - 0.5) * 2.0; let pore = nzB(vec3f(u * 0.04, h * 7.0, v * 0.4), 1.0).a;
  let e = vec2f(min(v, 1.0 - v), min(u, n - u)); let gap = max(line(e.x, 0.03), line(e.y, 0.03)); let round = (1.0 - smoothstep(0.02, 0.14, e.x)) * sign(v - 0.5);
  var m: Mat; m.base = mix(vec3f(0.070, 0.026, 0.012), vec3f(0.24, 0.108, 0.044), saturate(ring * 0.55 + h * 0.5) * (0.7 + 0.5 * pore)) * (1.0 - gap * 0.85);
  let d = wear(p); m.rough = 0.19 + 0.12 * (1.0 - ring) + d * 0.30; m.metal = 0.0; m.n = tilt(across * round * 0.22 + (h2 - 0.5) * 0.045 + across * gr.z * 0.05); m.gloss = 0.75; m.cave = gap * 0.7; return m;
}
fn stage(p: vec2f) -> Mat {
  var m: Mat; let s = abs(fract(p.x * 2.0) - 0.5); let d = wear(p); m.base = vec3f(0.014, 0.014, 0.019); let gap = line(0.5 - s, 0.012); m.rough = 0.12 + 0.3 * gap + d * 0.25; m.metal = 0.0; m.n = tilt(nzA(flat3(p), 1.4).xz * 0.012 + vec2f(gap * 0.3, 0.0)); m.gloss = 0.85; m.cave = gap * 0.6;
  m.glow = vec3f(0.10, 0.30, 1.0) * line(p.y - 12.32, 0.03) * (0.6 + 2.2 * F.player.w); return m;
}
fn floor_mat(p: vec2f, k: f32) -> Mat {
  if (k < 0.5) { return marble(p); } if (k < 1.5) { return dance(p); } if (k < 2.5) { return carpet(p); }
  if (k < 3.5) { return asphalt(p); } if (k < 4.5) { return wood(p); } return stage(p);
}
/// The room below the floor. Things touching it reflect sharply; the further up they are, the more a rough surface smears them.
fn mirrored(clip: vec2f, n: vec3f, rough: f32) -> vec3f {
  if (F.opts.x < 0.5) { return vec3f(0); }
  let uv = clip * F.size.zw; let far = saturate(textureSampleLevel(mirror, lin, uv, 2.0).a * 0.45); let at = uv + n.xz * vec2f(0.10, 0.14) * (0.25 + far);
  let l = saturate(rough * 2.4) * mix(1.2, 4.0, far); return textureSampleLevel(mirror, lin, at, l).rgb;
}
fn wave(p: vec2f) -> vec2f {
  let t = F.eye.w; var g = vec2f(0); for (var i = 0; i < 6; i++) { let f = f32(i); let a = f * 2.399 + 0.6; let d = vec2f(cos(a), sin(a)); let k = 3.2 * pow(1.45, f); g += d * cos(k * dot(d, p) + sqrt(k) * t * 1.3 + f * 1.7) * 0.014; }
  g += nzA(vec3f(p.x + t * 0.05, t * 0.07, p.y - t * 0.04), 0.9).xz * 0.055;
  // Rings around everyone wading, stronger the faster they go.
  for (var i = 0; i < 12; i++) { let w = F.waders[i]; if (w.w < 0.0) { break; } let d = p - w.xy; let r = length(d); if (r > 2.6) { continue; } g += d / max(r, 0.05) * cos(r * 20.0 - t * 10.0) * exp(-r * 1.7) * smoothstep(0.08, 0.3, r) * (0.05 + 0.42 * w.z); }
  return g;
}
fn water(p: vec3f, id: u32, clip: vec2f) -> vec4f {
  let k = id * 6u; let lo = vec2f(inst[k].w, inst[k + 2u].w); let hi = lo + vec2f(inst[k].x, inst[k + 2u].z); let v = normalize(F.eye.xyz - p); let g = wave(p.xz); let n = tilt(g);
  // Look through the surface to a mosaic floor two hands down.
  let r = refract(-v, n, 0.75); let deep = 0.42; let run = deep / max(-r.y, 0.3); let q = p.xz + r.xz * run; let t = q / 0.20; let c = floor(t); let f = abs(fract(t) - 0.5); let see = seen_f(0.20); let grout = mix(0.16, smoothstep(0.42, 0.47, max(f.x, f.y)) * 0.75, see); let h = hash22(c);
  let band = abs(fract(length(vec2f(fract(q.x / 1.5) - 0.5, fract(q.y / 1.5) - 0.5)) * 4.0) - 0.5) * 2.0; var tile = mix(vec3f(0.02, 0.17, 0.25), vec3f(0.05, 0.30, 0.38), h.x); tile = mix(tile, vec3f(0.55, 0.36, 0.12), smoothstep(0.80, 0.92, band + (h.y - 0.5) * 0.15) * 0.7); tile = mix(tile, vec3f(0.02, 0.06, 0.08), grout);
  let net = caustic(q * 0.95, F.eye.w); let e = min(min(q.x - lo.x, hi.x - q.x), min(q.y - lo.y, hi.y - q.y)); let wall = smoothstep(-0.02, 0.05, e); let lamp = exp(-max(e, 0.0) * 1.7);
  var s: Surf; s.p = vec3f(q.x, 0.0, q.y); s.v = v; s.n = tilt((h - 0.5) * 0.06); s.base = tile; s.rough = 0.6; s.cap = 3.0;
  var below = shade(s, false) * (0.45 + 0.8 * net) + tile * POOL_LIGHT * pool_glow() * (0.22 + 1.25 * net) * (0.45 + 1.5 * lamp) * 1.25;
  below = mix(vec3f(0.002, 0.02, 0.03), below, wall) * exp(-vec3f(1.5, 0.28, 0.20) * run * 1.5) + vec3f(0.0, 0.010, 0.016) * pool_glow();
  var top: Surf; top.p = p; top.n = n; top.v = v; top.base = vec3f(0.0); top.rough = 0.05; top.cap = 60.0;
  let fr = 0.02 + 0.98 * pow(1.0 - saturate(dot(n, v)), 5.0); var c2 = below * (1.0 - fr) + shade(top, true) + mirrored(clip, n * vec3f(1.6, 1, 1.6), 0.02) * (fr * 1.5 + 0.16);
  // A brass lip holds it in.
  let rim = min(min(p.x - lo.x, hi.x - p.x), min(p.z - lo.y, hi.y - p.z)); if (rim < 0.045 && edge_outer(p.xz)) { var b: Surf; b.p = p; b.v = v; b.n = tilt(vec2f(0)); b.base = vec3f(0.55, 0.36, 0.15); b.metal = 1.0; b.rough = 0.28; b.cap = 6.0; c2 = shade(b, true); }
  return vec4f(c2, 0.05);
}
/// Pools that touch share water; only the outside of the group gets a lip.
fn edge_outer(p: vec2f) -> bool {
  for (var k = 0; k < 4; k++) { let q = p + array<vec2f, 4>(vec2f(0.06, 0), vec2f(-0.06, 0), vec2f(0, 0.06), vec2f(0, -0.06))[k]; var wet = false; for (var i = 0; i < 6; i++) { let r = F.pools[i]; if (q.x > r.x && q.x < r.z && q.y > r.y && q.y < r.w) { wet = true; } } if (!wet) { return true; } } return false;
}
@fragment fn fs(i: Fout) -> @location(0) vec4f {
  begin(i.p, i.clip.xy); let kind = inst[i.id * 6u + 4u].w; if (kind > 5.5) { return water(i.p, i.id, i.clip.xy); }
  let m = floor_mat(i.p.xz, kind);
  var s: Surf; s.p = i.p; s.n = m.n; s.v = normalize(F.eye.xyz - i.p); s.base = m.base; s.rough = m.rough; s.metal = m.metal; s.cap = 2.2; s.fuzz = m.base * m.fuzz; s.cave = m.cave; calm(&s);
  var c = shade(s, true) + m.glow;
  let f = 0.045 + 0.955 * pow(1.0 - saturate(dot(s.n, s.v)), 5.0);
  // Polished stone reflects more than physics says it should. This is a movie.
  let k = m.gloss * (f * 1.9 + 0.20) * (1.0 - smoothstep(0.22, 0.62, m.rough)) * (1.0 - m.cave);
  c += mirrored(i.clip.xy, m.n, m.rough) * mix(vec3f(1), s.base * 3.0, m.metal) * k;
  return vec4f(c, dot(m.base, vec3f(0.33)));
}

// ── decals: blood, scorch and glitter, shaded as wet film on the floor ──
@group(2) @binding(1) var<storage, read> decals: array<vec4f>;
struct Dout { @builtin(position) clip: vec4f, @location(0) p: vec3f, @location(1) uv: vec2f, @location(2) @interpolate(flat) id: u32 };
@vertex fn vs_decal(@builtin(vertex_index) vi: u32, @builtin(instance_index) id: u32) -> Dout {
  let q = array<vec2f, 6>(vec2f(-1, -1), vec2f(-1, 1), vec2f(1, -1), vec2f(1, -1), vec2f(-1, 1), vec2f(1, 1))[vi];
  let a = decals[id * 3u]; let y = decals[id * 3u + 2u].x; let s = sin(y); let c = cos(y); let r = a.w * 1.35;
  var o: Dout; o.p = vec3f(a.x + (q.x * c + q.y * s) * r, 0.012 + f32(id % 16u) * 0.0002, a.z + (q.y * c - q.x * s) * r);
  o.clip = P.vp * vec4f(o.p, 1); o.clip.z -= 0.00008 * o.clip.w; o.uv = q * 1.35; o.id = id; return o;
}
@fragment fn fs_decal(i: Dout) -> @location(0) vec4f {
  begin(i.p, i.clip.xy);
  let c = decals[i.id * 3u + 1u]; let k = decals[i.id * 3u + 2u]; let seed = k.z * 57.0;
  var a = 0.0; var s: Surf; s.p = i.p; s.v = normalize(F.eye.xyz - i.p); s.n = vec3f(0, 1, 0); s.metal = 0.0; s.cap = 6.0;
  if (k.y > 2.5) {
    // Crushed glass: sparse glints that wink as the camera moves.
    let g = i.uv * decals[i.id * 3u].w * 22.0; let cell = floor(g); let h = hash22(cell + seed); let d = length(fract(g) - 0.5 - (h - 0.5) * 0.6);
    let fall = 1.0 - smoothstep(0.2, 1.1, length(i.uv)); let on = step(1.0 - fall * 0.34, h.x) * (1.0 - smoothstep(0.10, 0.16, d)); if (on < 0.05) { discard; }
    let tilt = normalize(vec3f(h.x - 0.5, 1.6, h.y - 0.5)); s.n = tilt; s.base = c.rgb * 0.35; s.rough = 0.10; return vec4f(shade(s, true) * 1.6, on * 0.85);
  }
  let ang = atan2(i.uv.y, i.uv.x); let l = length(i.uv);
  if (k.y < 0.5) {
    // Directional spatter along +y.
    let st = vec2f(i.uv.x * (1.5 - i.uv.y * 0.35), i.uv.y * 0.72); let r = length(st); let n = fbm(vec2f(ang * 1.7 + seed, r * 2.0 + seed));
    a = 1.0 - smoothstep(0.30 + n * 0.55, 0.36 + n * 0.58, r);
    let g = i.uv * 6.0 + seed; let h = hash22(floor(g)); a = max(a, step(0.72, h.x) * (1.0 - smoothstep(0.12, 0.26, length(fract(g) - 0.5) + (1.0 - h.y) * 0.1)) * (1.0 - smoothstep(0.7, 1.2, l)));
  } else { let n = fbm(vec2f(cos(ang), sin(ang)) * 1.6 + seed); a = 1.0 - smoothstep(0.62 + n * 0.45, 0.68 + n * 0.45, l); }
  a *= c.a * F.opts2.z; if (a < 0.02) { discard; }
  s.base = c.rgb; s.rough = 0.14;
  let wob = vec3f((fbm(i.p.xz * 9.0) - 0.5) * 0.10, 1, (fbm(i.p.xz * 9.0 + 4.0) - 0.5) * 0.10); s.n = normalize(wob);
  return vec4f(shade(s, true) + mirrored(i.clip.xy, s.n, 0.12) * 0.22, a);
}
