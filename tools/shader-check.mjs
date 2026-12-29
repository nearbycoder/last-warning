// Compiles every shader the way the renderer does and prints compiler errors with source lines. node tools/shader-check.mjs
import { readFileSync } from 'node:fs'
import { browser } from './cdp.mjs'
const read = n => readFileSync(new URL(`../shaders/${n}.wgsl`, import.meta.url), 'utf8'), lit = ['common', 'light'], bare = read('common').replace(/@group\(1\) @binding\(0\) var<uniform> P: Pass;/, '')
const mods = { noise: read('noise'), scene: [...lit, 'material', 'scene'].map(read).join(''), floor: [...lit, 'material', 'floor'].map(read).join(''), glass: [...lit, 'glass'].map(read).join(''), sprite: [...lit, 'sprite'].map(read).join(''), fog: [...lit, 'fog'].map(read).join(''), post: read('post'), gi: bare + read('gi'), final: bare + read('final') }
const b = await browser({ w: 200, h: 100, url: (process.env.BASE || 'http://localhost:4173') + '/' }); let bad = 0
for (const [name, code] of Object.entries(mods)) for (const D of ['texture_depth_multisampled_2d', 'texture_depth_2d']) {
  const src = code.replaceAll('DEPTH_T', D).replaceAll('DEPTH_N', D.includes('multi') ? 4 : 1), out = JSON.parse(await b.ev(`(async()=>{const a=await navigator.gpu.requestAdapter(),d=await a.requestDevice();const m=d.createShaderModule({code:${JSON.stringify(src)}});const i=await m.getCompilationInfo();return JSON.stringify(i.messages.map(x=>[x.type,x.lineNum,x.linePos,x.message]))})()`))
  for (const [type, line, pos, msg] of out.filter(m => m[0] === 'error').slice(0, 4)) { bad++; console.log(`${name}: ${msg}\n    ${src.split('\n')[line - 1]?.slice(Math.max(0, pos - 60), pos + 80)}`) }
  if (!code.includes('DEPTH_T')) break
}
console.log(bad ? `${bad} shader errors` : 'shaders compile'); b.close(); setTimeout(() => process.exit(bad ? 1 : 0), 300)
