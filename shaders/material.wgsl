// What things are made of. Each vertex names a material; this file gives it grain, bumps and gloss in the
// object's own space, so cloth keeps its weave as the body moves.
const M_PLAIN = 0; const M_CLOTH = 1; const M_VELVET = 2; const M_SKIN = 3; const M_STONE = 4; const M_WOOD = 5; const M_LEATHER = 6;
const M_HAIR = 7; const M_PANEL = 8; const M_LEAF = 9; const M_GLASS = 10; const M_WAX = 11; const M_SILK = 12; const M_MIRROR = 13;

fn face(p: vec3f, n: vec3f) -> vec2f { let a = abs(n); if (a.y > 0.7) { return p.xz; } if (a.x > a.z) { return vec2f(p.z, p.y); } return p.xy; }
fn face_dir(n: vec3f, g: vec2f) -> vec3f { let a = abs(n); if (a.y > 0.7) { return vec3f(g.x, 0, g.y); } if (a.x > a.z) { return vec3f(0, g.y, g.x); } return vec3f(g.x, g.y, 0); }
fn seen(period: f32) -> f32 { return 1.0 - smoothstep(0.14, 0.36, FW / period); }

// Papered panels: overlapping fans pressed in gold. Returns height; ink is the same shape.
fn fans(uv: vec2f) -> f32 {
  var q = uv / 0.25; let row = floor(q.y * 2.0); q.x += 0.5 * (row - 2.0 * floor(row * 0.5)); let c = vec2f(fract(q.x) - 0.5, fract(q.y * 2.0) * 0.5); let r = length(c); if (r > 0.5) { return 0.0; }
  let w = clamp(FW / 0.25 * 5.0, 0.05, 0.4); let ring = 1.0 - smoothstep(0.09, 0.09 + w, abs(fract(r * 5.0) - 0.5)); let ray = (1.0 - smoothstep(0.05, 0.05 + w, abs(fract(atan2(c.x, c.y) * 3.18) - 0.5))) * step(0.1, r) * step(r, 0.4); return max(ring, ray * 0.8);
}
fn bricks(uv: vec2f) -> vec4f { // height, id, uv in brick
  var q = uv / vec2f(0.26, 0.086); let row = floor(q.y); q.x += 0.5 * (row - 2.0 * floor(row * 0.5)); let f = fract(q); let e = min(min(f.x, 1.0 - f.x) * 3.0, min(f.y, 1.0 - f.y));
  let w = max(0.09, FW / 0.086 * 0.7); return vec4f(smoothstep(0.05, 0.05 + w, e), hash21(vec2f(floor(q.x), row)), f);
}

