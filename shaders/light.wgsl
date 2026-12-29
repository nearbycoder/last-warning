@group(0) @binding(5) var spotMap: texture_depth_2d;
@group(0) @binding(6) var sunMap: texture_depth_2d;
@group(0) @binding(7) var cmp: sampler_comparison;
@group(0) @binding(8) var lin: sampler;
@group(0) @binding(9) var noiseA: texture_3d<f32>;
@group(0) @binding(10) var noiseB: texture_3d<f32>;
@group(0) @binding(11) var rep: sampler;

// Set once per fragment: where on screen we are, and how many metres one pixel covers there.
var<private> PX: vec2f;
var<private> FW: f32;
fn begin(p: vec3f, clip: vec2f) { PX = clip; FW = length(F.eye.xyz - p) * 2.0 * F.up.w * F.size.w * select(1.0, 2.0, P.flags.x == 1.0); }
fn lod(s: f32) -> f32 { return max(log2(FW * s * f32(textureDimensions(noiseA).x)), 0.0); }
// `s` is tiles per metre. Mips do the anti-aliasing, so distant bumps fade instead of sparkling.
fn nzA(p: vec3f, s: f32) -> vec4f { let t = textureSampleLevel(noiseA, rep, p * s, lod(s)); return vec4f(t.rgb * 2.0 - 1.0, t.a); }
fn nzB(p: vec3f, s: f32) -> vec4f { return textureSampleLevel(noiseB, rep, p * s, lod(s)); }
fn ign(p: vec2f) -> f32 { return fract(52.9829189 * fract(dot(p, vec2f(0.06711056, 0.00583715)))); }
fn vogel(i: i32, n: i32, a: f32) -> vec2f { let r = sqrt((f32(i) + 0.5) / f32(n)); let t = f32(i) * 2.39996 + a; return vec2f(cos(t), sin(t)) * r; }

struct Light { p: vec3f, r: f32, c: vec3f, spot: f32, d: vec3f, outer: f32, inner: f32, shadow: f32, fog: f32 };
fn light_at(i: u32) -> Light {
  let a = lights[i * 4u]; let b = lights[i * 4u + 1u]; let c = lights[i * 4u + 2u]; let d = lights[i * 4u + 3u];
  return Light(a.xyz, a.w, b.xyz, b.w, c.xyz, c.w, d.x, d.y, d.z);
}
// Percentage-closer soft shadows: look for what blocks the lamp, and blur by how far behind it we stand.
fn spot_shadow(l: Light, p: vec3f, soft: bool) -> f32 {
  if (l.shadow < 0.0 || F.opts.y < 0.5) { return 1.0; }
  let s = u32(l.shadow);
  let q = F.spotVP[s] * vec4f(p, 1);
  if (q.w <= 0.0) { return 1.0; }
  let n = q.xyz / q.w;
  if (any(abs(n.xy) > vec2f(0.995))) { return 1.0; }
  let tile = vec2f(f32(s & 1u), f32(s >> 1u)) * 0.5;
  let uv = tile + vec2f(n.x * 0.5 + 0.5, 0.5 - n.y * 0.5) * 0.5;
  if (!soft) { return textureSampleCompareLevel(spotMap, cmp, uv, n.z - 0.0004); }
  let size = vec2f(textureDimensions(spotMap)); let t = 1.0 / size; let near = 0.35; let far = l.r + 2.0; let lo = tile + t; let hi = tile + 0.5 - t;
  let turn = ign(PX) * 6.2832; let zr = q.w; let wide = 0.25 / tan(min(acos(clamp(l.outer, -1.0, 1.0)) + 0.03, 1.3)); let bulb = 0.17;
  var zb = 0.0; var hits = 0.0; let seek = bulb * wide / zr * 1.6 + t.x * 2.0; let nb = select(6, 12, F.opts.w > 1.5);
  for (var i = 0; i < nb; i++) { let d = textureLoad(spotMap, vec2i(clamp(uv + vogel(i, nb, turn) * seek, lo, hi) * size), 0); if (d < n.z - 0.0012) { zb += near * far / (far - d * (far - near)); hits += 1.0; } }
  if (hits < 0.5) { return 1.0; }
  zb /= hits; let pen = clamp(bulb * (zr - zb) / zb * wide / zr, t.x * 1.2, 0.03); let nt = select(9, 20, F.opts.w > 1.5); var a = 0.0;
  for (var i = 0; i < nt; i++) { a += textureSampleCompareLevel(spotMap, cmp, clamp(uv + vogel(i, nt, turn) * pen, lo, hi), n.z - 0.0005 - pen * 0.02); }
  return a / f32(nt);
}
fn sun_shadow(p: vec3f) -> f32 {
  if (F.opts.y < 0.5) { return 1.0; }
  let n = (F.sunVP * vec4f(p, 1)).xyz;
  if (any(abs(n.xy) > vec2f(0.99))) { return 1.0; }
  let uv = vec2f(n.x * 0.5 + 0.5, 0.5 - n.y * 0.5); let size = vec2f(textureDimensions(sunMap)); let t = 1.0 / size.x; let turn = ign(PX + 11.0) * 6.2832;
  var zb = 0.0; var hits = 0.0; let nb = select(5, 10, F.opts.w > 1.5);
  for (var i = 0; i < nb; i++) { let d = textureLoad(sunMap, vec2i((uv + vogel(i, nb, turn) * 0.011) * size), 0); if (d < n.z - 0.003) { zb += d; hits += 1.0; } }
  if (hits < 0.5) { return 1.0; }
  let pen = clamp((n.z - zb / hits) * 49.0 * 0.10 / 40.0, t * 1.4, 0.014); let nt = select(8, 18, F.opts.w > 1.5); var a = 0.0;
  for (var i = 0; i < nt; i++) { a += textureSampleCompareLevel(sunMap, cmp, uv + vogel(i, nt, turn) * pen, n.z - 0.0018 - pen * 0.12); }
  return a / f32(nt);
}
fn reach(l: Light, d2: f32) -> f32 { let q = d2 / (l.r * l.r); let w = saturate(1.0 - q * q); return w * w / (d2 + 0.35); }
fn cone(l: Light, L: vec3f) -> f32 { if (l.spot < 0.5) { return 1.0; } let c = saturate((dot(-L, l.d) - l.outer) / max(l.inner - l.outer, 0.001)); return c * c; }

