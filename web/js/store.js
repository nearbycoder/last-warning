// Settings and bests in localStorage; replays in IndexedDB. Everything stays on this device.
const KEY = 'last-warning'
export const DEFAULTS = {
  quality: 'auto', scale: 1, adaptive: true, reflections: true, shadows: true, fog: true, grain: 1, aberration: 1, brightness: 1, gore: 1,
  shake: 1, cinema: true, flashes: 1, calm: null, master: 0.8, music: 0.7, sfx: 0.9, hudScale: 1, textScale: 1, subtitles: true, ticker: true, tells: false, threats: true, sight: 1, hints: true,
  lock: false, sens: 1, dead: 0.16, rumble: true, level: 1,
  binds: { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', fire: 'Mouse0', strike: 'Mouse2', dodge: 'Space', slide: 'ShiftLeft', use: 'KeyE', grab: 'KeyF', focus: 'KeyQ', reload: 'KeyR' },
}
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {} } catch { return {} } }
const data = read()
export const settings = { ...DEFAULTS, ...data.settings, binds: { ...DEFAULTS.binds, ...data.settings?.binds } }
export const bests = data.bests || {}
export const progress = { stage: 0, learned: {}, mode: 'story', runs: 0, ...data.progress }
const still = globalThis.matchMedia?.('(prefers-reduced-motion:reduce)') ?? { matches: false } // the sound check loads this in Node
/// Less movement: the player's own choice, or the system's until they make one.
export const calm = () => settings.calm ?? still.matches
// Bests used to ignore difficulty. Those count as Evening.
for (const k of Object.keys(bests)) if (!k.includes(':')) { bests[k + ':1'] ||= bests[k]; delete bests[k] }
export function save() { try { localStorage.setItem(KEY, JSON.stringify({ v: 2, settings, bests, progress })) } catch {} }
// Another tab, or the homepage's own copy of the game, has saved. Take its numbers before ours can overwrite them.
globalThis.addEventListener?.('storage', e => {
  if (e.key !== KEY || !e.newValue) return
  const d = read(); Object.assign(settings, d.settings, { binds: { ...DEFAULTS.binds, ...d.settings?.binds } }); Object.assign(progress, d.progress); for (const k in bests) delete bests[k]; Object.assign(bests, d.bests)
})
/// Where a run's best is kept. One begun from a checkpoint has a place of its own, beside the whole thing.
export const slot = (id, stage) => stage ? `${id === 'story' ? '' : id}late${stage}` : id
/// The best run at this mode and difficulty. A daily best only counts for its own day.
export const bestOf = (id, level, day) => { const b = bests[`${id}:${level}`]; return b && (day == null || b.day === day) ? b : null }
/// Returns the best that stood before this run, and whether this one beat it.
export function record(id, level, r, day) {
  const was = bestOf(id, level, day), better = !was || r.score > was.score
  if (better) bests[`${id}:${level}`] = { score: r.score, letter: r.letter, time: r.time, wave: r.wave, ...(day == null ? {} : { day }) }
  save(); return { was, better }
}

const db = () => new Promise((ok, no) => { const r = indexedDB.open(KEY, 1); r.onupgradeneeded = () => r.result.createObjectStore('replays', { keyPath: 'at' }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error) })
const run = async (mode, f) => { const d = await db(); return new Promise((ok, no) => { const t = d.transaction('replays', mode), q = f(t.objectStore('replays')); t.oncomplete = () => { d.close(); ok(q?.result) }; t.onerror = () => { d.close(); no(t.error) } }) }
const squeeze = async (b, T) => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new T('gzip'))).arrayBuffer())
export async function saveReplay(r) { try { const tape = await squeeze(r.tape, CompressionStream); await run('readwrite', s => s.put({ ...r, tape })); const all = await listReplays(); for (const x of all.slice(8)) await dropReplay(x.at) } catch (e) { console.warn('replay not saved', e) } }
export const dropReplay = at => run('readwrite', s => s.delete(at))
export const listReplays = async () => { try { return (await run('readonly', s => s.getAll())).sort((a, b) => b.at - a.at) } catch { return [] } }
export const openTape = async r => new Uint32Array((await squeeze(r.tape, DecompressionStream)).buffer)
