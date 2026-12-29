struct Vout {
  @builtin(position) clip: vec4f, @location(0) p: vec3f, @location(1) n: vec3f, @location(2) col: vec4f,
  @location(3) mat: vec4f, @location(4) @interpolate(flat) id: u32, @location(5) lp: vec3f, @location(6) ax: vec3f, @location(7) ay: vec3f, @location(8) @interpolate(flat) kind: i32,
};
@vertex fn vs(v: Vin, @builtin(instance_index) id: u32) -> Vout {
  var o: Vout; let w = place(v, id); var p = w.p;
  o.p = p; o.n = w.n; if (P.flags.x == 1.0) { p.y = -p.y; }
  o.clip = P.vp * vec4f(p, 1);
  o.col = v.col; o.mat = v.mat; o.id = id; o.lp = v.pos; o.kind = i32(v.mat.w * 255.0 + 0.5); o.ax = w.x; o.ay = w.y;
  // Static walls repeat every two metres: shift their texture by where they stand.
  if (inst[id * 6u + 4u].w > 12.0) { o.lp += vec3f(dot(vec3f(inst[id * 6u].w, 0, inst[id * 6u + 2u].w), w.x), 0, 0); }
  return o;
}
@vertex fn vs_shadow(v: Vin, @builtin(instance_index) id: u32) -> @builtin(position) vec4f {
  let fade = inst[id * 6u + 4u].z; let w = place(v, id);
  if (fade > 0.95) { return vec4f(0, 0, -1, 1); }
  return P.vp * vec4f(w.p, 1);
}
// How much of a pixel this surface may keep: props fade when told to, and anything standing
// between the lens and Vale opens up around them.
fn open_up(p: vec3f, id: u32) -> f32 {
  var gone = inst[id * 6u + 4u].z;
  if (inst[id * 6u + 4u].x < 0.0 && p.y > 0.9 && gone >= 0.0) {
    let a = F.eye.xyz; let b = F.player.xyz + vec3f(0, 0.9, 0); let ab = b - a; let t = dot(p - a, ab) / dot(ab, ab);
    if (t < 0.955) { gone = max(gone, 1.0 - smoothstep(0.60, 1.55, length(p - a - ab * t))); }
  }
  return gone;
}
fn four(p: vec2u) -> f32 { return f32(((p.x ^ p.y) & 1u) * 2u + (p.y & 1u)); }
// Spend that on the four samples of the pixel, so it reads as smoke and not as a screen door.
// The pattern steps every second pixel, so the half-size fog buffer always has both depths close at hand.
fn cover(gone: f32, frag: vec2f) -> u32 {
  if (gone < 0.01) { return 15u; }
  let p = vec2u(frag); let n = (four(p >> vec2u(1u)) + four(p) * 0.25 + 0.125) * 0.25; var m = 0u;
  for (var i = 0u; i < 4u; i++) { if (fract(n + f32(i) * 0.25) * 0.98 + 0.01 > gone) { m |= 1u << i; } }
  return m;
}
fn surface(i: Vout, full: bool) -> Surf {
  let k = i.id * 6u; let tint = inst[k + 3u]; begin(i.p, i.clip.xy);
  var s: Surf; s.p = i.p; s.n = normalize(i.n); s.v = normalize(F.eye.xyz - i.p);
  let c = i.col.rgb * i.col.rgb;
  s.base = mix(c, c * tint.rgb, i.mat.z); s.rough = clamp(i.mat.x, 0.05, 1.0); s.metal = i.mat.y; s.cap = 40.0; s.rim = select(0.0, 1.3, inst[k + 4u].x >= 0.0);
  if (i.col.a < 0.5) {
    let ax = normalize(i.ax); let ay = normalize(i.ay); let az = cross(ax, ay); let nl = vec3f(dot(s.n, ax), dot(s.n, ay), dot(s.n, az));
    let g = feel(&s, i.kind, i.lp, nl, inst[k + 4u].w); s.n = bend(s.n, ax * g.x + ay * g.y + az * g.z); if (full) { calm(&s); }
  }
  return s;
}
fn finish(i: Vout, s: Surf, lit: vec3f) -> vec4f {
  let k = i.id * 6u; let tint = inst[k + 3u]; let m = inst[k + 4u]; let rim = inst[k + 5u];
  var c = lit;
  let e = i.col.rgb * i.col.rgb; // emissive: this is what blooms
  c += mix(e, e * tint.rgb, i.mat.z) * i.col.a * tint.w * 2.2;
  let f = 1.0 - saturate(dot(s.n, s.v));
  c += rim.rgb * rim.w * pow(f, 2.6) * (0.35 + 0.65 * saturate(s.n.y + 0.45)) * 0.8;
  c += vec3f(1.0, 0.86, 0.74) * m.y * m.y * (0.05 + 0.8 * pow(f, 1.8));
  // Alpha carries how pale the surface is, so bounced light knows what it lands on.
  return vec4f(c, dot(s.base * (1.0 - s.metal), vec3f(0.33)));
}
struct Pixel { @location(0) c: vec4f, @builtin(sample_mask) keep: u32 }
@fragment fn fs(i: Vout) -> Pixel {
  let keep = cover(open_up(i.p, i.id), i.clip.xy); if (keep == 0u) { discard; }
  let s = surface(i, true); return Pixel(finish(i, s, shade(s, true)), keep);
}
@fragment fn fs_mirror(i: Vout) -> @location(0) vec4f {
  if (i.p.y < 0.0) { discard; }
  let k = i.id * 6u; if (inst[k + 4u].z > 0.01 && bayer(i.clip.xy) < inst[k + 4u].z) { discard; }
  // Alpha is height above the floor: reflections blur the further they stand from it.
  let s = surface(i, false); return vec4f(finish(i, s, shade(s, false)).rgb, i.p.y);
}
