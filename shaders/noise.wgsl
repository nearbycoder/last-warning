// Procedural noise, evaluated once at load into two tiling volumes that every surface samples.
//   A: gradient of a fractal noise (rgb, biased) and its height (a). One fetch gives a bump direction.
//   B: worley distance, worley cracks, ridged veins, fine grain.
@group(0) @binding(0) var outA: texture_storage_3d<rgba8unorm, write>;
@group(0) @binding(1) var outB: texture_storage_3d<rgba8unorm, write>;
fn stir(a: u32) -> u32 { var h = a; h ^= h >> 15u; h *= 0x9E3779B1u; h ^= h >> 13u; h *= 0x85EBCA77u; h ^= h >> 16u; return h; }
fn h3(p: vec3i) -> vec3f {
  let q = vec3u(p + 4096); let a = stir(q.x + stir(q.y + stir(q.z + 0x27D4EB2Fu))); let b = stir(a + 0x9E3779B1u);
  return vec3f(vec3u(a & 0xffffu, a >> 16u, b & 0xffffu)) / 65535.0;
}
fn wrap(p: vec3i, n: i32) -> vec3i { return ((p % n) + n) % n; }
fn grad(p: vec3f, n: i32, s: i32) -> f32 {
  let i = vec3i(floor(p)); let f = fract(p); let u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0); var c: array<f32, 8>;
  for (var k = 0; k < 8; k++) { let o = vec3i(k & 1, (k >> 1) & 1, (k >> 2) & 1); c[k] = dot(normalize(h3(wrap(i + o, n) + s) - 0.4999), f - vec3f(o)); }
  let a = mix(mix(c[0], c[1], u.x), mix(c[2], c[3], u.x), u.y); let b = mix(mix(c[4], c[5], u.x), mix(c[6], c[7], u.x), u.y); return mix(a, b, u.z);
}
fn fbm3(p: vec3f, n: i32, s: i32, oct: i32) -> f32 { var a = 0.5; var v = 0.0; var q = p; var m = n; for (var i = 0; i < oct; i++) { v += a * grad(q, m, s + i * 57); q *= 2.0; m *= 2; a *= 0.5; } return v; }
fn worley(p: vec3f, n: i32) -> vec2f {
  let i = vec3i(floor(p)); let f = fract(p); var a = 9.0; var b = 9.0;
  for (var x = -1; x <= 1; x++) { for (var y = -1; y <= 1; y++) { for (var z = -1; z <= 1; z++) {
    let o = vec3i(x, y, z); let d = length(vec3f(o) + h3(wrap(i + o, n) + 911) - f); if (d < a) { b = a; a = d; } else if (d < b) { b = d; } } } }
  return vec2f(a, b);
}
fn height(p: vec3f) -> f32 { return fbm3(p * 4.0, 4, 0, 4); }
@compute @workgroup_size(4, 4, 4) fn make(@builtin(global_invocation_id) id: vec3u) {
  let n = f32(textureDimensions(outA).x); let p = (vec3f(id) + 0.5) / n; let e = 1.0 / n; let h = height(p);
  let g = vec3f(height(p + vec3f(e, 0, 0)) - height(p - vec3f(e, 0, 0)), height(p + vec3f(0, e, 0)) - height(p - vec3f(0, e, 0)), height(p + vec3f(0, 0, e)) - height(p - vec3f(0, 0, e))) * n * 0.5;
  textureStore(outA, id, vec4f(g / 12.0 * 0.5 + 0.5, h * 0.9 + 0.5));
  let w = worley(p * 8.0, 8); let v = fbm3(p * 3.0 + 0.35 * vec3f(grad(p * 4.0, 4, 300), grad(p * 4.0, 4, 340), grad(p * 4.0, 4, 380)) * 3.0, 3, 200, 4);
  let ridge = pow(saturate(1.0 - abs(v) * 3.2), 6.0); let grain = grad(p * 48.0, 48, 500) * 0.8 + 0.5;
  textureStore(outB, id, vec4f(saturate(w.x), saturate((w.y - w.x) * 1.6), ridge, saturate(grain)));
}
@group(0) @binding(0) var src3: texture_3d<f32>;
@group(0) @binding(1) var dst3: texture_storage_3d<rgba8unorm, write>;
@compute @workgroup_size(4, 4, 4) fn shrink(@builtin(global_invocation_id) id: vec3u) {
  var s = vec4f(0); for (var k = 0; k < 8; k++) { s += textureLoad(src3, id * 2u + vec3u(u32(k & 1), u32((k >> 1) & 1), u32((k >> 2) & 1)), 0); } textureStore(dst3, id, s / 8.0);
}
