// Opens every mode in the real page with the bot playing, then forces a win to check the results sheet. node tools/modes.mjs OUT
import { browser, scratch } from './cdp.mjs'
const out = scratch(process.argv[2], 'modes') + '/modes', base = process.env.BASE || 'http://localhost:4173', only = process.argv[3]?.split(',')
const cases = [['story', '&stage=5'], ['endless', ''], ['daily', ''], ['onetake', ''], ['glass', ''], ['improviser', '&stage=2'], ['sandbox', ''], ['low', '&q=low'], ['medium', '&q=medium']].filter(c => !only || only.includes(c[0]))
for (const [id, more] of cases) {
  const b = await browser({ w: 1280, h: 720, url: `${base}/play/?bot&go=${['low','medium'].includes(id) ? 'endless' : id}${more}` }); const up = await b.until("window.LW && LW.S.screen==='play'", 20000)
  if (!up) { console.log(id, 'FAILED to boot', b.logs.slice(0, 3).join(' | ')); process.exitCode = 1; b.close(); continue }
  if (id === 'story') { const won = await b.until("LW.S.screen==='done'", 55000); await b.sleep(1300); console.log(id, 'finished:', won) } else await b.sleep(7000)
  await b.shot(`${out}-${id}.jpg`); console.log(id, up ? 'opened' : 'FAILED', await b.ev("JSON.stringify({q:LW.S.q,screen:LW.S.screen,mode:LW.S.run?.m.id})"), (await b.ev('(window.GPUERR||[])[0]')) || 'no gpu errors', b.logs[0] || 'clean'); b.close()
}
setTimeout(() => process.exit(0), 600)