struct Feel { slope: vec3f, spec: f32 };
/// Adjusts `s` in place and returns the bump slope in object space.
fn feel(s: ptr<function, Surf>, kind: i32, lp: vec3f, nl: vec3f, wall: f32) -> vec3f {
  var g = vec3f(0); let lvl = F.opts.w; let A = nzA(lp, 1.1); let uv = face(lp, nl);
  if ((*s).metal > 0.5 && kind != M_MIRROR) {
    // Hand-polished metal: smears, hairline scratches, and tarnish where nobody wipes.
    let a = nzA(lp, 2.6); let sc = nzB(lp * vec3f(1.0, 9.0, 1.0) + lp.zxy * 2.0, 2.3); let tarnish = smoothstep(0.52, 0.80, A.a + 0.25 * a.a);
    (*s).rough = clamp((*s).rough + (a.a - 0.5) * 0.26 + sc.b * 0.10 + tarnish * 0.24, 0.10, 0.9); (*s).base *= mix(vec3f(1), vec3f(0.50, 0.40, 0.34), tarnish * 0.75); g = a.rgb * 0.022 + (sc.a - 0.5) * vec3f(0.02, 0, 0.02); return g;
  }
  switch (kind) {
    case M_CLOTH: {
      // Folds first, weave second: the folds are what you see across a room.
      let f = nzA(lp * vec3f(1.0, 0.42, 1.0), 2.1); let f2 = nzA(lp * vec3f(1.2, 0.6, 1.0) + 3.7, 5.2); g = f.rgb * vec3f(0.42, 0.25, 0.42) + f2.rgb * 0.20;
      (*s).cave = saturate(0.62 - f.a) * 0.9; (*s).base *= 0.80 + 0.5 * f.a; let v = seen(0.0017); if (v > 0.0) { let t = sin((uv.x + uv.y) * 3700.0) * sin(uv.y * 3700.0); (*s).base *= 1.0 + 0.30 * t * v; g += face_dir(nl, vec2f(t, -t)) * 0.10 * v; }
      (*s).rough = clamp((*s).rough + 0.12 + (f2.a - 0.5) * 0.2, 0.3, 1.0); (*s).fuzz = (*s).base * 0.8 + 0.025;
    }
    case M_VELVET: {
      let f = nzA(lp, 1.6); let c = nzA(lp + 5.1, 6.0); g = f.rgb * 0.16 + c.rgb * 0.10; let crush = smoothstep(0.35, 0.70, f.a * 0.6 + c.a * 0.4); (*s).base *= mix(0.55, 1.15, crush); (*s).rough = 0.92; (*s).fuzz = (*s).base * mix(1.2, 3.0, crush) + 0.012;
    }
    case M_SKIN: {
      let b = nzA(lp, 5.0); let p = nzB(lp, 18.0); g = b.rgb * 0.05 + (p.a - 0.5) * vec3f(0.10, 0.10, 0.10) * seen(0.004); (*s).base *= mix(vec3f(0.92, 0.86, 0.84), vec3f(1.08, 1.0, 0.97), b.a); (*s).rough = clamp(0.44 + (b.a - 0.5) * 0.3, 0.28, 0.7);
      (*s).sub = vec3f(0.52, 0.20, 0.12); (*s).thin = 0.16;
    }
    case M_STONE: {
      let warp = A.rgb * 0.10; let v = nzB(lp + warp, 0.55); let v2 = nzB(lp * 1.9 + warp.yzx, 1.1); let vein = saturate(v.b * 1.3 + v2.b * 0.5); (*s).base = mix((*s).base * (0.78 + 0.4 * A.a), (*s).base * vec3f(0.34, 0.30, 0.33) + vec3f(0.02, 0.012, 0.004), vein * 0.75);
      let m = nzA(lp + 9.0, 3.0); (*s).rough = clamp((*s).rough + (m.a - 0.45) * 0.30 + vein * 0.10, 0.07, 0.7); g = m.rgb * 0.012 + v2.rgb * 0.0; (*s).sub = vec3f(0.16, 0.12, 0.10);
    }
    case M_WOOD: {
      let q = lp * vec3f(1.0, 0.09, 1.0); let a = nzA(q + A.rgb * 0.012, 3.4); let b = nzB(q, 6.5); let ringy = abs(fract(a.a * 7.0) - 0.5) * 2.0; (*s).base *= mix(0.52, 1.30, ringy * 0.7 + b.a * 0.3); (*s).rough = clamp((*s).rough + (1.0 - ringy) * 0.16 + (A.a - 0.5) * 0.24, 0.12, 0.85); g = a.rgb * vec3f(0.055, 0.0, 0.055);
    }
    case M_LEATHER: {
      let c = nzB(lp, 5.0); let cr = nzA(lp, 4.0); let crack = 1.0 - smoothstep(0.02, 0.28, c.g); g = cr.rgb * 0.13 + nzA(lp, 14.0).rgb * 0.10; (*s).base *= 1.0 - crack * 0.35; (*s).rough = clamp((*s).rough + crack * 0.25 + (cr.a - 0.5) * 0.3, 0.12, 0.8); (*s).cave = crack * 0.25;
    }
    case M_HAIR: {
      let q = lp * vec3f(1.0, 0.12, 1.0); let a = nzB(q, 9.0); let b = nzA(lp * vec3f(1.0, 0.22, 1.0), 9.0); g = b.rgb * vec3f(0.75, 0.10, 0.75) + (a.a - 0.5) * vec3f(0.5, 0.0, 0.5); (*s).base *= mix(0.42, 1.25, saturate(b.a * 0.8 + a.a * 0.35)); (*s).cave = saturate(0.58 - b.a) * 1.2;
      (*s).rough = 0.40; (*s).sub = vec3f(0.22, 0.17, 0.13); (*s).thin = 0.30; (*s).fuzz = (*s).base * 0.35;
    }
    case M_PANEL: {
      if (wall > 13.5) {
        let b = bricks(uv); let e = max(0.004, FW * 0.7); let dx = bricks(uv + vec2f(e, 0)).x - b.x; let dy = bricks(uv + vec2f(0, e)).x - b.x; let n = nzA(lp, 4.0); g = face_dir(nl, vec2f(dx, dy)) * 0.012 / e + n.rgb * 0.24;
        let grime = smoothstep(0.35, 0.75, A.a + 0.25 - uv.y * 0.12); let run = smoothstep(0.45, 0.75, nzA(vec3f(uv.x * 2.2, uv.y * 0.12, 0.3), 1.0).a); (*s).base *= mix(vec3f(0.55), mix(vec3f(0.75, 0.62, 0.60), vec3f(1.65, 0.98, 0.85), b.y), b.x) * (0.55 + 0.9 * n.a) * (1.0 - 0.55 * grime); (*s).rough = mix(0.88, 0.30, run * 0.8); (*s).cave = (1.0 - b.x) * 0.55;
      } else {
        let h = fans(uv); let e = max(0.003, FW * 0.6); g = face_dir(nl, vec2f(fans(uv + vec2f(e, 0)) - h, fans(uv + vec2f(0, e)) - h)) * 0.0022 / e + nzA(lp, 3.0).rgb * 0.05; let wear = smoothstep(0.30, 0.62, A.a); let gold = h * mix(0.35, 0.95, wear);
        (*s).base = mix((*s).base * (0.62 + 0.55 * A.a), vec3f(0.62, 0.40, 0.17), gold * 0.55); (*s).metal = gold * 0.75; (*s).rough = mix(0.78, 0.34, gold); (*s).fuzz = (*s).base * (1.0 - gold) * 0.7;
      }
    }
    case M_LEAF: { let a = nzA(lp, 6.0); g = a.rgb * 0.22; (*s).base *= mix(vec3f(0.6, 0.7, 0.5), vec3f(1.35, 1.25, 0.9), a.a); (*s).rough = clamp(0.34 + (a.a - 0.5) * 0.5, 0.2, 0.7); (*s).thin = 0.75; (*s).sub = vec3f(0.12, 0.30, 0.06); }
    case M_GLASS: { (*s).thin = 1.6; (*s).sub = vec3f(0.6); g = nzA(lp, 6.0).rgb * 0.02; }
    case M_WAX: { let a = nzA(lp, 6.0); g = a.rgb * 0.02; (*s).sub = vec3f(0.42, 0.30, 0.22); (*s).thin = 0.25; (*s).rough = 0.20 + a.a * 0.16; let c = nzB(lp, 4.0); (*s).base *= 1.0 - 0.45 * (1.0 - smoothstep(0.0, 0.05, c.g)); }
    case M_SILK: { let f = nzA(lp * vec3f(1.0, 0.45, 1.0), 3.0); g = f.rgb * 0.30; (*s).rough = 0.36; (*s).fuzz = (*s).base * 1.6; (*s).base *= 0.75 + 0.5 * f.a; }
    case M_MIRROR: {}
    default: { let a = nzA(lp, 2.4); let b = nzB(lp + lp.yzx * 3.0, 1.7); (*s).rough = clamp((*s).rough + (a.a - 0.5) * 0.24 + b.b * 0.14, 0.05, 1.0); (*s).base *= 0.86 + 0.28 * A.a; g = a.rgb * 0.016 + nzA(lp, 11.0).rgb * 0.012; }
  }
  return g;
}
fn bend(n: vec3f, slope: vec3f) -> vec3f { return normalize(n - (slope - n * dot(slope, n))); }
/// Bumps narrower than a pixel become roughness instead of sparkle.
fn calm(s: ptr<function, Surf>) { let a = dpdx((*s).n); let b = dpdy((*s).n); let v = min((dot(a, a) + dot(b, b)) * 0.35, 0.18); let r = (*s).rough * (*s).rough; (*s).rough = pow(saturate(r * r + v), 0.25); }