struct Surf {
  p: vec3f, n: vec3f, v: vec3f, base: vec3f, rough: f32, metal: f32, cap: f32,
  sub: vec3f,   // how far each colour travels under the surface: softens and tints the terminator
  thin: f32,    // light that comes out of the far side
  fuzz: vec3f,  // velvet and wool: fibres catching light at the edge
  rim: f32,     // extra Fresnel edge from lights behind
  cave: f32,    // baked-in cavity, 1 open .. 0 deep
};
fn ggx(s: Surf, L: vec3f, rad: vec3f) -> vec3f {
  let nd = dot(s.n, L); let nl = saturate(nd); let H = normalize(L + s.v); let nh = saturate(dot(s.n, H)); let vh = saturate(dot(s.v, H)); let nv = max(dot(s.n, s.v), 0.02);
  let f0 = mix(vec3f(0.04), s.base, s.metal); let Fr = f0 + (1.0 - f0) * pow(1.0 - vh, 5.0);
  let q = 1.0 + s.sub; var c = s.base * (1.0 - s.metal) * (1.0 - Fr) / PI * saturate((nd + s.sub) / (q * q));
  if (s.thin > 0.0) { let b = saturate(dot(s.v, -normalize(L + s.n * 0.4))); c += s.base * (0.25 + 2.2 * b * b * b) * s.thin * saturate(0.4 - nd) / PI; }
  if (nl > 0.0) {
    let a = max(s.rough * s.rough, 0.003); let a2 = a * a; let d = nh * nh * (a2 - 1.0) + 1.0; let D = a2 / (PI * d * d);
    let k = a * 0.5 + 0.02; let G = 0.25 / ((nl * (1.0 - k) + k) * (nv * (1.0 - k) + k)); c += min(D * G, s.cap) * Fr * nl;
    let sh = 1.0 - nh * nh; c += s.fuzz * (sh * sh * 0.72 / (nl + nv - nl * nv + 0.05)) * nl * 0.25;
  }
  if (s.rim > 0.0) { let e = 1.0 - nv; c += (0.25 + s.base) * s.rim * e * e * e * saturate(0.35 - dot(L, s.v) * 0.65) * saturate(nd + 0.5); }
  return c * rad;
}
// A made-up room for metals and lacquer to reflect: dark, with a few long coloured strips.
fn studio(r: vec3f, rough: f32, metal: f32) -> vec3f {
  let w = mix(0.05, 0.5, rough);
  let a = exp(-sq((r.y - 0.55) / w)) * smoothstep(-0.4, 0.8, r.x);
  let b = exp(-sq((r.y - 0.42) / w)) * smoothstep(-0.4, 0.8, -r.x);
  let c = exp(-sq((r.y - 0.80) / (w * 1.3)));
  var e = vec3f(0.024, 0.028, 0.046) * (r.y * 0.5 + 0.5);
  e += (vec3f(0.55, 0.05, 0.09) * a + vec3f(0.05, 0.16, 0.55) * b + vec3f(0.34, 0.21, 0.11) * c) * mix(0.60, 0.14, rough) * (1.0 - 0.8 * F.extra.w);
  // Mirror facets catch scattered lamps: each tiny cell of the room is either lit or not.
  if (rough < 0.08 && metal > 0.9) {
    let q = floor(r * 7.0); let h = fract(sin(dot(q, vec3f(12.99, 78.23, 37.72))) * 43758.5);
    let g = fract(h * 37.0); let tone = select(select(vec3f(0.12, 0.35, 1.0), vec3f(1.0, 0.10, 0.22), g > 0.4), vec3f(1.0, 0.85, 0.66), g > 0.7);
    e += tone * (0.10 + 2.6 * pow(h, 7.0)) * (0.6 + 0.6 * F.player.w) * (1.0 - F.extra.w);
  }
  return e;
}

