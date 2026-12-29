// Filmstrips of moves for animation review: node tools/film.mjs OUT tag,tag,... (tag ids from flow.blood)
import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { browser } from './cdp.mjs'
const [,, out, list, stage = '7', mode = '4', view = '{"mode":1}'] = process.argv, want = list.split(',').map(Number), found = {}
const { instance } = await WebAssembly.instantiate(readFileSync(new URL('../dist/game.wasm', import.meta.url)), {}), e = instance.exports; e.__wasm_call_ctors?.()
const buf = e.blood_alloc(1 << 16, 16) >>> 0, seed = +(process.env.SEED || 5), h = e.lw_open(seed, +mode, 1, 1, 120, +stage, 1)
for (let t = 0; t < 120 * 90 && Object.keys(found).length < want.length; t++) { e.lw_tick(h, 0, 0, 0, 0, 0, 0, 0); const n = e.lw_read(h, 10, buf, 4096), v = new Float32Array(e.memory.buffer, buf, n); for (let i = 0; i < n; i += 4) if (v[i] === 1 && want.includes(v[i + 1]) && found[v[i + 1]] == null && t > 90) found[v[i + 1]] = t }
console.log(found)
const b = await browser({ w: 560, h: 460, url: (process.env.BASE || 'http://localhost:4173') + '/lab/?q=high' }); await b.until('window.READY'); const from = +(process.env.FROM || -60), step = +(process.env.STEP || 14), N = 8
for (const g of want) { if (found[g] == null) continue; await b.ev(`seek({stage:${stage},mode:${mode},seed:${seed}},${(found[g] + from) / 120})`); const f = []; for (let i = 0; i < N; i++) { await b.ev(`pose(${i ? step : 1},${view})`); await b.sleep(30); const n = `${out}-${g}-${i}.jpg`; await b.shot(n); f.push(n) } execFileSync('ffmpeg', ['-y', '-v', 'error', ...f.flatMap(x => ['-i', x]), '-filter_complex', `hstack=inputs=${N},scale=2200:-1`, `${out}-${g}.jpg`]) }
b.close(); setTimeout(() => process.exit(0), 500)
