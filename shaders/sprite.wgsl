// Everything that burns, drifts, splashes or cuts. One quad each, premultiplied (alpha 0 adds light).
// Kinds live in engine/physics/particles.blood; the fraction of `kind` is a seed that stays with its particle.
@group(2) @binding(0) var<storage, read> sp: array<vec4f>;
struct Sout {
  @builtin(position) clip: vec4f, @location(0) uv: vec2f, @location(1) c: vec3f, @location(2) a: f32,
  @location(3) @interpolate(flat) kind: i32, @location(4) @interpolate(flat) seed: f32, @location(5) @interpolate(flat) v: vec3f, @location(6) y: f32,
};
const SPARK = 0; const SMOKE = 1; const GLOW = 2; const DROP = 3; const RING = 4; const FLASH = 5; const TRACER = 6; const LINE = 7; const DUST = 8;
const SHADE = 9; const TELL = 10; const SLASH = 11; const SIGN = 12; const BULLET = 13; const LASER = 14; const SPLASH = 15; const MIST = 16; const BEAD = 17; const TRAIL = 18; const GLINT = 19;

fn glow_at(p: vec3f) -> vec3f {
  var c = vec3f(0.05, 0.06, 0.09); let cell = vec2u(clamp(p.xz * 0.5, vec2f(0), vec2f(27.0, 19.0))); let b = (cell.y * 28u + cell.x) * GRID_CAP;
  for (var i = 0u; i < GRID_CAP; i++) { let id = grid[b + i]; if (id < 0.0) { break; } let l = light_at(u32(id)); let to = l.p - p; let d2 = dot(to, to); if (d2 < l.r * l.r) { c += l.c * reach(l, d2) * cone(l, normalize(to)) * 0.22; } }
  return c;
}
fn nt(p: vec3f) -> f32 { return textureSampleLevel(noiseA, rep, p, 0.0).a; }
fn turn(p: vec2f, a: f32) -> vec2f { let c = cos(a); let s = sin(a); return vec2f(p.x * c - p.y * s, p.x * s + p.y * c); }

@vertex fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) id: u32) -> Sout {
  let q = array<vec2f, 6>(vec2f(-1, -1), vec2f(1, -1), vec2f(-1, 1), vec2f(-1, 1), vec2f(1, -1), vec2f(1, 1))[vi];
  let a = sp[id * 3u]; let b = sp[id * 3u + 1u]; let v = sp[id * 3u + 2u]; let k = i32(floor(v.w)); var o: Sout;
  o.uv = q; o.kind = k; o.seed = fract(v.w); o.c = b.rgb; o.a = b.a; o.v = v.xyz;
  var p = a.xyz; let eye = F.eye.xyz - p; let far = length(eye); let view = eye / far; let px = far * 2.0 * F.up.w * F.size.w * 0.75;
  let l = max(length(v.xyz), 0.001); let d = select(vec3f(0, 1, 0), v.xyz / l, l > 0.01); var side = cross(d, view); side = side / max(length(side), 0.05);
  switch (k) {
    // Streaks follow their own velocity and never thin out below a pixel: they dim instead.
    case 0, 3, 17: { let w = a.w * select(0.5, 0.9, k != SPARK); let wide = max(w, px); o.c *= w / wide; p += d * q.y * a.w * (1.0 + l * select(1.1, 0.35, k != SPARK)) + side * q.x * wide; }
    case 6, 7, 14, 18: { let w = a.w * 2.2; let wide = max(w, px); if (k != LASER) { o.c *= w / wide; } p += d * (q.y * 0.5 + 0.5) * l + side * q.x * wide; }
    // Flash space: x runs down the barrel in flash lengths, y across.
    case 5: { let x = q.y * 0.70 + 0.40; let y = q.x * a.w / l; o.uv = vec2f(x, y); p += d * x * l + side * y * l + view * 0.04; }
    case 4, 9, 12, 15: { p += vec3f(q.x, 0, q.y) * a.w; }
    case 11: {
      let f = vec3f(sin(v.x), 0, cos(v.x)); let s = vec3f(f.z * cos(v.y), sin(v.y), -f.x * cos(v.y)); p += (s * q.x + f * q.y) * a.w;
    }
    default: {
      let r = o.seed * 6.28 + select(0.0, v.z * (o.seed - 0.5), k == SMOKE || k == DUST || k == MIST); var e = q; if (k != TELL && k != BULLET && k != GLINT) { e = turn(q, r); }
      e.y *= select(1.0, 0.72, k == DUST); p += (F.right.xyz * e.x + F.up.xyz * e.y) * a.w; if (k == GLOW) { p += view * 0.25; } if (k == TELL || k == BULLET) { p += view * 0.45; }
    }
  }
  if (k == SMOKE || k == DUST) { let g = glow_at(a.xyz); o.c = b.rgb * (g / (1.0 + 0.45 * max(g.r, max(g.g, g.b))) + v.y * vec3f(1.0, 0.55, 0.25)); } if (k == MIST) { o.c = b.rgb * (0.35 + glow_at(a.xyz)); }
  o.y = p.y;
  if (P.flags.x == 1.0) { p.y = -p.y; if (k == RING || k == SHADE || k == SIGN || k == SPLASH) { p.y = -50.0; } }
  o.clip = P.vp * vec4f(p, 1); return o;
}

