struct Q { @builtin(position) clip: vec4f, @location(0) uv: vec2f };
@vertex fn vs(@builtin(vertex_index) i: u32) -> Q { let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u)); return Q(vec4f(p * vec2f(2, -2) + vec2f(-1, 1), 0, 1), p); }
@group(0) @binding(0) var src: texture_2d<f32>;
@group(0) @binding(1) var sm: sampler;
@group(0) @binding(2) var<uniform> K: vec4f; // texel size, first-pass flag, strength
fn tap(uv: vec2f) -> vec3f { return textureSampleLevel(src, sm, uv, 0.0).rgb; }
fn karis(c: vec3f) -> f32 { return 1.0 / (1.0 + max(c.r, max(c.g, c.b))); }
@fragment fn down(i: Q) -> @location(0) vec4f {
  // Thirteen taps in five overlapping boxes: steady under a moving camera, no shimmer.
  let t = K.xy; let a = tap(i.uv + t * vec2f(-1, -1)); let b = tap(i.uv + t * vec2f(1, -1)); let c = tap(i.uv + t * vec2f(-1, 1)); let d = tap(i.uv + t * vec2f(1, 1)); let e = tap(i.uv);
  let n = tap(i.uv + t * vec2f(0, -2)); let s = tap(i.uv + t * vec2f(0, 2)); let w = tap(i.uv + t * vec2f(-2, 0)); let x = tap(i.uv + t * vec2f(2, 0)); let nw = tap(i.uv + t * vec2f(-2, -2)); let ne = tap(i.uv + t * vec2f(2, -2)); let sw = tap(i.uv + t * vec2f(-2, 2)); let se = tap(i.uv + t * vec2f(2, 2));
  if (K.z > 0.5) {
    // First hop: weigh out fireflies.
    let m = (a + b + c + d) * 0.25; var u = karis(m) * 0.5; var o = m * u;
    for (var k = 0; k < 4; k++) { let g = array<vec3f, 4>((nw + n + e + w) * 0.25, (n + ne + x + e) * 0.25, (w + e + s + sw) * 0.25, (e + x + se + s) * 0.25)[k]; let q = karis(g) * 0.125; o += g * q; u += q; } return vec4f(clamp(o / u, vec3f(0), vec3f(6e4)), 1);
  }
  return vec4f((a + b + c + d) * 0.125 + (nw + ne + sw + se) * 0.03125 + (n + s + w + x) * 0.0625 + e * 0.125, 1);
}
/// Keep what glows. The knee is soft, so a lamp swelling brighter never pops.
@fragment fn keep(i: Q) -> @location(0) vec4f { let c = tap(i.uv); let l = max(c.r, max(c.g, c.b)); let k = clamp(l - 0.35, 0.0, 1.1); return vec4f(c * max(k * k / 4.4, l - 0.9) / max(l, 0.0001), 1); }
@fragment fn soft(i: Q) -> @location(0) vec4f { let t = K.xy; return vec4f((tap(i.uv + t * vec2f(-1, -1)) + tap(i.uv + t * vec2f(1, -1)) + tap(i.uv + t * vec2f(-1, 1)) + tap(i.uv + t * vec2f(1, 1))) * 0.25, 1); }
@fragment fn up(i: Q) -> @location(0) vec4f {
  let t = K.xy; var s = tap(i.uv) * 4.0;
  s += (tap(i.uv + vec2f(-t.x, 0)) + tap(i.uv + vec2f(t.x, 0)) + tap(i.uv + vec2f(0, -t.y)) + tap(i.uv + vec2f(0, t.y))) * 2.0;
  s += tap(i.uv - t) + tap(i.uv + t) + tap(i.uv + vec2f(-t.x, t.y)) + tap(i.uv + vec2f(t.x, -t.y)); return vec4f(s / 16.0 * K.w, 1);
}
