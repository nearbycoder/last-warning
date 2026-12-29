// Ambient occlusion and one bounce of coloured light, from what is already on screen. Neon spills onto the
// things beside it; corners and creases go dark. Written with view depth, then blurred along surfaces.
struct Q { @builtin(position) clip: vec4f, @location(0) uv: vec2f };
@vertex fn vs(@builtin(vertex_index) i: u32) -> Q { let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u)); return Q(vec4f(p * vec2f(2, -2) + vec2f(-1, 1), 0, 1), p); }
@group(1) @binding(0) var depthTex: DEPTH_T;
@group(2) @binding(0) var a0: texture_2d<f32>;
@group(2) @binding(1) var a1: texture_2d<f32>;
@group(2) @binding(2) var smp: sampler;
struct Out { @location(0) gi: vec4f, @location(1) z: vec4f };
fn vz(d: f32) -> f32 { return 0.5 * 90.0 / (90.0 - d * 89.5); }
fn at(uv: vec2f) -> vec3f { let z = vz(textureLoad(depthTex, clamp(vec2i(uv * F.size.xy), vec2i(0), vec2i(F.size.xy) - 1), 0)); let n = uv * 2.0 - 1.0; return vec3f(n.x * F.right.w * z, -n.y * F.up.w * z, z); }
@fragment fn fs(i: Q) -> Out {
  let p = at(i.uv); let e = F.size.zw * 1.5;
  let xr = at(i.uv + vec2f(e.x, 0)); let xl = at(i.uv - vec2f(e.x, 0)); let yr = at(i.uv + vec2f(0, e.y)); let yl = at(i.uv - vec2f(0, e.y));
  let dx = select(p - xl, xr - p, abs(xr.z - p.z) < abs(xl.z - p.z)); let dy = select(p - yl, yr - p, abs(yr.z - p.z) < abs(yl.z - p.z));
  var n = normalize(cross(dx, dy)); if (n.z > 0.0) { n = -n; }
  let taps = array<i32, 4>(8, 10, 18, 26)[i32(F.opts.w + 0.5)]; let turn = fract(52.9829189 * fract(dot(i.clip.xy, vec2f(0.06711056, 0.00583715)))) * 6.2832; let unit = 0.5 / (p.z * F.up.w); let asp = F.size.y / F.size.x;
  var near = 0.0; var far = 0.0; var light = vec3f(0); var lw = 0.0;
  for (var k = 0; k < taps; k++) {
    let f = (f32(k) + 0.6) / f32(taps); let a = turn + f32(k) * 2.4; let r = 1.9 * f * f + 0.03; let o = vec2f(cos(a) * asp, sin(a)) * min(r * unit, 0.35); let uv = i.uv + o; let q = at(uv) - p; let d = length(q); let c = dot(n, q / max(d, 0.001));
    near += max(c - 0.10, 0.0) * (1.0 - smoothstep(0.18, 0.60, d)); far += max(c - 0.14, 0.0) * (1.0 - smoothstep(0.7, 1.9, d));
    // Light arriving from that spot: it must be in front of us and near enough to matter.
    if (all(abs(uv - 0.5) < vec2f(0.5))) { let w = saturate(c * 1.3 + 0.12) / (1.0 + d * d * 2.2) * (0.3 + f); let l = textureSampleLevel(a0, smp, uv, 0.0).rgb; light += min(l, vec3f(6.0)) * w * (1.0 - smoothstep(1.4, 2.6, d)); } lw += 0.3 + f;
  }
  let t = f32(taps); let ao = saturate(1.0 - near / t * 2.5) * saturate(1.0 - far / t * 1.5);
  var o: Out; o.gi = vec4f(light / lw, ao); o.z = vec4f(p.z, 0, 0, 1); return o;
}
@fragment fn blur(i: Q) -> @location(0) vec4f {
  let t = 1.0 / vec2f(textureDimensions(a0)); let z = textureSampleLevel(a1, smp, i.uv, 0.0).r; var s = vec4f(0); var w = 0.0; let c = vec2i(i.clip.xy); let hi = vec2i(textureDimensions(a0)) - 1;
  for (var x = -2; x <= 2; x++) { for (var y = -2; y <= 2; y++) { let q = clamp(c + vec2i(x, y), vec2i(0), hi); let k = exp(-abs(textureLoad(a1, q, 0).r - z) * 14.0 / (0.4 + z * 0.08)) * (1.0 - 0.12 * f32(abs(x) + abs(y))); s += textureLoad(a0, q, 0) * k; w += k; } }
  return s / max(w, 0.0001);
}
