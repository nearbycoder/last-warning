struct Gout { @builtin(position) clip: vec4f, @location(0) p: vec3f, @location(1) n: vec3f, @location(2) uv: vec2f, @location(3) @interpolate(flat) id: u32 };
@vertex fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) id: u32) -> Gout {
  let q = array<vec2f, 6>(vec2f(-1, 0), vec2f(-1, 1), vec2f(1, 0), vec2f(1, 0), vec2f(-1, 1), vec2f(1, 1))[vi]; let k = id * 6u; var o: Gout;
  o.p = rows(inst[k], inst[k + 1u], inst[k + 2u], vec4f(q.x * 0.96, 0.06 + q.y * 2.06, 0, 1)); o.n = rows(inst[k], inst[k + 1u], inst[k + 2u], vec4f(0, 0, 1, 0));
  o.uv = q; o.id = id; if (P.flags.x == 1.0) { o.clip = P.vp * vec4f(o.p.x, -o.p.y, o.p.z, 1); } else { o.clip = P.vp * vec4f(o.p, 1); } return o;
}
@fragment fn fs(i: Gout) -> @location(0) vec4f {
  begin(i.p, i.clip.xy); var s: Surf; s.p = i.p; s.v = normalize(F.eye.xyz - i.p); s.n = normalize(i.n); if (dot(s.n, s.v) < 0.0) { s.n = -s.n; }
  s.n = normalize(s.n + vec3f(0, (noise(i.p.yz * 2.0) - 0.5) * 0.03, 0)); s.base = vec3f(0.01); s.rough = 0.08; s.metal = 0.0; s.cap = 20.0;
  let f = 0.05 + 0.95 * pow(1.0 - saturate(dot(s.n, s.v)), 4.0); let r = reflect(-s.v, s.n);
  let edge = smoothstep(0.985, 1.0, abs(i.uv.x)) + smoothstep(0.985, 1.0, i.uv.y);
  let etch = line2(fract(i.uv.y * 1.0) - 0.62, 0.004) + line2(fract(i.uv.y) - 0.60, 0.002);
  let c = shade(s, true) * 0.6 + studio(r, 0.05, 0.0) * f * 2.0 + vec3f(0.35, 0.55, 0.65) * (edge * 0.10 + etch * 0.06);
  return vec4f(c, 0.10 + f * 0.25);
}
fn line2(x: f32, w: f32) -> f32 { return 1.0 - smoothstep(w, w * 2.5, abs(x)); }
