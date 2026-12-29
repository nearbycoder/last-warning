// Reduced-resolution raymarch of drifting smoke, lit and shadowed by the lamps that matter this frame.
@group(2) @binding(0) var depthTex: DEPTH_T;
struct Q { @builtin(position) clip: vec4f, @location(0) uv: vec2f };
@vertex fn vs(@builtin(vertex_index) i: u32) -> Q { let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u)); return Q(vec4f(p * vec2f(2, -2) + vec2f(-1, 1), 0, 1), p); }
fn ray(uv: vec2f) -> vec3f { let n = uv * 2.0 - 1.0; return F.fwd.xyz + F.right.xyz * n.x * F.right.w - F.up.xyz * n.y * F.up.w; }
fn view_z(d: f32) -> f32 { return 0.5 * 90.0 / (90.0 - d * 89.5); }
fn phase(mu: f32, g: f32) -> f32 { return (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * mu, 1.5) * 0.28; }
@fragment fn fs(i: Q) -> @location(0) vec4f {
  let px = vec2i(i.uv * F.size.xy); let z = view_z(textureLoad(depthTex, px, 0)); let r = ray(i.uv); let e = F.eye.xyz;
  // Only the slab the room occupies holds haze.
  let top = 6.2; let t0 = max((top - e.y) / min(r.y, -0.001), 0.0) * step(top, e.y); let t1 = min(z, 60.0); if (t1 <= t0) { return vec4f(0, 0, 0, 1); }
  let steps = array<i32, 4>(12, 18, 26, 34)[i32(F.opts.w + 0.5)]; let dt = (t1 - t0) / f32(steps); let jitter = fract(ign(i.clip.xy) + F.eye.w * 7.13);
  var c = vec3f(0); var tr = 1.0; let len = length(r); let V = r / len; let wind = vec3f(F.eye.w * 0.11, F.eye.w * -0.035, F.eye.w * 0.05);
  for (var k = 0; k < steps; k++) {
    let p = e + r * (t0 + dt * (f32(k) + jitter));
    // Two scales of smoke: slow banks, and wisps curling through them.
    let bank = textureSampleLevel(noiseA, rep, (p + wind) * vec3f(0.055, 0.085, 0.055), 1.0); let wisp = textureSampleLevel(noiseA, rep, (p + wind * 1.7 + bank.rgb * 1.2) * 0.17, 1.0).a;
    let d = smoothstep(0.32, 0.78, bank.a * 0.55 + wisp * 0.55); let low = exp(-max(p.y, 0.0) * 0.9); let dens = (0.006 + 0.046 * d * d + 0.022 * low * d) * smoothstep(6.4, 1.8, p.y);
    var s = vec3f(0.012, 0.013, 0.024) + vec3f(0.30, 0.42, 0.85) * F.sun.w * 0.05 * phase(dot(F.sun.xyz, -V), 0.4) * (1.0 - F.extra.w * 0.5);
    for (var j = 0; j < 12; j++) {
      let id = F.fogIds[j >> 2u][j & 3]; if (id < 0.0) { break; }
      let l = light_at(u32(id)); let to = l.p - p; let d2 = dot(to, to); if (d2 > l.r * l.r) { continue; }
      let L = to * inverseSqrt(d2); let k2 = cone(l, L); if (k2 <= 0.001) { continue; }
      let mu = dot(-L, -V); s += l.c * reach(l, d2) * k2 * mix(phase(mu, 0.62), phase(mu, -0.15), 0.45) * l.fog * spot_shadow(l, p, false);
    }
    let a = dens * dt * len; c += tr * s * a; tr *= exp(-a * 0.62);
  }
  // Low cameras can sit inside a beam: let it glow, never white out.
  c = c / (1.0 + max(c.r, max(c.g, c.b)) * 0.75);
  return vec4f(c, tr);
}
