// Plays with a simulated controller, then records a clip from the Director. node tools/pad.mjs OUTDIR
import { browser, scratch } from './cdp.mjs'
import { readdirSync, statSync } from 'node:fs'
const out = scratch(process.argv[2], 'pad'), base = process.env.BASE || 'http://localhost:4173'; let bad = 0
const ok = (n, v) => { console.log(v ? 'ok  ' : 'FAIL', n); if (!v) bad++ }
const b = await browser({ w: 1280, h: 720, url: base + '/play/' }); await b.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: out }); ok('boots to the title', await b.until("window.LW && LW.S.screen==='title'", 20000))
await b.ev(`window.PAD={connected:true,mapping:'standard',index:0,axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0})),vibrationActuator:{playEffect:()=>{window.RUMBLE=(window.RUMBLE||0)+1;return Promise.resolve()}}};navigator.getGamepads=()=>[PAD,null,null,null];window.press=(i,v)=>PAD.buttons[i]={pressed:v,value:+v}`)
const hold = async (i, ms) => { await b.ev(`press(${i},true)`); await b.sleep(ms); await b.ev(`press(${i},false)`); await b.sleep(90) }, hud = i => b.ev(`LW.sim.frame().hud[${i}]`)
await b.ev("document.querySelector('#modes button').focus()"); await hold(13, 80); ok('D-pad moves through the menu', await b.ev("document.activeElement.textContent==='Endless'")); await hold(12, 80); await hold(0, 80); ok('A starts the game', await b.until("LW.S.screen==='play'", 4000))
const y0 = await hud(45); await b.ev('PAD.axes=[0,-1,0,-1]'); await b.sleep(500); ok('prompts switch to controller', await b.ev("document.body.classList.contains('pad')")); const a0 = await hud(2); await hold(7, 500); ok('right trigger fires', await hud(2) < a0 || await hud(4) > 0); await hold(1, 300); await hold(2, 200); await b.ev('PAD.axes=[0,0,0,0]')
await hold(9, 80); ok('Start pauses', await b.ev("LW.S.screen==='pause'")); await hold(1, 80); ok('B resumes', await b.ev("LW.S.screen==='play'"))
ok('hits rumble or the run ends', await b.until("window.RUMBLE>0||LW.S.screen==='dead'", 30000)); ok('falls and offers a replay', await b.until("LW.S.screen==='dead'", 45000))
const had = new Set(readdirSync(out)); await b.ev("document.querySelector('#dead [data-act=watch]').click()"); await b.sleep(1200); await b.ev("document.querySelector('[data-d=record]').click()"); await b.sleep(2500); await b.ev("document.querySelector('[data-d=record]').click()"); await b.sleep(1500)
const clip = readdirSync(out).find(f => !had.has(f) && /^last-warning-.*\.(mp4|webm)$/.test(f)); ok('clip saved: ' + (clip ? `${clip} ${(statSync(out + '/' + clip).size / 1e6).toFixed(1)} MB` : 'none'), !!clip)
ok('music measurable in the mixer', await b.until('LW.audio.gains?.length===7 && LW.audio.sfx.filter(Boolean).length===38 && LW.audio.beat()[1]>0.05', 6000)); ok('no GPU errors', !(await b.ev('(window.GPUERR||[]).length'))); ok('clean console ' + b.logs.slice(0, 3).join(' | '), !b.logs.length)
// The homepage: the live fight becomes yours, the browser's Back gives the page back, and the trailer rolls.
await b.send('Page.navigate', { url: base + '/' }); await b.sleep(800); const game = "document.querySelector('iframe.on')?.contentWindow.LW"
ok('homepage runs the game behind the title', await b.until(`!!${game}`, 40000)); await b.ev("document.querySelector('.play').click()"); ok('Play takes it over', await b.until(`${game}.S.screen==='play'`, 6000))
await b.ev('history.back()'); ok('Back returns to the page', await b.until(`${game}.S.screen==='title'&&!document.documentElement.classList.contains('inside')`, 6000))
await b.ev("document.querySelector('[data-roll]').click()"); ok('trailer plays', await b.until("document.getElementById('reel').currentTime>0.5", 9000)); ok('homepage console clean ' + b.logs.slice(0, 3).join(' | '), !b.logs.length)
b.close(); setTimeout(() => process.exit(bad ? 1 : 0), 600)