/// One torn tongue of flame leaving the origin at `ang`.
fn jet(p: vec2f, ang: f32, len: f32, wide: f32, seed: f32, tear: f32) -> f32 {
  let q = turn(p, -ang); let x = q.x / len; if (x < 0.0 || x > 1.0) { return 0.0; }
  let n = nt(vec3f(q.x * 1.3 / wide * 0.08 - seed * 3.0, q.y * 0.9, seed * 7.0)); let m = nt(vec3f(q.x * 2.1, q.y * 3.1 + seed * 5.0, seed * 3.0 + 0.4));
  let w = wide * (0.16 + 1.5 * sqrt(x)) * (1.0 - x * x); return max(1.0 - abs(q.y + (n - 0.5) * wide * 1.6 * x) / max(w, 0.0001) - (m - 0.22) * tear * (0.4 + x * 1.8), 0.0);
}
fn flash(i: Sout) -> vec4f {
  let class_ = i32(floor(i.a)); let t = saturate(fract(i.a) * 1.0101); let p = i.uv; let s = i.seed; var f = 0.0; let late = 1.0 - t;
  // The root burns out first, so the flame seems to leave the barrel.
  let q = vec2f(p.x - late * 0.16, p.y); let g = 0.55 + 0.45 * t;
  switch (class_) {
    case 0: { f = max(jet(q, 0.0, 0.95 * g, 0.115, s, 0.9), 0.8 * max(jet(q, 1.10, 0.34, 0.055, s + 0.3, 0.7), jet(q, -1.16, 0.30, 0.050, s + 0.6, 0.7))); }
    case 1: { f = max(jet(q, 0.0, 1.0 * g, 0.150, s, 1.1), max(max(jet(q, 1.36, 0.56, 0.060, s + 0.2, 0.9), jet(q, -1.42, 0.52, 0.060, s + 0.5, 0.9)), max(jet(q, 0.62, 0.40, 0.055, s + 0.7, 0.9), jet(q, -0.58, 0.44, 0.055, s + 0.9, 0.9)))); }
    case 2: { f = max(jet(q, (s - 0.5) * 0.2, 0.92 * g, 0.075, s, 0.8), max(jet(q, 0.42 + s * 0.1, 0.60, 0.052, s + 0.4, 0.8), jet(q, -0.46 + s * 0.1, 0.56, 0.052, s + 0.8, 0.8))); }
    case 3: { for (var k = 0; k < 7; k++) { let u = f32(k) - 3.0; let h = fract(s * 17.0 + f32(k) * 0.618); f = max(f, jet(q, u * 0.155 + (h - 0.5) * 0.10, (0.98 - abs(u) * 0.10 - h * 0.16) * g, 0.066 + h * 0.03, h, 1.3)); } }
    case 4: { f = max(jet(q, 0.0, 1.05 * g, 0.060, s, 0.6), max(max(jet(q, 0.78, 0.36, 0.036, s + 0.3, 0.5), jet(q, -0.78, 0.36, 0.036, s + 0.5, 0.5)), max(jet(q, 2.25, 0.24, 0.032, s + 0.7, 0.5), jet(q, -2.25, 0.24, 0.032, s + 0.9, 0.5)))); }
    default: {
      // Halo: no flame. Hoops of light run out along the barrel and widen as they go.
      var e = 0.0; for (var k = 0; k < 4; k++) { let u = fract(late * 0.9 + f32(k) * 0.25); let r = 0.10 + u * 0.32; let h = length(vec2f((p.x - u * 0.95) * 3.4, p.y)); e += exp(-sq((h - r) / 0.022)) * (1.0 - u) * 1.3; }
      let bolt = abs(p.y + (nt(vec3f(p.x * 0.9, s * 9.0, floor(late * 4.0) * 0.27)) - 0.5) * 0.34 * p.x); e += (0.012 / (bolt + 0.010)) * smoothstep(1.0, 0.5, p.x) * step(0.0, p.x); return vec4f((i.c * e + vec3f(1.2) * e * e * 0.35) * t, 0);
    }
  }
  let core = exp(-dot(p, p) * 120.0) * t; let hot = saturate(f * 1.5 - 0.72) + core; let body = smoothstep(0.0, 0.5, f);
  let deep = i.c * vec3f(1.0, 0.55, 0.30); return vec4f((mix(deep, i.c, saturate(f * 1.8)) * body + vec3f(1.0, 0.93, 0.78) * hot * hot * max(i.c.r, i.c.b) * 0.85) * (0.30 + 0.70 * t), 0);
}
/// Ink-stroke crescent. v: yaw, tilt, signed sweep; a: life left.
fn slash(i: Sout) -> vec4f {
  let r = length(i.uv); let th = atan2(i.uv.x, i.uv.y); let s = th / i.v.z + 0.5; let late = 1.0 - i.a; let head = smoothstep(-0.25, 1.0, late * 2.6) * 1.06;
  let back = head - s; if (back < 0.0 || s < 0.0 || s > 1.0 || r > 1.0) { return vec4f(0); }
  let n = nt(vec3f(r * 1.9, s * 0.10, i.seed * 5.0)); let thick = 0.03 + 0.27 * pow(sin(saturate(s) * PI), 1.3) * (1.0 - late * 0.6); let depth = (0.965 - r) / thick; if (depth > 1.0) { return vec4f(0); }
  let edge = smoothstep(-0.12, 0.03, depth); let body = pow(saturate(1.0 - depth), 1.7) * (0.35 + 1.1 * n); let rim = exp(-sq(depth * 9.0)); let fade = exp(-back * (1.6 + late * 4.0)) * saturate(i.a * 1.9) * smoothstep(0.0, 0.06, s);
  return vec4f((i.c * body + mix(i.c, vec3f(max(i.c.r, max(i.c.g, i.c.b))), 0.7) * rim * 1.5) * edge * fade, body * edge * fade * 0.18);
}
/// Signatures drawn flat at their height. v.x picks one: 0 the stopped clock of a perfect dodge, 1 the fan of a counter, 2 the sunburst of a finisher.
fn sign_(i: Sout) -> vec4f {
  let r = length(i.uv); if (r > 1.0) { return vec4f(0); } let late = 1.0 - i.a; let open = 1.0 - pow(i.a, 5.0); let w = 0.010 + 0.012 * i.a; var e = 0.0; let style = i32(i.v.x + 0.5);
  var th = atan2(i.uv.x, i.uv.y) - i.v.y; th -= 2.0 * PI * floor(th / (2.0 * PI) + 0.5);
  if (style == 0) {
    let R = 0.55 + 0.38 * open; e = exp(-sq((r - R) / w)) * 1.4 + exp(-sq((r - R * 0.80) / (w * 0.5))) * 0.5;
    let k = th / (2.0 * PI) * 60.0; let tick = abs(k - floor(k + 0.5)) * r * 0.105; let big = select(0.0, 1.0, abs(floor(k + 0.5) - 5.0 * floor(floor(k + 0.5) / 5.0 + 0.5)) < 0.1);
    let from_ = R * mix(0.93, 0.84, big); e += smoothstep(0.0085 + 0.006 * big, 0.002, tick) * step(from_, r) * step(r, R * 0.985) * (0.5 + big);
    // The hand runs backwards while time is held, leaving its sweep behind.
    let hand = -late * 7.5; var b = th - hand; b -= 2.0 * PI * floor(b / (2.0 * PI)); e += exp(-b * 1.7) * 0.42 * step(r, R * 0.80) * smoothstep(0.05, 0.5, r); e += smoothstep(0.012, 0.0, min(b, 2.0 * PI - b) * r) * step(r, R * 0.80);
  } else {
    let n = select(16.0, 24.0, style == 2); let k = th / (2.0 * PI) * n; let id = floor(k + 0.5); let off = abs(k - id); let alt = abs(id - 2.0 * floor(id * 0.5 + 0.25)); let long = mix(0.96, 0.62, step(0.5, alt)) * open; let foot = 0.16 + 0.55 * late * late;
    let ray = smoothstep(0.24 * (1.0 - 0.35 * r), 0.06, off) * smoothstep(long, long - 0.05, r) * smoothstep(foot, foot + 0.06, r); let inside = select(1.0, smoothstep(1.45, 1.25, abs(th)), style == 1);
    e = ray * (0.55 + 0.45 * step(alt, 0.5)) * inside + exp(-sq((r - open * 0.985) / w)) * inside * 0.7 + exp(-sq((r - open * 0.60) / (w * 0.6))) * inside * 0.5;
  }
  let fade = saturate(i.a * 1.7); return vec4f(mix(i.c, vec3f(max(i.c.r, i.c.b)), saturate(i.a * i.a * 1.4 - 0.85)) * e * fade, e * fade * 0.10);
}