// ── water ──
// Caustics: light gathers along the seams between swells. Two drifting cell patterns, read as slices through
// the noise volume, and kept only where their seams agree; each colour bends a little differently.
fn seam(p: vec2f, t: f32, s: f32) -> f32 { let g = textureSampleLevel(noiseB, rep, vec3f(p.x, t, p.y) * s, max(lod(s) - 0.5, 0.0)).g; return pow(saturate(1.0 - g * 1.15), 5.0); }
fn caustic(p: vec2f, t: f32) -> vec3f {
  let w = nzA(vec3f(p.x, t * 0.12, p.y), 0.20).rgb * 0.55; let q = p + w.xz; var c: vec3f;
  for (var i = 0; i < 3; i++) { let o = f32(i) * 0.022; let a = seam(q + o, t * 0.20, 0.21); let b = seam(vec2f(q.y, -q.x) * 1.13 + 2.0 - o, 4.0 - t * 0.17, 0.27); c[i] = a * 0.55 + b * 0.35 + a * b * 3.0; }
  return c * 1.7;
}
fn pool_glow() -> f32 { return (0.70 + 0.45 * F.player.w) * (1.0 - F.extra.w * 0.92); }
const POOL_LIGHT = vec3f(0.05, 0.62, 0.95);
/// Light thrown back out of the pools: a moving net on anything that stands near one.
fn pool_light(s: Surf) -> vec3f {
  var c = vec3f(0);
  for (var i = 0; i < 6; i++) {
    let r = F.pools[i]; if (r.z <= r.x) { break; }
    let near = clamp(s.p.xz, r.xy, r.zw); let to = vec3f(near.x - s.p.x, -0.35 - s.p.y, near.y - s.p.z); let out = length(to.xz); let f = exp(-out * 1.25 - max(s.p.y, 0.0) * 0.95); if (f < 0.02) { continue; }
    let L = normalize(to); let nl = saturate(dot(s.n, L) * 0.6 + 0.34); let q = s.p.xz * 0.9 + vec2f(0.62, 0.74) * s.p.y;
    c += POOL_LIGHT * (0.25 + 1.5 * caustic(q, F.eye.w)) * nl * f;
  }
  return c * s.base * (1.0 - s.metal * 0.5) * pool_glow() * 0.85;
}

fn shade(s0: Surf, full: bool) -> vec3f {
  var s = s0; var c = vec3f(0); let cave = 1.0 - s.cave;
  let f0 = mix(vec3f(0.04), s.base, s.metal);
  let nv = saturate(dot(s.n, s.v));
  let amb = mix(vec3f(0.050, 0.028, 0.034), vec3f(0.050, 0.058, 0.098), s.n.y * 0.5 + 0.5) * (1.0 - 0.45 * F.extra.w);
  let matte = s.base * (1.0 - s.metal);
  c += (matte + s.fuzz * 0.3) * amb * cave;
  let Fr = f0 + (max(vec3f(1.0 - s.rough), f0) - f0) * pow(1.0 - nv, 5.0);
  if (full) { c += studio(reflect(-s.v, s.n), s.rough, s.metal) * Fr * cave; }
  let L0 = -F.sun.xyz; let ns = dot(s.n, L0);
  if (ns > 0.0 || s.sub.x > 0.0) { var sh = 1.0; if (full) { sh = sun_shadow(s.p + s.n * 0.03); } c += ggx(s, L0, vec3f(0.42, 0.56, 1.0) * F.sun.w * sh * (1.0 - 0.6 * F.extra.w)); }
  let cell = vec2u(clamp(s.p.xz * 0.5, vec2f(0), vec2f(27.0, 19.0)));
  let base = (cell.y * 28u + cell.x) * GRID_CAP; var fill = vec3f(0);
  for (var i = 0u; i < GRID_CAP; i++) {
    let id = grid[base + i]; if (id < 0.0) { break; }
    let l = light_at(u32(id)); let to = l.p - s.p; let d2 = dot(to, to); if (d2 > l.r * l.r) { continue; }
    let L = to * inverseSqrt(d2); let at = reach(l, d2); let k = cone(l, L);
    // What a lamp puts into the room comes back softly from everywhere.
    fill += l.c * min(at, 0.5) * (0.35 + 0.65 * k) * (0.6 + 0.4 * dot(s.n, L));
    if (k <= 0.0) { continue; }
    var sh = 1.0; if (full && l.shadow >= 0.0) { sh = spot_shadow(l, s.p + s.n * 0.025, true); }
    c += ggx(s, L, l.c * at * k * sh);
  }
  c += (matte + s.fuzz * 0.25) * fill * 0.042 * cave + s.base * s.metal * fill * 0.030 * cave;
  c += pool_light(s);
  return c;
}
