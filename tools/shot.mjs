// node tools/shot.mjs OUT 'seconds[;stage[;mode[;view]]]' ...: bot frames for visual review. `view` is JSON, such as {"mode":1}.
import { browser } from './cdp.mjs'
const [,, out, ...at] = process.argv, base = process.env.BASE || 'http://localhost:4173'
const b = await browser({ w: +(process.env.W || 1600), h: +(process.env.H || 900), url: `${base}/lab/?${process.env.Q || ''}` })
await b.until('window.READY')
for (let i = 0; i < at.length; i++) { const [t, stage = 0, mode = 0, view = '{}'] = at[i].split(';'); const hud = await b.ev(`seek({stage:${stage},mode:${mode}},${t})`).catch(e => String(e)); if (view !== '{}') await b.ev(`pose(0,${view})`); await b.sleep(120); await b.shot(`${out}-${i}.jpg`); console.log(i, at[i], Array.isArray(hud) ? `stage ${hud[17]} hp ${hud[0].toFixed(2)} m ${hud[5].toFixed(0)}` : hud) }
if (process.env.BENCH) console.log(JSON.stringify(await b.ev(`bench(${process.env.BENCH})`)))
console.log((await b.ev('(window.LOG||[]).slice(0,12).join("\\n")')) || 'no gpu errors'); for (const l of b.logs.slice(0, 12)) console.log(l); b.close(); setTimeout(() => process.exit(0), 600)
