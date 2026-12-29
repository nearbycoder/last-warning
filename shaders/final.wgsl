@group(1) @binding(0) var hdr: texture_2d<f32>;
@group(1) @binding(1) var bloom: texture_2d<f32>;
@group(1) @binding(2) var fog: texture_2d<f32>;
@group(1) @binding(3) var gi: texture_2d<f32>;
@group(1) @binding(5) var giz: texture_2d<f32>;
@group(2) @binding(0) var depthTex: DEPTH_T;
@group(1) @binding(4) var smp: sampler;
struct Q { @builtin(position) clip: vec4f, @location(0) uv: vec2f };
@vertex fn vs(@builtin(vertex_index) i: u32) -> Q { let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u)); return Q(vec4f(p * vec2f(2, -2) + vec2f(-1, 1), 0, 1), p); }
// ACES filmic: reference rendering and output transforms, using Stephen Hill's fit (MIT). Highlights roll off
// and lose colour the way film does, instead of clipping.
fn aces(x: vec3f) -> vec3f {
  let i = mat3x3f(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777); let o = mat3x3f(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
  let v = i * x; return saturate(o * ((v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.4329510) + 0.238081)));
}
struct Half { gi: vec4f, fog: vec4f };
/// Bring the small buffers up to full size without smearing them over edges: near neighbours in depth count most.
/// A pixel on an edge, or half see-through, holds several depths. Each of its samples picks its own neighbours.
fn enlarge(uv: vec2f) -> Half {
  let n = vec2f(textureDimensions(giz)); let px = vec2i(clamp(uv, vec2f(0), vec2f(0.9999)) * F.size.xy); var z: vec4f;
  for (var i = 0; i < 4; i++) { z[i] = 45.0 / (90.0 - textureLoad(depthTex, px, min(i, DEPTH_N - 1)) * 89.5); }
  let q = uv * n - 0.5; let b = floor(q); let f = q - b; var h: Half; var w = vec4f(0); var a: array<vec4f, 4>; var c: array<vec2i, 4>;
  for (var k = 0; k < 4; k++) {
    let o = vec2f(f32(k & 1), f32(k >> 1)); c[k] = clamp(vec2i(b + o), vec2i(0), vec2i(n) - 1); let g = mix(1.0 - f.x, f.x, o.x) * mix(1.0 - f.y, f.y, o.y) + 0.02;
    a[k] = g / (0.02 + abs(textureLoad(giz, c[k], 0).r - z) / (0.3 + z * 0.05)); w += a[k];
  }
  for (var k = 0; k < 4; k++) { let t = dot(a[k] / w, vec4f(0.25)); h.gi += textureLoad(gi, c[k], 0) * t; h.fog += textureLoad(fog, c[k], 0) * t; }
  return h;
}
fn scene(uv: vec2f, h: Half) -> vec3f {
  let t = textureSampleLevel(hdr, smp, uv, 0.0); var c = t.rgb; let l = dot(c, vec3f(0.3, 0.6, 0.1)); let pale = clamp(t.a, 0.0, 0.8);
  // Light bounces inside pale corners, so they never go as black as dark ones.
  let ao = h.gi.a; let k = max(vec3f(ao), ((ao * (2.04 * pale - 0.33) + (0.64 - 4.80 * pale)) * ao + (2.76 * pale + 0.69)) * ao * vec3f(1.0));
  c *= mix(k, vec3f(1), smoothstep(0.7, 3.0, l)); return c + h.gi.rgb * (pale + 0.012) * 2.6 * (0.4 + 0.6 * ao);
}
@fragment fn fs(i: Q) -> @location(0) vec4f {
  let d = i.uv - 0.5; let r2 = dot(d, d);
  let ca = d * r2 * (0.010 * F.opts2.w + 0.022 * F.mood.y * F.opts2.w);
  let h = enlarge(i.uv); var c = scene(i.uv, h); if (F.opts2.w > 0.0) { c = vec3f(scene(i.uv + ca, h).r, c.g, scene(i.uv - ca, h).b); }
  c = c * h.fog.a + h.fog.rgb;
  let glow = textureSampleLevel(bloom, smp, i.uv, 0.0).rgb; c = mix(c, glow * 0.24, 0.05) + glow * vec3f(0.150, 0.128, 0.138);
  c = max(c - 0.0035, vec3f(0)) * 2.75 * F.opts2.x;
  // Focus drains the room of everything except heat.
  let foc = F.extra.z; let l0 = dot(c, vec3f(0.27, 0.62, 0.11));
  let warm = saturate((c.r - max(c.g, c.b)) * 3.0 / max(c.r, 0.02)); c = mix(c, mix(vec3f(l0) * vec3f(0.72, 0.90, 1.22), c * 1.15, warm), foc * 0.82);
  c = aces(c);
  // Grade: ink in the shadows, a breath of amber up top.
  let l = dot(c, vec3f(0.27, 0.62, 0.11)); c = mix(vec3f(l), c, 1.13 * F.opts2.y);
  c += vec3f(-0.004, -0.001, 0.010) * (1.0 - smoothstep(0.0, 0.35, l)); c *= mix(vec3f(1), vec3f(1.035, 1.0, 0.955), smoothstep(0.4, 1.0, l)); c = max(c, vec3f(0));
  c = mix(c, c * c * (3.0 - 2.0 * c), 0.26);
  let asp = F.size.x / F.size.y; let vd = d * vec2f(mix(1.0, asp, 0.35), 1.0); var v = 1.0 - smoothstep(0.22, 0.95, dot(vd, vd) * 2.0) * (0.50 + 0.25 * foc); c *= v;
  let pain = F.mood.w * (0.75 + 0.25 * sin(F.eye.w * 5.0)); c = mix(c, vec3f(dot(c, vec3f(0.35)), 0.0, 0.01) , saturate(pain * smoothstep(0.08, 0.42, r2) * 1.1));
  c = pow(c, vec3f(1.0 / 2.2));
  let g = fract(sin(dot(i.clip.xy + fract(F.eye.w) * 91.7, vec2f(12.9898, 78.233))) * 43758.5453) - 0.5; c += g * 0.030 * F.opts.z * (1.0 - l * 0.6);
  let bar = F.mood.x * 0.105; if (i.uv.y < bar || i.uv.y > 1.0 - bar) { c = vec3f(0); }
  return vec4f(c, 1);
}
// Edge smoothing when multisampling is off.
@group(3) @binding(0) var ldr: texture_2d<f32>;
@fragment fn fs_fxaa(i: Q) -> @location(0) vec4f {
  let t = 1.0 / vec2f(textureDimensions(ldr)); let L = vec3f(0.3, 0.59, 0.11); let m = textureSampleLevel(ldr, smp, i.uv, 0.0).rgb;
  let nw = dot(textureSampleLevel(ldr, smp, i.uv + t * vec2f(-1, -1), 0.0).rgb, L); let ne = dot(textureSampleLevel(ldr, smp, i.uv + t * vec2f(1, -1), 0.0).rgb, L);
  let sw = dot(textureSampleLevel(ldr, smp, i.uv + t * vec2f(-1, 1), 0.0).rgb, L); let se = dot(textureSampleLevel(ldr, smp, i.uv + t, 0.0).rgb, L); let lm = dot(m, L);
  let lo = min(lm, min(min(nw, ne), min(sw, se))); let hi = max(lm, max(max(nw, ne), max(sw, se))); if (hi - lo < max(0.03, hi * 0.1)) { return vec4f(m, 1); }
  var d = vec2f(-((nw + ne) - (sw + se)), (nw + sw) - (ne + se)); let k = 1.0 / (min(abs(d.x), abs(d.y)) + max((nw + ne + sw + se) * 0.03, 0.008)); d = clamp(d * k, vec2f(-8), vec2f(8)) * t;
  let a = 0.5 * (textureSampleLevel(ldr, smp, i.uv + d * (1.0 / 3.0 - 0.5), 0.0).rgb + textureSampleLevel(ldr, smp, i.uv + d * (2.0 / 3.0 - 0.5), 0.0).rgb);
  let b = a * 0.5 + 0.25 * (textureSampleLevel(ldr, smp, i.uv - d * 0.5, 0.0).rgb + textureSampleLevel(ldr, smp, i.uv + d * 0.5, 0.0).rgb); let lb = dot(b, L);
  return vec4f(select(b, a, lb < lo || lb > hi), 1);
}
