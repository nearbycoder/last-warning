// Writes the flat HUD array to the DOM, touching only what changed. Order of the array: Game.write_hud in game/present.blood.
import { ARMS, CHAINS, LINES, NUMBERS, PROMPTS, RANKS, STAGES, TAGS, TIPS, WAVES, num } from './text.js'
import { cap } from './input.js'
import { calm, progress, save, settings } from './store.js'
const $ = id => document.getElementById(id), OUT = 'cubic-bezier(.16,1,.3,1)'
const DEAD = 11, FIGHT = 2, FOCUS = 1, W = 12
/// One short movement on one element. Without motion it is a brief fade instead.
const punch = (el, from, ms = 320, ease = OUT) => el.animate(calm() ? [{ opacity: 0.35 }, { opacity: 1 }] : [from, {}], { duration: calm() ? 140 : ms, easing: ease })
export class Hud {
  constructor(input) {
    this.input = input; this.c = {}; this.el = {}
    for (const i of ['hud', 'safe', 'goalbox', 'goal', 'foes', 'tally', 'check', 'tip', 'boss', 'bosshp', 'bosslag', 'bossst', 'flow', 'rank', 'slash', 'meter', 'mult', 'score', 'ticker', 'chain', 'combo', 'chainname', 'combot', 'named', 'vale', 'hp', 'hplag', 'focus', 'gun', 'ammo', 'arm', 'mags', 'load', 'ask', 'askk', 'askt', 'say', 'who', 'line', 'card', 'cardk', 'cardt', 'hurt', 'sight', 'mark', 'rounds', 'reload', 'heat', 'frame', 'edge', 'tells', 'voice']) this.el[i] = $(i)
    const pool = (el, n, html) => { el.innerHTML = html.repeat(n); return [...el.children].map(e => ({ e, on: false })) }
    this.arrows = pool(this.el.edge, 10, '<svg viewBox="-12 -12 24 24"><path d="M9 0L-7-8l3.6 8L-7 8z"/></svg>')
    this.marks = pool(this.el.tells, 8, '<svg viewBox="-20 -20 40 40"><g class="out"><path/></g><path class="in"/></svg>')
    this.reset()
  }
  reset() { this.el.ticker.textContent = ''; this.shown = 0; this.sayT = this.cardT = this.nameT = this.endT = this.checkT = this.tipT = this.lull = this.most = this.clock = 0; this.hist = []; this.calls = {}; this.tipped = null; for (const k of ['say', 'card', 'named', 'chain', 'check', 'tip', 'boss', 'ask']) this.el[k].classList.remove('on'); for (const p of [...this.arrows, ...this.marks]) { p.on = false; p.e.classList.remove('on') } this.el.chain.dataset.end = ''; this.c = {} }
  set(k, v, f) { if (this.c[k] !== v) { const was = this.c[k]; this.c[k] = v; f(v, was) } }
  text(k, v) { this.set(k, v, x => { this.el[k].textContent = x }) }
  bar(k, v) { const q = Math.round(v * 400) / 400; this.set(k, q, x => { this.el[k].style.transform = `scaleX(${x})` }) }
  on(k, v, c = 'on') { this.set(k + c, !!v, x => this.el[k].classList.toggle(c, x)) }
  speak(t) { this.el.voice.textContent = t }
  say(id, secs) { const [w, l] = LINES[id] || []; if (!l || !settings.subtitles) return; this.el.who.textContent = w; this.el.line.textContent = l; this.c.sayon = null; this.on('say', true); this.sayT = secs + 0.4 }
  /// A title over the picture, for moments when nothing is trying to hit you.
  card(kind, small, big, secs) { const e = this.el.card; e.className = 'card ' + kind; this.el.cardk.textContent = small; this.el.cardt.textContent = big; void e.offsetWidth; e.classList.add('on'); this.cardT = secs; this.speak(`${big}. ${small}`) }
  draw(h, dt, live, cam, cast) {
    const E = this.el, w = innerWidth, y = innerHeight; this.clock += dt
    // Everything but the words steps back when the camera moves in.
    this.set('dim', Math.round((1 - Math.min(1, Math.max(0, h[21] - 0.15) * 1.9)) * 20) / 20, x => E.hud.style.setProperty('--d', x))
    this.set('hpv', Math.round(h[0] * 200), (v, was) => { if (was != null && v > was + 1) punch(E.hp, { filter: 'brightness(2.2)' }, 420) }); this.bar('hp', h[0]); this.bar('hplag', h[0]); this.on('vale', h[0] < 0.3, 'low'); this.bar('focus', h[7] / 100); this.on('vale', h[7] > 60, 'ready'); this.on('vale', h[19] & FOCUS, 'slow')
    // ── what is in your hands ──
    const a = h[1], gun = a >= 1 && a <= 7, blade = a >= 8 && a <= 10, item = a > 10, ammo = h[2], mag = Math.max(1, h[43]), dry = gun && !ammo && !h[3]
    this.set('arm', a, x => { E.arm.textContent = ARMS[x]; punch(E.gun, { transform: 'translateX(1.4em)', opacity: 0 }, 260) }); this.text('ammo', gun || blade ? String(ammo) : ''); this.on('gun', gun && ammo <= Math.max(1, mag * 0.2), 'dry')
    this.set('mags', gun ? dry ? 'throw' + this.input.pad : h[3] : item ? 'item' + this.input.pad : blade ? 'blade' : h[42] ? 'h' + h[42] : '', () => { E.mags.innerHTML = dry ? cap('fire', this.input) + ' to throw it' : gun ? h[3] > 6 ? `${h[3]} magazines` : h[3] ? '<i></i>'.repeat(h[3]) : 'last magazine' : item ? cap('fire', this.input) + ' to throw it' : blade ? 'swings left' : h[42] ? ARMS[h[42]] + ' holstered' : '' })
    this.bar('load', h[4]); this.on('gun', h[4] > 0, 'busy')
    this.set('rounds', gun ? ammo * 100 + mag : 0, () => { const s = 100 / mag, g = mag > 16 ? 0 : 2.4; E.rounds.style.strokeDasharray = !gun || !ammo ? '0 200' : g ? `0 ${g / 2} ` + `${s - g} ${g} `.repeat(ammo) + '0 200' : `${ammo * s} 200`; E.sight.classList.toggle('short', gun && ammo <= Math.max(1, mag * 0.2)) }); this.set('ring', Math.round(h[4] * 100), x => { E.reload.style.strokeDasharray = `${x} 200` }); this.set('heat', h[19] & FOCUS ? Math.round(h[7]) : 0, x => { E.heat.style.strokeDasharray = `${x} 200` })
    // ── flow ──
    this.set('rk', h[6], (r, was) => { E.rank.textContent = RANKS[r]; E.flow.dataset.r = r; if (r < was) punch(E.rank, { transform: 'translateY(.35em)', opacity: 0.2 }, 400) }); this.bar('meter', h[5] / 100)
    this.set('mult', h[11], (v, was) => { E.mult.textContent = '×' + v.toFixed(2).replace(/\.?0+$/, ''); if (v > was) punch(E.mult, { transform: 'scale(1.7)' }, 420) }); this.shown += (h[10] - this.shown) * Math.min(1, dt * 11); if (h[10] - this.shown < 1) this.shown = h[10]; this.text('score', num(this.shown))
    this.set('cb', h[8], (n, was) => { if (n < 4) return; this.endT = 0; E.chain.dataset.end = ''; E.combo.textContent = E.combo.dataset.n = n; const t = CHAINS.find(c => n >= c[0]); this.set('ct', t?.[1] || '', x => { E.chainname.textContent = x; if (x) punch(E.chainname, { transform: 'translateX(1.2em) scale(1.5)', opacity: 0 }, 420) }); if (n > was) punch(E.combo, { transform: `scale(${1.16 + Math.min(0.24, n * 0.006)})` }, 200) })
    if (this.endT > 0 && (this.endT -= dt) <= 0) { E.chain.dataset.end = ''; this.c.ct = '' } this.on('chain', h[8] > 3 || this.endT > 0); this.bar('combot', h[8] ? h[9] : 0)
    for (const li of E.ticker.children) if (this.clock - li.born > 4.2 && !li.out) { li.out = 1; li.classList.add('out') } if (this.nameT > 0 && (this.nameT -= dt) <= 0) this.on('named', false)
    // ── what is going on ──
    const st = h[17], n = h[20], fight = h[19] & FIGHT; this.text('goal', st === 7 ? (h[18] ? 'Wave ' + h[18] : 'Survive') : STAGES[st] || '')
    if (!n) this.most = 0; this.most = Math.max(this.most, n); this.set('tally', n > 0 && fight ? n * 100 + Math.min(this.most, 14) : 0, v => { E.tally.innerHTML = v && n <= 14 ? '<i></i>'.repeat(n) + '<i class="x"></i>'.repeat(Math.max(0, Math.min(this.most, 14) - n)) : ''; E.foes.textContent = v ? `${n} standing` : ''; E.tally.classList.toggle('alone', n < 2) }); if (this.checkT > 0 && (this.checkT -= dt) <= 0) this.on('check', false)
    this.on('boss', h[15] >= 0 && st === 5 && h[21] < 0.6); this.bar('bosshp', Math.max(0, h[15])); this.bar('bosslag', Math.max(0, h[15])); this.bar('bossst', h[16]); this.on('boss', h[16] > 0.7, 'near')
    // ── over the world ──
    const p = h[12], kind = p % 16
    if (kind && live && Math.abs(h[13]) < 0.97 && Math.abs(h[14]) < 0.95) { const [k, t] = kind === 1 ? ['use', ARMS[p >> 4]] : PROMPTS[kind] || ['use', '']; this.set('ak', k + t + this.input.pad, () => { E.askk.innerHTML = cap(k, this.input); E.askt.textContent = t }); E.ask.style.transform = `translate(${((h[13] * 0.5 + 0.5) * w).toFixed(1)}px,${((0.5 - h[14] * 0.5) * y).toFixed(1)}px) translate(-50%,-50%)`; this.on('ask', true); this.on('ask', kind === 2 || kind === 4 || kind === 6, 'hot'); this.set('now', kind === 3, x => { E.ask.classList.toggle('now', x); if (x) punch(E.ask.firstElementChild, { transform: 'scale(1.5)' }, 180) }) } else this.on('ask', false)
    this.around(h, fight ? cast : null, cam, w, y)
    if (this.sayT > 0 && (this.sayT -= dt) <= 0) this.on('say', false); if (this.cardT > 0 && (this.cardT -= dt) <= 0) E.card.classList.remove('on')
    const I = this.input; if (I.pad) { const r = y * 0.2, x0 = (h[44] * 0.5 + 0.5) * w, y0 = (0.5 - h[45] * 0.5) * y; E.sight.style.transform = `translate(${(x0 + I.aim[0] * r).toFixed(1)}px,${(y0 + I.aim[1] * r).toFixed(1)}px)`; this.c.sx = null } else this.set('sx', I.x + ',' + I.y, () => { E.sight.style.transform = `translate(${I.x}px,${I.y}px)` })
    if (live) this.coach(h, dt, I)
  }
  /// People you can't see, and (if asked for) a shape over anyone about to attack.
  around(h, cast, m, w, y) {
    let na = 0, nt = 0; const em = this.em ||= parseFloat(getComputedStyle(this.el.edge).fontSize), show = (p, x, y, r, s, o) => { p.e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) rotate(${r.toFixed(2)}rad) scale(${s.toFixed(2)})`; if (!p.on) { p.on = true; p.e.classList.add('on') } if (p.hot !== o) { p.hot = o; p.e.classList.toggle('hot', o) } }
    if (cast) for (let i = W; i + W <= cast.length; i += W) {
      if (cast[i + 1] === DEAD) continue; const x = cast[i + 2], z = cast[i + 3], plan = cast[i + 5], tell = cast[i + 6], at = (q, k) => { const c = m[3] * x + m[7] * q + m[11] * z + m[15]; return c < 0.1 ? 9 : (m[k] * x + m[4 + k] * q + m[8 + k] * z + m[12 + k]) / c }, X = at(1, 0), Y = at(1, 1), hot = plan > 0 && tell > 0
      if (Math.abs(X) > 0.97 || Math.abs(Y) > 0.96) {
        if (!settings.threats || na >= this.arrows.length) continue; const cx = (h[44] * 0.5 + 0.5) * w, cy = (0.5 - h[45] * 0.5) * y, dx = (X * 0.5 + 0.5) * w - cx, dy = (0.5 - Y * 0.5) * y - cy, pad = em * 1.05, t = Math.min(dx > 0 ? (w - pad - cx) / dx : dx < 0 ? (pad - cx) / dx : 9, dy > 0 ? (y - pad - cy) / dy : dy < 0 ? (pad - cy) / dy : 9)
        // Slide along the edge past anything written in the corners.
        let ax = cx + dx * t, ay = cy + dy * t; const s = Math.max(0, (w - y * 1.95) / 2), L = ax < cx, T = ay < cy, bw = (L ? T ? 17 : 18 : T ? 15 : 12) * em + s, bh = (L ? T ? 5.5 : 4.2 : T ? 13 : 6) * em; if ((L ? ax : w - ax) < bw && (T ? ay : y - ay) < bh) { if ((L ? ax : w - ax) < pad + 2) ay = T ? bh : y - bh; else if ((L ? ax : w - ax) > s - em) ax = L ? bw : w - bw }
        show(this.arrows[na++], ax, ay, Math.atan2(dy, dx), Math.max(0.75, 1.25 - Math.hypot(X, Y) * 0.16), hot)
      } else if (settings.tells && hot && nt < this.marks.length) {
        const q = this.marks[nt++], k = plan === 1 ? 't' : plan === 2 ? 'o' : 's'; if (q.k !== k) { q.k = k; for (const p of q.e.querySelectorAll('path')) p.setAttribute('d', { t: 'M0-9L9 7H-9z', o: 'M0-8a8 8 0 1 0 .01 0z', s: 'M-7.5-7.5h15v15h-15z' }[k]) }
        q.e.firstElementChild.style.transform = `scale(${(1 + Math.min(1, tell / 0.6) * 1.2).toFixed(2)})`; show(q, (X * 0.5 + 0.5) * w, (0.5 - at(cast[i] === 4 ? 2.75 : 2.45, 1) * 0.5) * y, 0, 1, tell < 0.16)
      }
    }
    for (const [l, n] of [[this.arrows, na], [this.marks, nt]]) for (let i = n; i < l.length && l[i].on; i++) { l[i].on = false; l[i].e.classList.remove('on') }
  }
  /// One reminder at a time, until each thing has been done once.
  coach(h, dt, I) {
    const L = progress.learned, T = this.tipped; if (!settings.hints || this.bot) { this.on('tip', false); return } this.moved = (this.moved || 0) + (I.down.has(settings.binds.up) || I.down.has(settings.binds.left) || I.down.has(settings.binds.right) || I.down.has(settings.binds.down) || I.pad && I.aim[1] !== -1 ? dt : 0); if (this.moved > 0.5) this.learn('move')
    if (T) { if (L[T] || (this.tipT -= dt) <= 0) { if (!L[T]) this.calls[T] = this.clock; this.tipped = null; this.lull = L[T] ? 1.2 : 5; this.on('tip', false) } return } if ((this.lull -= dt) > 0 || h[21] > 0.3) return
    const gun = h[1] >= 1 && h[1] <= 7, when = { move: 1, fire: gun, throw: gun && !h[2] && !h[3], counter: h[19] & FIGHT, slide: gun && h[2] > 3, grab: h[12] % 16 === 6, focus: h[7] > 65 && h[20] > 3, vary: this.stale > 2 }
    for (const k of ['throw', 'move', 'fire', 'grab', 'counter', 'slide', 'vary', 'focus']) if (when[k] && !L[k] && !(this.clock - this.calls[k] < 20)) { const [keys, t] = TIPS[k]; this.tipped = k; this.tipT = 9; this.el.tip.innerHTML = (k === 'move' && I.pad ? cap('up', I) : keys.map(q => cap(q, I)).join('')) + `<span>${t}</span>`; this.on('tip', true); return }
  }
  learn(k) { if (!progress.learned[k]) { progress.learned[k] = 1; save() } }
  /// A deed lands: name it, price it, and see whether it finishes a named pair.
  deed(tag, pts, fresh) {
    const E = this.el; this.stale = fresh < 0.45 ? (this.stale || 0) + 1 : 0; if (!this.bot) { const l = { 0: 'fire', 1: 'fire', 2: 'fire', 13: 'slide', 7: 'counter', 8: 'grab', 9: 'throw' }[tag]; if (l) this.learn(l); if (fresh > 0.99 && this.tipped === 'vary') this.learn('vary') }
    if (settings.ticker) {
      const top = E.ticker.firstChild, big = pts >= 150 || tag === 10 || tag === 29
      // The same thing again adds to its own line, so repetition reads as repetition.
      if (top?.tag === tag && !big && !top.big && !top.out) { top.born = this.clock; top.sum += pts; top.children[1].textContent = `×${++top.n}`; top.lastChild.textContent = num(top.sum); top.className = fresh < 0.45 ? 'stale' : ''; punch(top, { transform: 'translateX(.5em)' }, 160) } else {
      const li = document.createElement('li'); li.innerHTML = '<b></b><s></s><i></i>'; li.firstChild.textContent = TAGS[tag]; li.lastChild.textContent = num(pts); Object.assign(li, { born: this.clock, tag, sum: pts, n: 1, big }); li.className = big ? 'big' : fresh < 0.45 ? 'stale' : ''; E.ticker.prepend(li)
      punch(li, big ? { transform: 'translateX(2.2em) scale(1.9)', opacity: 0 } : { transform: 'translateX(1.6em)', opacity: 0 }, big ? 380 : 220); while (E.ticker.children.length > (settings.hudScale > 1.25 ? 3 : 5)) E.ticker.lastChild.remove() }
    }
    const now = this.clock; this.hist = this.hist.filter(x => now - x.t < 2.6).slice(-3); for (const [a, b, name] of NUMBERS) if (b === tag && this.hist.some(x => x.tag === a) && !(now - this.calls[name] < 9)) { this.calls[name] = now; if (settings.ticker) { E.named.textContent = name; this.c.namedon = null; this.on('named', true); this.nameT = 1.7; punch(E.named, { transform: 'translateX(1.5em) scale(1.6)', opacity: 0, letterSpacing: '.12em' }, 460) } break } this.hist.push({ tag, t: now })
    if (tag === 29) this.card('last', num(pts) + ' points', TAGS[29], 1.7)
  }
  rank(r) {
    const E = this.el; if (r < 1) return; punch(E.rank, { transform: `translateX(.2em) scale(${1.7 + r * 0.25})`, opacity: 0 }, 460); if (settings.flashes) E.slash.animate(calm() ? [{ opacity: 0.6, transform: 'none' }, { opacity: 0 }] : [{ transform: 'skewX(-13deg) scaleX(0)', transformOrigin: '100% 0', opacity: 1 }, { transform: 'skewX(-13deg) scaleX(1)', transformOrigin: '100% 0', opacity: 1, offset: 0.35 }, { transform: 'skewX(-13deg) scaleX(1)', transformOrigin: '0 0', opacity: 1, offset: 0.36 }, { transform: 'skewX(-13deg) scaleX(0)', transformOrigin: '0 0', opacity: 1 }], { duration: 620, easing: 'cubic-bezier(.6,0,.2,1)' })
    if (r === 4 && settings.flashes) E.frame.animate([{ opacity: settings.flashes }, { opacity: 0 }], { duration: 1500, easing: 'ease-out' })
  }
  event(k, a, b, c) {
    const E = this.el
    if (k === 1) this.deed(a, b, c); else if (k === 4) this.say(a, b); else if (k === 6) this.rank(a)
    else if (k === 3) { punch(E.goalbox, { transform: 'translateX(-1em)', opacity: 0 }, 700); if (STAGES[a]) this.speak(STAGES[a]) }
    else if (k === 5) { E.hurt.style.setProperty('--x', 50 - a * 50 + '%'); E.hurt.style.setProperty('--y', 50 - b * 50 + '%'); E.hurt.animate([{ opacity: settings.flashes }, { opacity: 0 }], { duration: 650, easing: 'ease-out' }); punch(E.vale, { transform: 'translateX(-.7em)' }, 260) }
    else if (k === 9) this.card('host', 'Your host this evening', 'The Maître', 3.1)
    else if (k === 10) c ? this.card('wave', a === 1 ? 'The doors are open' : 'The doors open again', 'Wave ' + a, 1.8) : this.card('wave', 'The Velvet Room', WAVES[a] || '', 1.8)
    else if (k === 12) { this.on('check', true); this.checkT = 3.6; this.speak('Checkpoint reached') }
    else if (k === 13) { if (b) { E.chain.dataset.end = 'broken'; this.endT = 0.9 } else { E.chain.dataset.end = 'kept'; this.endT = 1.1; punch(E.combo, { transform: 'scale(1.3)', color: '#fff' }, 500) } }
    else if (k === 14) { E.mark.classList.toggle('kill', !!b); E.mark.animate([{ opacity: 1, transform: `scale(${b ? 1.6 : 1.25})` }, { opacity: 1, offset: 0.6 }, { opacity: 0, transform: 'scale(1)' }], { duration: b ? 300 : 170, easing: OUT }) }
  }
}
