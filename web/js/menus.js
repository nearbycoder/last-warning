// Every screen that isn't the fight: what they say, and how you move around them.
import { ACTS, AXES, CUTS, DEATHS, FLOW, GRADES, LESSONS, LEVELS, MODES, OPTIONS, PLACES, STAGES, mmss, num } from './text.js'
import { cap, label } from './input.js'
import { bestOf, calm, dropReplay, listReplays, progress, save, settings, slot } from './store.js'
const $ = id => document.getElementById(id), esc = s => String(s).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`), OPT = Object.fromEntries(OPTIONS.flatMap(([, l]) => l.map(o => [o.k, o])))
const plus = g => g.replace('+', '<i class="plus"><span class="sr">+</span></i>'), letter = i => `<em class="g${i}">${plus(GRADES[i])}</em>`
export const day = () => { const d = new Date(); return d.getUTCFullYear() * 10000 + (d.getUTCMonth() + 1) * 100 + d.getUTCDate() }
const dayOf = id => id === 'daily' ? day() : null
/// Modes made of stages, which can be picked up again part of the way through.
export const staged = id => ['story', 'glass', 'improviser'].includes(id)
/// The best to show for a mode, and where it began: the whole thing if it has been finished, or else from a checkpoint.
const standing = id => { const from = [0, 1, 2, 3, 4, 5].slice(0, staged(id) ? 6 : 1).find(i => bestOf(slot(id, i), settings.level, dayOf(id))); return [from == null ? null : bestOf(slot(id, from), settings.level, dayOf(id)), from] }
export class Menus {
  /// `host` is what the page lends the menus: { S, input, start, watch, changed, quality, size }.
  constructor(host) { this.h = host; this.tab = 0; this.modes() }
  // ── title ──
  modes() {
    const box = $('modes'); box.textContent = ''
    for (const m of MODES) { const b = document.createElement('button'); b.textContent = m.name; b.dataset.m = m.id; b.setAttribute('aria-describedby', 'note best'); b.onfocus = () => this.pick(m); b.onclick = () => this.h.start(m); box.append(b) }
    $('later').onclick = () => this.h.start(MODES[0], progress.stage); this.pick(MODES.find(m => m.id === progress.mode) || MODES[0])
  }
  pick(m) {
    this.mode = m; for (const b of $('modes').children) { const on = b.dataset.m === m.id, [r] = standing(b.dataset.m); b.classList.toggle('sel', on); if (on) b.dataset.first = 1; else delete b.dataset.first; b.dataset.best = r ? GRADES[r.letter] : ''; b.title = '' }
    const [r, from] = standing(m.id); $('note').textContent = m.note
    $('best').innerHTML = r ? `<span>${m.id === 'daily' ? 'Best today' : from ? `Best from ${PLACES[from]}` : 'Best'}</span>${letter(r.letter)}<b>${num(r.score)}</b><span>${m.id === 'endless' ? 'wave ' + r.wave : mmss(r.time)}</span>` : `<span>${m.id === 'sandbox' ? 'Nothing is scored here' : m.id === 'daily' ? 'Not played yet today' : `No score yet on ${LEVELS[settings.level].name}`}</span>`
    const go = m.id === 'story' && progress.stage > 0; $('later').hidden = !go; $('later').textContent = `Start from ${PLACES[progress.stage] || PLACES[0]}`; this.levels()
  }
  levels() {
    const box = $('levels'); if (!box.children.length) LEVELS.forEach((l, i) => { const b = document.createElement('button'); b.textContent = l.name; b.setAttribute('role', 'radio'); b.onclick = () => this.level(i); box.append(b) })
    ;[...box.children].forEach((b, i) => { const on = i === settings.level; b.setAttribute('aria-checked', on); b.tabIndex = on ? 0 : -1 }); $('levelnote').textContent = LEVELS[settings.level].note
  }
  level(i) { settings.level = Math.max(0, Math.min(LEVELS.length - 1, i)); save(); this.pick(this.mode); $('voice').textContent = `${LEVELS[settings.level].name}. ${LEVELS[settings.level].note}`; if ($('levels').contains(document.activeElement)) $('levels').children[settings.level].focus() }
  // ── settings ──
  settings(tab = this.tab) {
    this.tab = tab; $('tabs').innerHTML = OPTIONS.map(([n], i) => `<button role="tab" id="tab${i}" aria-controls="opts" aria-selected="${i === tab}" tabindex="${i === tab ? 0 : -1}" data-tab="${i}"${i === tab ? ' data-first="1"' : ''}>${n}</button>`).join(''); $('opts').setAttribute('aria-labelledby', 'tab' + tab)
    $('opts').innerHTML = OPTIONS[tab][1].map(o => {
      const v = o.k === 'calm' ? calm() : settings[o.k], id = 'o-' + o.k, d = `aria-describedby="n-${o.k}"`
      const c = o.pick ? `<div class="seg" role="radiogroup" aria-label="${o.name}">${Object.entries(o.pick).map(([k, n]) => `<button type="button" role="radio" data-pick="${o.k}" data-v="${k}" aria-checked="${k === v}" tabindex="${k === v ? 0 : -1}">${n}</button>`).join('')}</div>`
        : o.min == null ? `<input type="checkbox" role="switch" id="${id}" name="${o.k}" ${d}${v ? ' checked' : ''}>` : `<input type="range" id="${id}" name="${o.k}" ${d} min="${o.min}" max="${o.max}" step="0.05" value="${v}" style="--v:${(v - o.min) / (o.max - o.min)}" aria-valuetext="${o.fmt(v)}"><output>${o.fmt(v)}</output>`
      return `<div class="opt${o.pick ? ' tall' : ''}"><label ${o.pick ? '' : `for="${id}"`}>${o.name}</label><p id="n-${o.k}">${o.note}</p>${c}</div>`
    }).join('') + (tab === 4 ? '<p class="after"><button type="button" data-go="how">Change keys</button></p>' : ''); $('opts').scrollTop = 0; this.live()
  }
  /// The line under the picture settings: what the machine is really doing.
  live() { const e = $('readout'); if (!e) return; e.hidden = this.tab !== 0; if (!this.tab) { const q = this.h.size(); e.textContent = `${settings.quality === 'auto' ? `Automatic chose ${OPT.quality.pick[q.q]}. ` : ''}Drawing ${q.w} × ${q.h} at ${q.fps} frames a second.` } }
  set(k, v, el) { settings[k] = v; if (el?.type === 'range') { const o = OPT[k]; el.style.setProperty('--v', (v - o.min) / (o.max - o.min)); el.nextElementSibling.textContent = o.fmt(v); el.setAttribute('aria-valuetext', o.fmt(v)) } this.h.changed(k) }
  // ── how to play ──
  how() {
    $('flowlist').innerHTML = FLOW.map(([h, p, run], i) => `<li><h3>${h}</h3><p>${p}</p><ol class="run">${run.map(([a, n, v], j) => `<li style="--d:${i * 0.22 + j * 0.13}s;--s:${v ? 0.92 + v / 180 * 0.5 : 0.92}"${n === 'Again' ? ' class="stale"' : ''}>${cap(a, this.h.input)}<span>${n}</span>${v ? `<b>${v}</b>` : ''}</li>`).join('')}</ol></li>`).join(''); this.binds()
  }
  binds() { const I = this.h.input; $('binds').innerHTML = ACTS.filter(([k]) => !I.pad || !['left', 'down', 'right'].includes(k)).map(([k, n]) => I.pad && k === 'up' ? [k, 'Move'] : [k, n]).map(([k, n]) => `<div><span>${n}</span><button data-bind="${k}" aria-label="${n}: ${label(k, I.pad, I.brand)}. Select to change">${cap(k, I)}</button></div>`).join(''); $('bindnote').textContent = I.pad ? 'Controller buttons are fixed. These are what they do.' : 'Select a key to change it. If it is already taken, the two swap.' }
  rebind(b) { if (this.h.input.pad) return; const k = b.dataset.bind; b.classList.add('wait'); b.innerHTML = '<kbd>Press a key</kbd>'; this.h.input.capture = c => { if (c !== 'Escape') { for (const o in settings.binds) if (settings.binds[o] === c) settings.binds[o] = settings.binds[k]; settings.binds[k] = c; save() } this.how(); document.querySelector(`[data-bind=${k}]`)?.focus() } }
  // ── replays ──
  async reels() {
    const l = await listReplays(), box = $('reellist'); box.innerHTML = l.length ? '' : '<p class="note">Nothing yet. Every run you finish or lose is kept here, on this device, and you can fly a camera through it. The last eight stay.</p>'
    for (const x of l) {
      const d = new Date(x.at), row = document.createElement('div'); row.className = 'reel'; const when = d.toDateString() === new Date().toDateString() ? 'Today' : d.toLocaleDateString(undefined, { day: 'numeric', month: 'long' }), name = `${x.name}, ${LEVELS[x.o.level]?.name || 'Evening'}`
      row.innerHTML = `<button class="open" aria-label="Watch ${esc(name)}, ${x.won ? GRADES[x.letter] : 'fell'}, ${num(x.score)} points, ${when}"><span class="pic"></span>${x.won || x.id === 'endless' ? letter(x.letter) : '<em class="fell">Fell</em>'}<span class="what"><b>${esc(name)}</b><span>${when}, ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span></span><span class="n"><b>${num(x.score)}</b><span>${mmss(x.time)}</span></span></button><button class="bin" aria-label="Delete this replay">Delete</button>`
      if (x.thumb) { const u = URL.createObjectURL(x.thumb); row.querySelector('.pic').style.backgroundImage = `url(${u})`; setTimeout(() => URL.revokeObjectURL(u), 30000) }
      row.firstChild.onclick = () => this.h.watch(x); row.lastChild.onclick = async e => { const b = e.currentTarget; if (!b.classList.contains('sure')) { b.classList.add('sure'); b.textContent = 'Sure?'; b.onblur = () => { b.classList.remove('sure'); b.textContent = 'Delete' }; return } await dropReplay(x.at); await this.reels(); $('reels').querySelector('button')?.focus() }; box.append(row)
    }
  }
  // ── pause, death, results ──
  paused(h, run) { $('pausefacts').innerHTML = [['Mode', `${run.m.name}, ${LEVELS[run.o.level].name}`], ['Now', h[17] === 7 ? `Wave ${h[18]}` : STAGES[h[17]]], ['Time', mmss(h[31])], ['Score', num(h[10])], ['Longest chain', h[33]], ['Hits taken', h[37]], ['On course for', h[32] ? GRADES[h[30]] : 'Too soon to say']].map(([a, b]) => `<div><dt>${a}</dt><dd>${esc(b)}</dd></div>`).join(''); const c = staged(run.m.id); document.querySelector('#pause [data-act=retry]').textContent = c && this.h.S.stage > 0 ? 'Restart from checkpoint' : 'Restart' }
  dead(h, run, killer, one) { $('deadline').textContent = one ? 'That was the take.' : DEATHS[(progress.runs + h[32]) % DEATHS.length]; $('deadnote').textContent = LESSONS[killer] || LESSONS[0]; $('deadsub').textContent = `${STAGES[h[17]] || ''}. ${mmss(h[31])}, ${num(h[10])} points.`; $('again').firstChild.textContent = one ? 'From the top' : 'Get up'; this.keys() }
  results(x, run, won, was, better) {
    const L = $('letter'); L.innerHTML = plus(GRADES[x.letter]); L.className = GRADES[x.letter].length > 2 ? 'word' : ''; $('donehead').textContent = won ? 'Contract closed' : `Wave ${x.wave}`; $('donesub').textContent = `${run.m.name}, ${LEVELS[run.o.level].name}${run.o.stage ? `, from ${PLACES[run.o.stage]}` : ''}`
    const next = CUTS[x.letter + 1], short = Math.max(1, Math.ceil((next - x.sum) * 100)); $('gap').textContent = x.letter >= 6 ? 'There is nothing above this.' : x.letter === 5 && x.sum >= next ? 'Two hits or fewer would have made it Legendary.' : `${short} ${short === 1 ? 'point' : 'points'} short of ${GRADES[x.letter + 1]}`
    $('versus').textContent = !was ? 'Your first score here' : better ? `${num(x.score - was.score)} over your best` : `${num(was.score - x.score)} under your best`; $('versus').className = better ? 'up' : ''
    // The axis that cost the most gets the advice.
    const cost = AXES.map(([, i, w]) => (1 - x.axes[i]) * w), worst = cost.indexOf(Math.max(...cost)); $('axes').innerHTML = AXES.map(([n, i, , tip], k) => `<div class="${k === worst && x.letter < 6 ? 'worst' : ''}"><dt>${n}</dt><dd class="b"><u style="--v:${x.axes[i].toFixed(3)};--d:${0.35 + k * 0.12}s"></u></dd><dd class="v">${Math.round(x.axes[i] * 100)}</dd>${k === worst && x.letter < 6 ? `<dd class="tip">${tip}</dd>` : ''}</div>`).join('')
    $('facts').innerHTML = [['Time', mmss(x.time)], ['Taken down', x.kills], ['Longest chain', x.best], ['Different moves', x.kinds], ['Finishers', x.fin], ['Counters', x.counters], ['Perfect dodges', x.perfect], ['Hits taken', x.hits]].map(([n, v]) => `<li><span>${n}</span><b>${v}</b></li>`).join(''); this.count($('total'), x.score); this.keys()
  }
  count(e, to) { cancelAnimationFrame(e.raf); if (calm()) { e.textContent = num(to); return } const t0 = performance.now(), f = t => { const k = Math.min(1, Math.max(0, (t - t0 - 250) / 1100)); e.textContent = num(to * (1 - (1 - k) ** 3)); if (k < 1) e.raf = requestAnimationFrame(f) }; e.textContent = '0'; e.raf = requestAnimationFrame(f) }
  // ── the line of keys along the bottom ──
  keys() {
    const I = this.h.input, s = this.h.S.screen, k = (l, t) => `<span>${l.map(x => cap(x, I)).join('')}${t}</span>`, ud = I.pad ? [] : ['ArrowUp', 'ArrowDown'], lr = I.pad ? [] : ['ArrowLeft', 'ArrowRight']
    const L = { title: [...I.pad ? [] : [k(ud, 'Choose'), k(lr, 'Difficulty')], k([I.pad ? 'ok' : 'Enter'], 'Start')], pause: [k([I.pad ? 'back' : 'Escape'], 'Resume')], settings: [...I.pad ? [k(['prev', 'next'], 'Section')] : [], k([I.pad ? 'back' : 'Escape'], 'Back')], how: [k([I.pad ? 'back' : 'Escape'], 'Back')], reels: [k([I.pad ? 'back' : 'Escape'], 'Back')], done: [k([I.pad ? 'more' : 'reload'], 'Run it again')] }[s]
    $('hints').innerHTML = (L || []).join(''); for (const e of document.querySelectorAll('[data-cap]')) e.innerHTML = cap(e.dataset.cap === 'again' ? I.pad ? 'more' : 'reload' : e.dataset.cap, I)
  }
  // ── moving about ──
  things() { const root = this.h.S.screen === 'replay' ? $('deck') : $(this.h.S.screen); return root ? [...root.querySelectorAll('button,a[href],input,summary')].filter(x => !x.disabled && x.getClientRects().length) : [] }
  /// One step in a direction. Sliders, tabs and choices take left and right for themselves; everything else goes to the nearest thing that way.
  step(k) {
    const at = document.activeElement, l = this.things(), side = k === 'left' ? -1 : k === 'right' ? 1 : 0; if (!l.length) return; if (!l.includes(at)) return this.go(l.find(x => x.dataset.first) || l[0])
    // The later start sits beside the first mode, not in the column. Give it a place in the column all the same.
    const later = $('later'), first = $('modes').firstElementChild; if (!side && this.h.S.screen === 'title' && !later.hidden) { if (at === first && k === 'down') return this.go(later); if (at === later) return this.go(k === 'up' ? first : first.nextElementSibling) }
    if (side) {
      if (at.type === 'range') { at.value = +at.value + side * +at.step * (at.max > 10 ? 20 : 1); at.dispatchEvent(new Event('input', { bubbles: true })); if (at.id === 'scrub') at.dispatchEvent(new Event('change')); return }
      if (at.type === 'checkbox') { if (at.checked !== side > 0) at.click(); return }
      if (at.parentNode.id === 'modes') return this.level(settings.level + side)
      const g = at.closest('[role=radiogroup],[role=tablist]'); if (g) { const q = [...g.children], n = q[q.indexOf(at) + side]; if (n) { n.click(); (document.querySelector(at.id ? `[data-tab="${n.dataset.tab}"]` : `[data-pick="${n.dataset.pick}"][data-v="${n.dataset.v}"]`) || n).focus() } return }
    }
    // Settings is one column, whatever side of it a control sits on.
    if (!side && this.h.S.screen === 'settings') { const q = l.filter(x => x.tabIndex >= 0 && x.dataset.act !== 'defaults'), i = at.dataset.act === 'defaults' ? q.length - 1 : q.indexOf(at); return this.go(q[(i + (k === 'down' ? 1 : q.length - 1)) % q.length]) }
    const r = at.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2; let best = null, cost = 1e9
    for (const x of l) { if (x === at || x.tabIndex < 0) continue; const q = x.getBoundingClientRect(), dx = side ? side > 0 ? q.left - r.right : r.left - q.right : Math.max(0, q.left - r.right, r.left - q.right), dy = side ? Math.max(0, q.top - r.bottom, r.top - q.bottom) : k === 'down' ? q.top + q.height / 2 - cy : cy - q.top - q.height / 2; if ((side ? dx : dy) < (side ? -4 : 3)) continue; const c = side ? dx + dy * 6 + Math.abs(q.top + q.height / 2 - cy) * 0.4 : dy + dx * 2 + Math.abs(q.left - r.left) * 0.06; if (c < cost) { cost = c; best = x } }
    if (best) return this.go(best); if (!side) { const q = l.filter(x => x.tabIndex >= 0); this.go(k === 'down' ? q[0] : q.at(-1)) }
  }
  go(x) { x?.focus({ preventScroll: true }); x?.scrollIntoView({ block: 'nearest' }) }
}
