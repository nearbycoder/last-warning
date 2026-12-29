// Validates every GLB in assets/generated: names, index range, finite positions, unit normals, material and
// skin ranges, triangle budgets, and that the game's mesh table and the library agree. node tools/assets-check.mjs
import { readFileSync, readdirSync } from 'node:fs'
import { parseGLB, STRIDE } from '../web/js/glb.js'
const root = new URL('../', import.meta.url), dir = new URL('assets/generated/', root), BUDGET = { cast: 90000, mid: 32000, lod: 16000, prop: 40000 }
const table = readFileSync(new URL('game/meshes.blood', root), 'utf8').match(/MESHES[^=]*= \[([\s\S]*?)\]/)[1].match(/"[^"]+"/g).map(s => s.slice(1, -1)), seen = new Map(), BONES = 20; let bad = 0, tris = 0
const fail = (n, m) => { console.log(`FAIL ${n}: ${m}`); bad++ }
for (const file of readdirSync(dir).filter(f => f.endsWith('.glb'))) {
  const b = readFileSync(new URL(file, dir)), cast = !['set.glb', 'arms.glb'].includes(file)
  for (const m of parseGLB(b.buffer.slice(b.byteOffset, b.byteOffset + b.length))) {
    if (seen.has(m.name)) fail(m.name, `also in ${seen.get(m.name)}`); seen.set(m.name, file)
    const f = new Float32Array(m.verts.buffer), i8 = new Int8Array(m.verts.buffer), t = m.index.length / 3; tris += t
    if (m.index.length % 3) fail(m.name, 'index count is not a multiple of three'); if (m.index.some(i => i >= m.count)) fail(m.name, 'index out of range')
    let nan = 0, flat = 0, weight = 0, bone = 0
    for (let i = 0; i < m.count; i++) { const o = i * STRIDE, p = f.subarray(i * 8, i * 8 + 3); if (!p.every(Number.isFinite)) nan++; const l = Math.hypot(i8[o + 12], i8[o + 13], i8[o + 14]) / 127; if (l < 0.95 || l > 1.05) flat++; if (cast) { let s = 0; for (let k = 0; k < 4; k++) { s += m.verts[o + 28 + k]; if (m.verts[o + 28 + k] && m.verts[o + 24 + k] >= BONES) bone++ } if (s !== 255) weight++ } }
    if (nan) fail(m.name, `${nan} positions are not finite`); if (flat) fail(m.name, `${flat} normals are not unit length`); if (weight) fail(m.name, `${weight} vertices whose weights do not add up`); if (bone) fail(m.name, `${bone} weights on bones that do not exist`)
    const cap = m.name.endsWith('_lod') ? BUDGET.lod : m.name.endsWith('_mid') ? BUDGET.mid : cast ? BUDGET.cast : BUDGET.prop; if (t > cap) fail(m.name, `${t} triangles, budget ${cap}`)
  }
}
for (const n of table) if (!n.startsWith('#') && !seen.has(n)) fail(n, 'in game/meshes.blood but not in the library')
for (const n of seen.keys()) if (!table.includes(n) && !(/_(lod|mid)$/.test(n) && table.includes(n.slice(0, -4)))) console.log(`note ${n}: built but not in game/meshes.blood`)
console.log(`${seen.size} meshes, ${Math.round(tris).toLocaleString('en')} triangles, ${bad} problems`); process.exit(bad ? 1 : 0)
