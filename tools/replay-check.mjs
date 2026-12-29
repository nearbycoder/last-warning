// Replays must be exact: records a bot run, plays the tape into fresh sessions, compares state digests along the way.
// node tools/replay-check.mjs [seconds] [seed]
import { readFileSync } from 'node:fs'
const secs = +(process.argv[2] || 60), seeds = process.argv[3] ? [+process.argv[3]] : [1, 7, 42], code = readFileSync(new URL('../dist/game.wasm', import.meta.url)), HZ = 120
const boot = async () => { const e = (await WebAssembly.instantiate(code, {})).instance.exports; e.__wasm_call_ctors?.(); return e }
let bad = 0
for (const seed of seeds) for (const [mode, stage] of [[0, 0], [4, 7]]) {
  const e = await boot(), h = e.lw_open(seed, mode, 1, 1, HZ, stage, 1), marks = [], p = e.blood_alloc(4 << 20, 16) >>> 0
  // Presenting and draining while recording must not disturb the simulation; the second pass never presents.
  for (let t = 0; t < secs * HZ; t++) { e.lw_tick(h, 0, 0, 0, 0, 0, Math.random(), Math.random()); if (t % 2) { e.lw_view(h, 1.7, 1, t % 5, 30, 5, 20, 0, 0.4, 0.8); e.lw_present(h); e.lw_read(h, 9, p, 4096); e.lw_read(h, 10, p, 4096) } if (t % 240 === 239) marks.push(e.lw_digest(h)) }
  const n = e.lw_tape(h, 0, p, 1 << 20), tape = new Uint32Array(e.memory.buffer, p, n).slice()
  const f = await boot(), g = f.lw_open(seed, mode, 1, 1, HZ, stage, 0); let split = -1
  for (let t = 0; t * 2 < n && split < 0; t++) { f.lw_play(g, tape[t * 2], tape[t * 2 + 1], 0, 0); if (t % 240 === 239 && f.lw_digest(g) !== marks[(t - 239) / 240]) split = t }
  console.log(`${split < 0 ? 'same' : 'DIVERGED at ' + (split / HZ).toFixed(1) + 's'}  seed ${seed} mode ${mode}  ${n / 2} ticks, ${marks.length} checkpoints`); if (split >= 0) bad++
}
process.exit(bad ? 1 : 0)
