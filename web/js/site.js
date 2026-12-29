// The homepage. Everything here is an extra: without it the page still reads, and Play is still a link.
import { MODES } from './text.js'
const $ = id => document.getElementById(id), all = (q, e = document) => [...e.querySelectorAll(q)], root = document.documentElement
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches, thumbs = !matchMedia('(any-pointer:fine)').matches && navigator.maxTouchPoints > 0, thrifty = navigator.connection?.saveData, hero = $('top')
const seen = (el, fn, margin = '0px') => { const o = new IntersectionObserver(l => fn(l.at(-1).isIntersecting), { rootMargin: margin }); o.observe(el); return o }

// ── behind the title: the game itself where it can run, footage of it where it cannot ──
let frame = null, live = false, film = null
const footage = () => { if (film || live || calm || thrifty) return; film = Object.assign(document.createElement('video'), { className: 'back', muted: true, loop: true, playsInline: true, src: 'media/hero.mp4' }); film.style.opacity = 0; film.onplaying = () => film.style.opacity = 1; hero.querySelector('picture').after(film); film.play().catch(() => {}); seen(hero, on => on && !live ? film?.play().catch(() => {}) : film?.pause()) }
function curtain() {
  frame = Object.assign(document.createElement('iframe'), { src: 'play/?attract', title: 'Last Warning', tabIndex: -1, allow: 'fullscreen; gamepad; autoplay' }); frame.setAttribute('aria-hidden', 'true'); (film || hero.querySelector('picture')).after(frame)
  addEventListener('message', e => {
    if (playing && e.source === frame?.contentWindow && e.data?.lw === 'home') return history.back()
    if (e.source !== frame?.contentWindow) return
    if (e.data?.lw === 'unsupported' && !playing) { frame.remove(); frame = null; live = false; footage() }
    if (e.data?.lw === 'ready') { setTimeout(() => { live = true; frame.classList.add('on'); setTimeout(() => { film?.pause() }, 1300) }, 350); seen(hero, on => { if (!playing) frame?.contentWindow?.postMessage({ lw: 'pause', v: !on }, '*') }) }
  })
}
const able = navigator.gpu && !calm && !thrifty && !thumbs && innerWidth > 900
addEventListener('load', () => setTimeout(able ? curtain : footage, 250))