@fragment fn fs(i: Sout) -> @location(0) vec4f {
  let r = length(i.uv); let x = 1.0 - abs(i.uv.x); let y = i.uv.y * 0.5 + 0.5; let gore = F.opts2.z;
  switch (i.kind) {
    case 0: { let head = pow(y, 1.6) * smoothstep(1.0, 0.86, y); let hot = saturate(i.a * 1.6 - 0.35); return vec4f(mix(i.c * vec3f(1.0, 0.42, 0.16), i.c + vec3f(1.6) * hot, saturate(i.a * 1.4)) * head * x * x * saturate(i.a * 2.4) * 1.9, 0); }
    case 1, 8, 16: {
      // Eroded by noise as it ages, so puffs come apart instead of fading as discs. Thin smoke has soft edges, stuffing keeps its shape; both thin out at the floor.
      let age = i.v.x; let q = i.uv * vec2f(1.0, 1.25 + 0.5 * i.seed); let n = nt(vec3f(q * 0.34 + i.seed * 7.0, i.seed * 3.0 + age * 0.22)); let m = nt(vec3f(q * 0.95 + n * 0.5 - i.seed * 5.0, age * 0.35 + i.seed));
      let shape = saturate(1.0 - r) * (0.25 + 1.5 * n) - (1.0 - m) * (0.22 + 0.34 * age); let a = smoothstep(0.0, mix(1.05, 0.40, saturate(i.a * 1.3)), shape) * i.a * smoothstep(-0.02, select(0.16, 0.05, i.kind == DUST), i.y); let round_ = 0.66 + 0.6 * saturate(i.uv.y * 0.4 + 0.30 + (n - 0.5) * 1.6);
      return vec4f(i.c * round_ * a, a) * select(1.0, gore, i.kind == MIST);
    }
    case 2: { return vec4f(i.c * pow(saturate(1.0 - r), 2.4) * i.a, 0); }
    case 3: { let a = 1.0 - smoothstep(0.62, 1.0, length(vec2f(i.uv.x, i.uv.y * mix(1.0, 1.35, y)))); let lit = smoothstep(0.42, 0.0, length(i.uv - vec2f(-0.22, 0.30))); return vec4f((i.c * (0.30 + 0.45 * y) + vec3f(0.55, 0.30, 0.30) * lit * lit * 0.6) * a, a) * gore; }
    case 4: { let w = 0.05 + 0.09 * i.a; let th = atan2(i.uv.y, i.uv.x); let n = nt(vec3f(cos(th), sin(th), i.seed * 5.0) * 0.30); return vec4f(i.c * (exp(-sq((r - 0.86) / w)) * (0.55 + 0.9 * n) + exp(-sq((r - 0.90) / (w * 0.25))) * 0.5) * i.a, 0); }
    case 5: { return flash(i); }
    // White-hot nose, colour behind it, a long thin tail.
    case 6: { let s = 1.0 - y; let nose = smoothstep(1.0, 0.93, y); let head = exp(-y * 9.0); let tail = pow(s, 2.6); return vec4f((i.c * tail * pow(x, 2.2) * 0.85 + mix(i.c, vec3f(max(i.c.r, i.c.b)), 0.6) * head * pow(x, 3.5) * 1.1) * nose * i.a, 0); }
    case 9: { let m = saturate(1.0 - r); return vec4f(0, 0, 0, m * m * i.a * 1.1); }
    // Attack about to land: a hard four-point star in a closing ring, on a dark ground so nothing bright can hide it.
    case 10: {
      let q = abs(i.uv); let star = saturate(1.0 - (pow(q.x, 0.52) + pow(q.y, 0.52)) * 1.02) * 3.0 + exp(-r * r * 42.0) * 1.6; let R = 0.34 + 0.58 * i.a; let ring = exp(-sq((r - R) / 0.035)) * smoothstep(0.0, 0.25, i.a); let e = star * saturate(i.a * 3.0) + ring * 0.9; let under = saturate(1.0 - r) * 0.62 * saturate(i.a * 3.0);
      return vec4f(i.c * e + vec3f(max(i.c.r, i.c.g)) * exp(-r * r * 90.0) * saturate(i.a * 3.0), under);
    }
    case 11: { return slash(i); }
    case 12: { return sign_(i); }
    // Enemy round: white pip, saturated body, dark collar.
    case 13: { let body = smoothstep(0.62, 0.30, r); let pip = smoothstep(0.34, 0.16, r); let halo = sq(saturate(1.0 - r)); return vec4f(i.c * (body * 0.85 + halo * 0.35) + vec3f(1.0, 0.92, 0.86) * pip * max(i.c.r, i.c.b), saturate(smoothstep(1.0, 0.45, r) * 0.62)); }
    case 14: { let core = pow(x, 6.0); let near = smoothstep(0.0, 0.02, y); return vec4f(i.c * (core * 1.5 + sq(x) * 0.25) * near * i.a, sq(x) * 0.30 * i.a); }
    // Water: a broken rim with a second ring chasing it.
    case 15: { let late = 1.0 - i.a; let th = atan2(i.uv.y, i.uv.x); let n = nt(vec3f(cos(th), sin(th), i.seed * 5.0) * 0.55); let R = 0.25 + 0.68 * (1.0 - i.a * i.a); let e = exp(-sq((r - R) / (0.035 + 0.05 * late))) * (0.35 + 1.1 * n) + exp(-sq((r - R * 0.62) / 0.03)) * 0.45 * n; return vec4f(i.c * e * i.a, e * i.a * 0.12); }
    case 17: { let a = smoothstep(1.0, 0.55, r); let lit = smoothstep(0.55, 0.0, length(i.uv - vec2f(-0.2, 0.35))); return vec4f(i.c * (0.25 + lit * 1.6) * a * saturate(i.a * 3.0), a * 0.22); }
    // Scorched air behind a round: breaks into wisps, then goes.
    case 18: { let n = nt(vec3f(y * length(i.v) * 0.45, i.seed * 9.0, i.a * 0.10)); let e = pow(x, 1.8) * i.a * i.a * smoothstep(0.0, 0.08, y) * smoothstep(1.0, 0.75, y) * smoothstep(0.62 - 0.5 * i.a, 0.9 - 0.4 * i.a, n + 0.25); return vec4f(i.c * e, e * 0.10); }
    case 19: { let q = abs(i.uv); let e = saturate(1.0 - (pow(q.x, 0.45) + pow(q.y, 0.45)) * 0.98) * 3.2 + exp(-r * r * 50.0); return vec4f(i.c * e * i.a, 0); }
    default: { return vec4f(i.c * x * x * i.a, 0); }
  }
}
