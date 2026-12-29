// A player who does nothing (or only walks in circles) must die. Prints time to death per stage.
import { readFileSync } from 'node:fs'
const { instance } = await WebAssembly.instantiate(readFileSync(new URL('../dist/game.wasm', import.meta.url)), {}), e = instance.exports; e.__wasm_call_ctors?.()
const buf = e.blood_alloc(1 << 20, 16) >>> 0
for (const [stage, mode] of [[0, 0], [2, 0], [4, 0], [5, 0], [7, 4]]) for (const move of [0, 1]) {
  const h = e.lw_open(3, mode, 1, 1, 120, stage, 0); let t = 0, hud, hits = []
  for (; t < 120 * 60; t++) { const a = t / 120 * 2.2; e.lw_tick(h, move ? Math.cos(a) : (stage === 2 && t < 300 ? 1 : 0), move ? Math.sin(a) : 0, 0, 0, 0, 0, 0)
    if (t % 12 === 0) { e.lw_present(h); e.lw_read(h, 8, buf, 64); hud = Array.from(new Float32Array(e.memory.buffer, buf, 48)); if (hits.at(-1) !== hud[37]) hits.push(hud[37]); if (hud[19] & 8) break } }
  console.log(`stage ${stage} ${move ? 'circling' : 'still'}: ${(t / 120).toFixed(1)}s hp ${(hud[0] * 100).toFixed(0)} hits ${hud[37]} foes ${hud[20]}`); e.lw_close(h)
}
