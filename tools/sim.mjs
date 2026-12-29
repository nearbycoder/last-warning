// Headless simulation: the bot plays the encounter; reports outcome, timing and determinism.
import { readFileSync } from 'node:fs'
const [,, seed = '1', mode = '0', level = '1', stage = '0', secs = '300'] = process.argv
const { instance } = await WebAssembly.instantiate(readFileSync(new URL('../dist/game.wasm', import.meta.url)), {})
const e = instance.exports
e.__wasm_call_ctors?.()
const buf = e.blood_alloc(4 << 20, 16) >>> 0
const f32 = n => new Float32Array(e.memory.buffer, buf, n)
const hz = 120
const h = e.lw_open(+seed, +mode, +level, 1, hz, +stage, +(process.env.BOT || 1))
let worst = 0, sum = 0, n = 0, worstP = 0, sumP = 0, last = '', ev = []
const t0 = performance.now()
let hud, seen = -1, since = 0, stuck = false
const cast = () => { const k = e.lw_cast(h, buf, 1024), v = f32(k), o = []; for (let i = 0; i < k; i += 12) if (v[i + 4] > 0) o.push(`k${v[i]} st${v[i + 1]} (${v[i + 2].toFixed(1)},${v[i + 3].toFixed(1)}) hp${v[i + 4].toFixed(2)} plan${v[i + 5]} arm${v[i + 7]}`); return o.join(' | ') }
for (; n < secs * hz; n++) {
  const a = performance.now()
  e.lw_tick(h, 0, 0, 0, 0, 0, 0, 0)
  const d = performance.now() - a; sum += d; if (n > 600) worst = Math.max(worst, d)
  if (n % 2) { const b = performance.now(); e.lw_present(h); const q = performance.now() - b; sumP += q; if (n > 600) worstP = Math.max(worstP, q)
    e.lw_read(h, 8, buf, 64); hud = Array.from(f32(48))
    const k = e.lw_read(h, 10, buf, 1024); const v = f32(k); for (let i = 0; i < k; i += 4) if ([3, 4, 7, 8, 9, 10].includes(v[i])) ev.push(`${(n / hz).toFixed(1)}s ${({3:'stage',4:'line',7:'WIN',8:'DEAD',9:'boss',10:'wave'})[v[i]]} ${v[i + 1]}`)
    e.lw_read(h, 9, buf, 1024)
    const mark = hud[32] * 100 + hud[17] * 10 + Math.round(hud[15] * 9); if (mark !== seen) { seen = mark; since = n } else if (n - since > 40 * hz) { stuck = true; break } // nothing died for 40 s
    if (hud[19] & 12) { if (++last > 240) break } }
}
const u = {}; 
console.log(`seed ${seed} mode ${mode} level ${level}: ${(n / hz).toFixed(1)}s  hp ${(hud[0] * 100).toFixed(0)}  stage ${hud[17]} kills ${hud[32]} best ${hud[33]} finishers ${hud[35]} counters ${hud[36]} perfect ${hud[34]} hits ${hud[37]} score ${hud[10].toFixed(0)} grade ${'D C B A S S+ Legendary'.split(' ')[hud[30]]} kinds ${hud[39]}`)
console.log(`  tick ${(sum / n).toFixed(3)}ms (worst ${worst.toFixed(2)})  present ${(sumP / n * 2).toFixed(3)}ms (worst ${worstP.toFixed(2)})  digest ${e.lw_digest(h).toFixed(3)}  mem ${(e.memory.buffer.byteLength / 1e6).toFixed(1)}MB`)
if (process.env.V) console.log('  ' + ev.join(' | '))
if (stuck) { console.log('  STUCK ' + cast()); process.exitCode = 1 }