// ── play: the fight already running behind the title becomes yours ──
let playing = false, door = null
async function play(id) {
  const w = frame?.contentWindow, G = live && w?.LW; if (!G) { location.href = `play/?go=${id}`; return }
  try {
    const doc = w.document; playing = true; door = document.activeElement; reel.pause(); shut?.(); G.S.busy = false; doc.body.classList.remove('embed'); G.start(MODES.find(m => m.id === id) || MODES[0])
    root.classList.add('inside'); for (const e of document.body.children) if (e !== hero) e.inert = true; for (const e of hero.children) if (e !== frame) e.inert = true
    frame.removeAttribute('aria-hidden'); frame.tabIndex = 0; frame.focus(); w.focus(); history.pushState({ lw: 1 }, '')
    if (!w.lwHosted) { w.lwHosted = true; doc.addEventListener('click', e => { if (e.target.closest?.('a[href="../"]')) { e.preventDefault(); history.back() } }); w.addEventListener('blur', () => { if (playing && G.S.screen === 'play') w.dispatchEvent(new w.KeyboardEvent('keydown', { code: 'Escape' })) }) }
  } catch { location.href = `play/?go=${id}` }
}
addEventListener('popstate', () => {
  if (!playing) return; playing = false; if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); const w = frame.contentWindow; if (w.LW.S.screen !== 'title') w.LW.quit(); w.LW.audio.pause(true); w.document.body.classList.add('embed')
  root.classList.remove('inside'); for (const e of [...document.body.children, ...hero.children]) e.inert = false; frame.tabIndex = -1; frame.setAttribute('aria-hidden', 'true'); frame.blur(); if (door !== document.body) door?.focus({ preventScroll: true }); if (scrollY > innerHeight) w.postMessage({ lw: 'pause', v: true }, '*')
})
// In fullscreen, Escape should pause the fight. Only the outermost page may ask for that, so the homepage asks for the game inside it.
document.addEventListener('fullscreenchange', () => { if (document.fullscreenElement) navigator.keyboard?.lock?.(['Escape']).catch(() => {}); else navigator.keyboard?.unlock?.() })
const link = location.origin + location.pathname, send = async b => { const old = b.textContent; try { if (navigator.share && thumbs) await navigator.share({ title: 'Last Warning', text: 'A neo-noir action game that runs in your browser.', url: link }); else { await navigator.clipboard.writeText(link); b.textContent = 'Link copied'; setTimeout(() => b.textContent = old, 2400) } } catch {} }
for (const a of all('[data-play]')) a.addEventListener('click', e => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; e.preventDefault(); if (thumbs && a.matches('.play')) send(a.firstElementChild); else play(a.dataset.play) })
addEventListener('keydown', e => { if (e.key === 'Enter' && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey && !playing && !thumbs && (e.target === document.body || e.target === root)) { e.preventDefault(); play('story') } })
$('send').hidden = false; $('send').onclick = () => send($('send'))
// It cannot be played with thumbs, so a phone offers the way to a computer first.
if (thumbs) { for (const a of all('.play')) { a.children[0].textContent = 'Send it'; a.children[1].textContent = 'to your computer'; a.children[2].textContent = 'It plays in the browser there, free, with a mouse and keyboard.' } hero.querySelector('.reel').insertAdjacentHTML('afterend', '<a class="reel" href="play/?go=story&pad">I have a controller. Play here</a>'); $('send').hidden = true; document.querySelector('.set .note').textContent = 'These need a mouse and keyboard, or a controller.' }
else if (!navigator.gpu) for (const e of all('.play .terms')) e.textContent = 'This browser has no WebGPU, which the game needs. Current Chrome, Edge and Safari have it.'

// ── trailer ──
const reel = $('reel'), roll = $('roll'); roll.hidden = false; reel.controls = false
const run = () => { roll.hidden = true; reel.controls = true; reel.focus({ preventScroll: true }); reel.play().catch(() => {}) }; roll.onclick = run; reel.onended = () => { reel.controls = false; roll.hidden = false; reel.load() }
for (const a of all('[data-roll]')) a.addEventListener('click', () => setTimeout(run, calm ? 0 : 500)); seen(reel, on => { if (!on) reel.pause() }); const hang = seen(reel, on => { if (on) { reel.poster = reel.dataset.poster; hang.disconnect() } }, '700px')

// ── the duel: press again before the line gets across ──
$('dare').hidden = false
for (const li of all('.draw li')) {
  const s = +li.dataset.s * 1000, b = document.createElement('button'), em = document.createElement('em'); b.append(...li.firstElementChild.childNodes, em); li.firstElementChild.replaceWith(b); em.setAttribute('role', 'status'); em.textContent = 'Try it'
  let st = 0, t = 0, at = 0; const end = (cls, say) => { clearTimeout(t); st = 0; li.className = cls; em.textContent = say }
  const act = () => {
    if (st === 1) return end('', 'Too early. It hadn’t drawn yet.'); if (st === 2) { const left = s - (performance.now() - at); li.style.setProperty('--p', Math.max(0.02, 1 - left / s).toFixed(3)); return end('safe', `Dodged, with ${Math.max(0.01, left / 1000).toFixed(2)} seconds to spare`) }
    st = 1; li.className = ''; em.textContent = 'Wait for the line'; t = setTimeout(() => { st = 2; li.className = 'fire'; em.textContent = 'Now'; at = performance.now(); t = setTimeout(() => end('hit', 'You were warned.'), s) }, 900 + Math.random() * 1900)
  }
  b.onpointerdown = e => { if (e.button === 0) act() }; b.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (!e.repeat) act() } }; b.onclick = e => { if (e.detail === 0) act() }; b.onblur = () => { if (st) end('', 'Try it') }
}

// ── the room, before and after ──
const wipe = document.querySelector('.wipe'), bar = wipe.querySelector('input'); bar.hidden = false; bar.oninput = () => wipe.style.setProperty('--x', bar.value + '%')

