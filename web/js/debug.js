// Developer overlay: collision, route map, enemy brains and animation clips drawn over the running game.
// Reads only the debug dumps (lw_cast, lw_debug), so it can never change what happens in a run.
import { ARMS } from './text.js'
const STATE = ['free', 'act', 'dodge', 'slide', 'dive', 'vault', 'hit', 'dazed', 'held', 'down', 'rise', 'dead'], KIND = ['Vale', 'Enforcer', 'Runner', 'Duelist', 'Warden', 'Maître']
const PLAN = ['no plan', 'shoot', 'light', 'lunge', 'bash', 'whirl', 'fan']
// Order of the V_ constants in game/combat/moves.blood.
const CLIP = '- jab cross elbow roundhouse backkick uppercut sweep knee shoulder pushkick palm parry throw whip roll slide dive vault land hit_f hit_b dazed getup reload reload_long toss swing_a swing_b swing_c lunge bash fin_shot fin_slam fin_break fin_spin bow whirl fan pickup kneel bent hook cartwheel axe fin_gunkata'.split(' ')
const LAYERS = ['Debug: brains and clips', 'Debug: collision', 'Debug: route map', 'Debug: everything']
export class Debug {
  constructor(view) { this.view = view; this.c = document.createElement('canvas'); this.c.className = 'debug'; view.after(this.c); this.x = this.c.getContext('2d'); this.on = -1 }
  next() { this.on = this.on >= LAYERS.length - 1 ? -1 : this.on + 1; this.c.hidden = this.on < 0; return LAYERS[this.on] || 'Debug off' }
  at(x, y, z) { const m = this.m, w = m[3] * x + m[7] * y + m[11] * z + m[15]; return w < 0.2 ? null : [(1 + (m[0] * x + m[4] * y + m[8] * z + m[12]) / w) * this.w / 2, (1 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / w) * this.h / 2] }
  ring(pts, shut = true) { const c = this.x; c.beginPath(); let n = 0; for (const p of pts) { if (!p) return false; n++ ? c.lineTo(...p) : c.moveTo(...p) } if (shut) c.closePath(); return true }
  disc(x, y, z, r) { return this.ring(Array.from({ length: 20 }, (_, i) => this.at(x + Math.cos(i * Math.PI / 10) * r, y, z + Math.sin(i * Math.PI / 10) * r))) }
  draw(sim, cam, hud) {
    if (this.on < 0) return; const d = devicePixelRatio || 1, W = this.view.clientWidth, H = this.view.clientHeight
    if (this.c.width !== Math.round(W * d) || this.c.height !== Math.round(H * d)) { this.c.width = Math.round(W * d); this.c.height = Math.round(H * d) }
    this.m = cam.slice(0, 16); this.w = W; this.h = H; const c = this.x; c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, W, H); c.lineWidth = 1.5
    if (this.on > 1) this.routes(sim); if (this.on === 1 || this.on === 3) this.solids(sim); if (this.on === 0 || this.on === 3) this.brains(sim, hud)
  }
  routes(sim) {
    const v = sim.probe('lw_debug', 1), nx = v[0], s = v[1], c = this.x
    for (let i = 2; i < v.length; i++) { const k = i - 2, x = (k % nx) * s, z = Math.floor(k / nx) * s, m = v[i]; if (m > 900) continue; const a = this.at(x + s / 2, 0.02, z + s / 2); if (!a || a[0] < -9 || a[1] < -9 || a[0] > this.w + 9 || a[1] > this.h + 9) continue
      if (!this.ring([this.at(x, 0.02, z), this.at(x + s, 0.02, z), this.at(x + s, 0.02, z + s), this.at(x, 0.02, z + s)])) continue; c.fillStyle = m < 0 ? 'rgba(255,60,60,.28)' : `hsla(${190 - Math.min(m, 24) * 6} 90% 60% / .3)`; c.fill() }
  }
  solids(sim) {
    const v = sim.probe('lw_debug', 0), c = this.x
    for (let i = 0; i < v.length; i += 7) {
      const [x, z, hx, hz, yaw, top, f] = v.subarray(i, i + 7); c.strokeStyle = f & 8 ? '#6fd3ff' : f & 4 ? '#8dff9a' : f & 2 ? '#ffb45e' : '#d58cff'
      if (!hz) { for (const y of [0, top]) if (this.disc(x, y, z, hx)) c.stroke(); continue }
      const s = Math.sin(yaw), k = Math.cos(yaw), q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [x + a * hx * k + b * hz * s, z - a * hx * s + b * hz * k])
      for (const y of [0, top]) if (this.ring(q.map(p => this.at(p[0], y, p[1])))) c.stroke(); for (const p of q) if (this.ring([this.at(p[0], 0, p[1]), this.at(p[0], top, p[1])], false)) c.stroke()
    }
    this.key([['#ffb45e', 'stops bodies and shots'], ['#8dff9a', 'can be vaulted'], ['#6fd3ff', 'glass'], ['#d58cff', 'stops bodies only']])
  }
  brains(sim, hud) {
    const v = sim.probe('lw_cast'), c = this.x; c.font = '600 13px ui-monospace,Menlo,monospace'; c.textAlign = 'left'
    for (let i = 0; i < v.length; i += 12) {
      const [kind, st, x, z, hp, plan, tell, arm, yaw, clip, t, r] = v.subarray(i, i + 12); if (st === 11) continue; const hot = tell > 0
      c.strokeStyle = !kind ? '#fff' : hot ? '#ff4d4d' : '#ffd36b'; if (this.disc(x, 0.03, z, r)) c.stroke(); if (this.ring([this.at(x, 0.03, z), this.at(x + Math.sin(yaw) * 0.9, 0.03, z + Math.cos(yaw) * 0.9)], false)) c.stroke()
      const p = this.at(x, 2.05, z); if (!p) continue; const l = [`${KIND[kind]} ${Math.max(0, Math.ceil(hp))}`, `${STATE[st]}${clip ? ` ${CLIP[clip]} ${t.toFixed(2)}s` : ''}`]; if (kind) l.push(`${PLAN[plan]}${hot ? ` in ${tell.toFixed(2)}s` : ''}`); if (arm) l.push(ARMS[arm])
      const w = Math.max(...l.map(s => c.measureText(s).width)) + 12; c.fillStyle = 'rgba(8,8,12,.78)'; c.fillRect(p[0] + 10, p[1] - 8, w, l.length * 16 + 6); c.fillStyle = hot ? '#ff9a9a' : '#f3ecdf'; l.forEach((s, k) => c.fillText(s, p[0] + 16, p[1] + 7 + k * 16))
    }
  }
  key(rows) { const c = this.x; c.font = '600 13px ui-monospace,Menlo,monospace'; rows.forEach(([k, s], i) => { const y = this.h * 0.42 + i * 20; c.fillStyle = 'rgba(8,8,12,.78)'; c.fillRect(20, y - 14, 210, 20); c.fillStyle = k; c.fillRect(26, y - 9, 10, 10); c.fillStyle = '#f3ecdf'; c.fillText(s, 44, y) }) }
}
