// Keyboard, mouse and twin-stick pads, merged into one per-tick input. Latest device wins.
import { settings } from './store.js'
const BIT = { fire: 1, strike: 2, dodge: 4, slide: 8, use: 16, focus: 32, reload: 64, grab: 128 }, PAD = 256
const PADMAP = { 0: BIT.dodge, 1: BIT.slide, 2: BIT.strike, 3: BIT.use, 4: BIT.grab, 5: BIT.strike, 6: BIT.focus, 7: BIT.fire, 11: BIT.reload, 13: BIT.reload }
const NAV = { 9: 'pause', 12: 'up', 13: 'down', 14: 'left', 15: 'right', 0: 'ok', 1: 'back', 4: 'prev', 5: 'next', 2: 'alt', 3: 'more' }, HOLD = { up: 1, down: 1, left: 1, right: 1 }
const clamp = (x, a, b) => Math.min(b, Math.max(a, x))
export class Input {
  constructor(el) {
    this.el = el; this.down = new Set(); this.tapped = new Set(); this.x = innerWidth / 2; this.y = innerHeight / 3; this.pad = false; this.brand = 'xbox'; this.on = false; this.was = {}; this.rep = {}; this.hush = new Set(); this.aim = [0, -1]
    const press = c => { if (this.capture) return this.caught(c); this.down.add(c); this.tapped.add(c); this.use(false) }
    addEventListener('keydown', e => { if (this.capture) { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) this.caught(e.code); return } if (this.on && ['Space', 'ArrowUp', 'ArrowDown', 'Tab', 'AltLeft', 'Quote', 'Slash'].includes(e.code)) e.preventDefault(); if (!e.repeat) press(e.code) }, true)
    addEventListener('keyup', e => this.down.delete(e.code)); addEventListener('blur', () => { this.down.clear(); this.onBlur?.() })
    // While a key is being chosen, any mouse button anywhere counts, and must not also press what is under it.
    addEventListener('pointerdown', e => { if (!this.capture) return; e.preventDefault(); e.stopImmediatePropagation(); const eat = c => { c.preventDefault(); c.stopImmediatePropagation() }; addEventListener('click', eat, { capture: true, once: true }); setTimeout(() => removeEventListener('click', eat, true), 400); this.caught('Mouse' + e.button) }, true)
    el.addEventListener('pointerdown', e => { press('Mouse' + e.button); this.move(e); if (this.on) { e.preventDefault(); this.grip() } }); addEventListener('pointerup', e => this.buttons(e))
    addEventListener('pointermove', e => { this.move(e); this.buttons(e) }); addEventListener('contextmenu', e => { if (this.on || this.hot || e.target === el || ['dead', 'done'].includes(document.body.dataset.screen)) e.preventDefault() })
    addEventListener('gamepaddisconnected', () => { if (this.pad) { this.use(false); this.onLost?.() } })
    navigator.keyboard?.getLayoutMap?.().then(m => { keys = m }).catch(() => {})
  }
  caught(c) { const f = this.capture; this.capture = null; this.hot = performance.now(); setTimeout(() => { this.hot = 0 }, 300); f(c) }
  // Only the first mouse button down sends pointerdown, and only the last one up sends pointerup. Those in between arrive as pointermove.
  buttons(e) { for (const [n, bit] of [[0, 1], [1, 4], [2, 2], [3, 8], [4, 16]]) { const c = 'Mouse' + n; if (!(e.buttons & bit)) this.down.delete(c); else if (e.button === n && e.target === this.el && !this.down.has(c)) { this.down.add(c); this.tapped.add(c); this.use(false) } } }
  use(pad) { if (this.pad !== pad) { this.pad = pad; this.onDevice?.(pad) } }
  move(e) {
    if (this.pad && Math.abs(e.movementX) + Math.abs(e.movementY) > 3) this.use(false)
    if (document.pointerLockElement === this.el) { this.x = clamp(this.x + e.movementX * settings.sens, 0, innerWidth); this.y = clamp(this.y + e.movementY * settings.sens, 0, innerHeight) } else { this.x = e.clientX; this.y = e.clientY }
    this.dx = (this.dx || 0) + e.movementX; this.dy = (this.dy || 0) + e.movementY
  }
  // Pointer lock is refused for a moment after Escape; the ordinary cursor carries on until the next click.
  grip() { if (settings.lock && !this.pad && document.pointerLockElement !== this.el) try { this.el.requestPointerLock()?.catch?.(() => {}) } catch {} }
  loose() { if (document.pointerLockElement) document.exitPointerLock() }
  // Whatever confirmed the menu must not also dodge or shoot on the first tick. Movement keys stay down.
  quiet() { for (const c of ['Space', 'Enter', settings.binds.reload, 'Mouse0', 'Mouse2']) { this.down.delete(c); this.tapped.delete(c) } this.gamepad()?.buttons.forEach((b, i) => { if (b.pressed) this.hush.add(i) }) }
  // A tap between two frames still counts once.
  held(a) { const c = settings.binds[a]; return this.down.has(c) || this.tapped.has(c) }
  gamepad() { let g = null; for (const p of navigator.getGamepads?.() || []) if (p?.connected && p.mapping === 'standard') { g = p; break } return g }
  sticks(g) { const dead = (x, y, d) => { const l = Math.hypot(x, y); return l < d ? [0, 0] : [x / l * Math.min(1, (l - d) / (0.95 - d)), y / l * Math.min(1, (l - d) / (0.95 - d))] }, [lx, ly, rx, ry] = g.axes; return [dead(lx, ly, settings.dead), dead(rx, ry, settings.dead + 0.06)] }
  read() {
    const o = { mx: 0, my: 0, ax: 0, ay: 0, b: 0 }, g = this.gamepad()
    if (g) {
      const [m, a] = this.sticks(g); this.brand = /054c|sony|dualsense|dualshock|playstation/i.test(g.id || '') ? 'ps' : 'xbox'
      if (g.buttons.some(b => b.pressed) || m[0] || m[1] || a[0] || a[1]) this.use(true)
      for (const i of this.hush) if (!g.buttons[i]?.pressed) this.hush.delete(i)
      if (this.pad) { o.mx = m[0]; o.my = m[1]; o.ax = a[0]; o.ay = a[1]; o.b = PAD; const k = a[0] || a[1] ? a : m; if (k[0] || k[1]) this.aim = k; for (const i in PADMAP) if (!this.hush.has(+i) && (g.buttons[i]?.pressed || g.buttons[i]?.value > 0.35)) o.b |= PADMAP[i] }
      this.edges(g)
    }
    if (!this.pad) {
      o.mx = +this.held('right') - +this.held('left'); o.my = +this.held('down') - +this.held('up'); const r = this.box ||= this.el.getBoundingClientRect(), h = r.height / 2; o.ax = (this.x - r.left - r.width / 2) / h; o.ay = -(this.y - r.top - h) / h
      for (const k in BIT) if (this.held(k)) o.b |= BIT[k]
    }
    return o
  }
  after() { this.tapped.clear() }
  // Menu steps from the pad: once on the press, then repeating while a direction is held.
  edges(g) {
    const t = performance.now(), ax = i => this.flying ? 0 : Math.abs(g.axes[i]) > 0.6 ? Math.sign(g.axes[i]) : 0, x = ax(0), y = ax(1), now = {}
    for (const i in NAV) if (g.buttons[i]?.pressed) now[NAV[i]] = 1
    if (y) now[y > 0 ? 'down' : 'up'] = 1; else if (x) now[x > 0 ? 'right' : 'left'] = 1
    for (const k in now) if (!this.was[k]) { this.rep[k] = t + 380; this.onNav?.(k) } else if (HOLD[k] && t > this.rep[k]) { this.rep[k] = t + 95; this.onNav?.(k, true) }
    this.was = now
  }
  rumble(s, w, ms) { if (this.pad && settings.rumble) this.gamepad()?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: s, weakMagnitude: w }).catch?.(() => {}) }
}
// ── names and pictures of buttons ──
let keys = null
const NICE = { Space: 'Space', ShiftLeft: 'Shift', ShiftRight: 'R Shift', ControlLeft: 'Ctrl', ControlRight: 'R Ctrl', AltLeft: 'Alt', AltRight: 'R Alt', MetaLeft: 'Cmd', Escape: 'Esc', Enter: 'Enter', Backspace: 'Backspace', CapsLock: 'Caps', Tab: 'Tab' }
const PADS = { fire: 'RT', strike: 'X', dodge: 'A', slide: 'B', use: 'Y', grab: 'LB', focus: 'LT', reload: 'down', up: 'L', down: 'L', left: 'L', right: 'L', ok: 'A', back: 'B', alt: 'X', more: 'Y', prev: 'LB', next: 'RB', pause: 'Start' }
const PS = { RT: 'R2', LT: 'L2', LB: 'L1', RB: 'R1', Start: 'Options' }, SHAPE = { A: 'M4 4l8 8M12 4l-8 8', B: 'M8 3a5 5 0 1 0 .01 0z', X: 'M3.5 3.5h9v9h-9z', Y: 'M8 3l5.4 9.4H2.6z' }
const ARROW = { Up: 'M8 13V3M4 7l4-4 4 4', Down: 'M8 3v10M4 9l4 4 4-4', Left: 'M13 8H3M7 4L3 8l4 4', Right: 'M3 8h10M9 4l4 4-4 4' }, MICE = ['left', 'middle', 'right', 'back', 'forward']
const svg = (d, c = '') => `<svg viewBox="0 0 16 16" class="ico ${c}" aria-hidden="true"><path d="${d}"/></svg>`
const mouse = b => `<svg viewBox="0 0 16 20" class="ico mouse" aria-hidden="true"><path d="M2 8a6 6 0 0 1 12 0v4a6 6 0 0 1-12 0zM2 8.5h12M8 2v6.5"/>${b === 0 ? '<path class="f" d="M2.2 8.3A5.8 5.8 0 0 1 7.8 2.2v6.1z"/>' : b === 2 ? '<path class="f" d="M13.8 8.3A5.8 5.8 0 0 0 8.2 2.2v6.1z"/>' : '<path class="f" d="M7 3.5h2v4H7z"/>'}</svg>`
export const keyName = c => { if (/^Mouse/.test(c)) return `${MICE[+c.slice(5)] || c.slice(5)} mouse`; if (/^Arrow/.test(c)) return c.slice(5) + ' arrow'; return NICE[c] || keys?.get(c)?.toUpperCase() || c.replace(/^Key|^Digit/, '') }
/// Plain words for an action's button, for labels and screen readers.
export const label = (a, pad, brand) => { if (!pad) return keyName(settings.binds[a] || a); const p = PADS[a] || a; return p === 'down' ? 'D-pad down' : p === 'L' ? 'Left stick' : brand === 'ps' ? PS[p] || { A: 'Cross', B: 'Circle', X: 'Square', Y: 'Triangle' }[p] || p : p }
/// The same button drawn as a keycap.
export function cap(a, input) {
  if (input?.pad) { const p = PADS[a] || a, ps = input.brand === 'ps'; return p === 'down' ? `<kbd>${svg(ARROW.Down)}</kbd>` : SHAPE[p] ? `<kbd class="round">${ps ? svg(SHAPE[p]) : p}</kbd>` : `<kbd class="pill">${ps ? PS[p] || p : p}</kbd>` }
  const c = settings.binds[a] || a; return /^Mouse[0-2]$/.test(c) ? `<kbd class="bare">${mouse(+c.slice(5))}</kbd>` : /^Arrow/.test(c) ? `<kbd>${svg(ARROW[c.slice(5)])}</kbd>` : `<kbd>${keyName(c)}</kbd>`
}