// ── twelve techniques: photographs first, then the renderer itself where it can run ──
const lab = $('lab'), step = $('step'), pass = $('pass'), note = $('labnote'), items = all('#passes li'), ALL = 4095; let mask = ALL, room = null, shut = null, pics = null
document.querySelector('.dial').hidden = false
const keys = items.map((li, i) => { const h = li.firstElementChild, b = document.createElement('button'); b.textContent = h.textContent; h.replaceChildren(b); b.onclick = () => { if (room) set(mask ^ 1 << i, i); else set((1 << (mask >> i & 1 ? i : i + 1)) - 1, i) }; return b })
const count = m => { let n = 0; while (m >> n & 1) n++; return n }
function set(m, now) { mask = m; keys.forEach((b, i) => { b.setAttribute('aria-pressed', !!(m >> i & 1)); items[i].classList.toggle('now', i === now) }); const n = count(m); step.value = n; step.style.setProperty('--at', n / 12 * 100 + '%'); step.setAttribute('aria-valuetext', n ? `${n} of 12, up to ${keys[n - 1].textContent}` : 'None'); if (pics) pass.src = pics[n].src }
step.oninput = () => set((1 << step.value) - 1, step.value - 1); for (const b of all('[data-go]')) b.onclick = () => set((1 << b.dataset.go) - 1, b.dataset.go - 1); set(ALL, 11)
const said = note.textContent, near = seen(lab, on => {
  // The title picture has long since loaded, so it knows which format this browser takes.
  if (!on) return; near.disconnect(); const ext = (hero.querySelector('img').currentSrc || pass.src).split('.').pop(); pics = Array.from({ length: 13 }, (_, n) => Object.assign(new Image(), { src: `media/pass-${n}.${ext}` })); for (const s of all('source', pass.parentNode)) s.remove(); set(mask, 11); if (able && live) darkroom().catch(() => { room = null; lab.querySelector('canvas')?.remove() })
}, '300px')
async function darkroom() {
  const { Darkroom } = await import('./darkroom.js'), { view, ...run } = JSON.parse(lab.dataset.scene), c = document.createElement('canvas'), stage = lab.querySelector('.stage'); c.setAttribute('aria-hidden', 'true'); stage.append(c)
  const d = await Darkroom.open(c, './'); await d.seek(run); const m = d.look(view).cam, yaw = Math.atan2(m[28], m[30]), pitch = -Math.asin(m[29]), fov = 2 * Math.atan(m[27]), far = 7, px = m[16] + Math.sin(yaw) * far, pz = m[18] + Math.cos(yaw) * far, y = m[17]
  let on = false, want = 0, a = 0, last = 0, drift = 0; stage.onpointermove = e => { const r = stage.getBoundingClientRect(); want = (0.5 - (e.clientX - r.left) / r.width) * 0.55 }; stage.onpointerleave = () => want = 0
  const tick = t => { if (!on || !room) return; requestAnimationFrame(tick); const dt = Math.min(0.05, (t - last) / 1000); last = t; drift += dt; a += (want - a) * Math.min(1, dt * 4); const q = yaw + a; d.draw(d.look({ mode: 3, x: px - Math.sin(q) * far, y, z: pz - Math.cos(q) * far, yaw: q, pitch, fov }), mask, { drift, grain: 0.4 }) }
  const eye = seen(stage, v => { if (v && !on) { on = true; requestAnimationFrame(t => { last = t; tick(t) }) } else if (!v) on = false }); room = d; shut = () => { eye.disconnect(); on = false; room = null; shut = null; c.remove(); note.textContent = said; d.close(); set((1 << count(mask)) - 1, -1) }
  if (playing) return shut()
  // Give it a few frames. If the driver objects to anything, the photographs stay.
  setTimeout(() => { if (room !== d) return; if (d.errors.length || d.r.missing.length) return shut(); c.classList.add('on'); note.textContent = 'This is the game’s renderer, running now. Switch anything on or off, and move across the picture to move the camera.' }, 500)
}
