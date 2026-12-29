diagnostic(off, derivative_uniformity);
// Shared by every pass: frame uniforms, instance fetch, skinning, lighting.
struct Frame {
  vp: mat4x4f,
  eye: vec4f,      // xyz, time
  right: vec4f,    // xyz, tan(fov/2) * aspect
  up: vec4f,       // xyz, tan(fov/2)
  fwd: vec4f,      // xyz, blackout seconds
  player: vec4f,   // xyz, beat
  mood: vec4f,     // letterbox, pulse, slowness, low health
  sun: vec4f,      // direction, strength
  sunVP: mat4x4f,
  spotVP: array<mat4x4f, 4>,
  extra: vec4f,    // loudness, momentum, focus, darkness
  size: vec4f,     // render w, h, 1/w, 1/h
  opts: vec4f,     // reflections, shadows, grain, detail level 0..3
  opts2: vec4f,    // brightness, saturation, gore, aberration
  fogIds: array<vec4f, 3>,
  waders: array<vec4f, 12>, // x, z, speed, 1 or -1 when unused
  pools: array<vec4f, 6>,   // x0, z0, x1, z1
};
struct Pass { vp: mat4x4f, flags: vec4f }; // flags: x kind (0 main, 1 mirror, 2 shadow)

@group(0) @binding(0) var<uniform> F: Frame;
@group(0) @binding(1) var<storage, read> inst: array<vec4f>;
@group(0) @binding(2) var<storage, read> bones: array<vec4f>;
@group(0) @binding(3) var<storage, read> lights: array<vec4f>;
/// Lights per grid cell; matches GRID_CAP in engine/rendering/frame.blood.
const GRID_CAP = 24u;
@group(0) @binding(4) var<storage, read> grid: array<f32>;
@group(1) @binding(0) var<uniform> P: Pass;

const PI = 3.14159265;

/// Square. `pow` is undefined below zero, and one bad pixel spreads through the bloom.
fn sq(x: f32) -> f32 { return x * x; }
fn stir(a: u32) -> u32 { var h = a; h ^= h >> 15u; h *= 0x9E3779B1u; h ^= h >> 13u; h *= 0x85EBCA77u; h ^= h >> 16u; return h; }
/// A repeatable number in 0..1 for a point: the bits of its coordinates, stirred.
fn hash21(p: vec2f) -> f32 { let q = bitcast<vec2u>(p); return f32(stir(q.x + stir(q.y + 0x27D4EB2Fu)) >> 8u) / 16777216.0; }
fn hash22(p: vec2f) -> vec2f { let n = hash21(p); return vec2f(n, hash21(p + n + 7.13)); }
fn noise(p: vec2f) -> f32 {
  let i = floor(p); let f = fract(p); let u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2f(1, 0)), u.x), mix(hash21(i + vec2f(0, 1)), hash21(i + vec2f(1, 1)), u.x), u.y);
}
fn fbm(p: vec2f) -> f32 { var a = 0.5; var s = 0.0; var q = p; for (var i = 0; i < 4; i++) { s += a * noise(q); q = q * 2.03 + 17.1; a *= 0.5; } return s; }
fn bayer(p: vec2f) -> f32 {
  let q = vec2u(p) & vec2u(3u);
  let m = array<f32, 16>(0., 8., 2., 10., 12., 4., 14., 6., 3., 11., 1., 9., 15., 7., 13., 5.);
  return (m[q.y * 4u + q.x] + 0.5) / 16.0;
}

struct Vin {
  @location(0) pos: vec3f, @location(1) nor: vec4f, @location(2) col: vec4f,
  @location(3) mat: vec4f, @location(4) joint: vec4u, @location(5) weight: vec4f,
};
struct World { p: vec3f, n: vec3f, x: vec3f, y: vec3f }; // x and y: where the object's own axes point

fn rows(a: vec4f, b: vec4f, c: vec4f, v: vec4f) -> vec3f { return vec3f(dot(a, v), dot(b, v), dot(c, v)); }
fn place(v: Vin, id: u32) -> World {
  let i = id * 6u;
  let bone = inst[i + 4u].x;
  var w: World;
  if (bone >= 0.0) {
    var a = vec4f(0); var b = vec4f(0); var c = vec4f(0);
    for (var k = 0u; k < 4u; k++) {
      let m = (u32(bone) + v.joint[k]) * 3u; let q = v.weight[k];
      a += bones[m] * q; b += bones[m + 1u] * q; c += bones[m + 2u] * q;
    }
    w.p = rows(a, b, c, vec4f(v.pos, 1)); w.n = rows(a, b, c, vec4f(v.nor.xyz, 0)); w.x = vec3f(a.x, b.x, c.x); w.y = vec3f(a.y, b.y, c.y);
  } else {
    w.p = rows(inst[i], inst[i + 1u], inst[i + 2u], vec4f(v.pos, 1));
    // Non-uniform scale only appears on boxes, where this is still correct enough.
    w.n = rows(inst[i], inst[i + 1u], inst[i + 2u], vec4f(v.nor.xyz, 0)); w.x = vec3f(inst[i].x, inst[i + 1u].x, inst[i + 2u].x); w.y = vec3f(inst[i].y, inst[i + 1u].y, inst[i + 2u].y);
  }
  return w;
}
