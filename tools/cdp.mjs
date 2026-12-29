// A minimal Chrome DevTools client: launch headless Chrome, open a page, evaluate, screenshot, press keys.
import { spawn } from 'node:child_process'
import { mkdirSync, mkdtempSync, writeFileSync, rmSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
const CHROME = process.env.CHROME || ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(existsSync)
/// Where a check puts its pictures: the folder it was given, or a fresh one outside the repository.
export function scratch(dir, name) { const d = dir ? resolve(dir) : mkdtempSync(join(tmpdir(), `lw-${name}-`)); mkdirSync(d, { recursive: true }); console.log('pictures in', d); return d }
export async function browser({ w = 1600, h = 900, url, args = [] }) {
  const dir = mkdtempSync(join(tmpdir(), 'lw-')), port = 9300 + Math.floor(Math.random() * 600)
  const p = spawn(CHROME, ['--headless=new', '--enable-unsafe-webgpu', '--no-first-run', '--mute-audio', '--autoplay-policy=no-user-gesture-required', `--user-data-dir=${dir}`, `--remote-debugging-port=${port}`, `--window-size=${w},${h}`, ...args, 'about:blank'], { stdio: 'ignore' })
  let list; for (let i = 0; i < 100; i++) { try { list = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); if (list.some(t => t.type === 'page')) break } catch {} await new Promise(r => setTimeout(r, 100)) }
  process.on('exit', () => p.kill()) // a check that throws must not leave a browser behind
  const ws = new WebSocket(list.find(t => t.type === 'page').webSocketDebuggerUrl); await new Promise(r => ws.onopen = r)
  let id = 0; const wait = new Map(), logs = []
  ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id) { wait.get(d.id)?.(d); wait.delete(d.id) } else if (d.method === 'Runtime.consoleAPICalled') logs.push(d.params.type + ': ' + d.params.args.map(a => a.value ?? a.description).join(' ')); else if (d.method === 'Runtime.exceptionThrown') logs.push('EXC ' + (d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text)) }
  const send = (method, params = {}) => new Promise(r => { wait.set(++id, r); ws.send(JSON.stringify({ id, method, params })) })
  await send('Runtime.enable'); await send('Page.enable'); await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false }); await send('Page.navigate', { url })
  const ev = async x => { const r = await send('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text); return r.result?.result?.value }
  return { send, ev, logs, sleep: t => new Promise(r => setTimeout(r, t)),
    until: async (x, ms = 30000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await ev(x)) return true } catch {} await new Promise(r => setTimeout(r, 100)) } return false },
    shot: async f => { const r = await send('Page.captureScreenshot', { format: f.endsWith('png') ? 'png' : 'jpeg', ...(f.endsWith('png') ? {} : { quality: 92 }) }); writeFileSync(f, Buffer.from(r.result.data, 'base64')) },
    close: () => { try { ws.close() } catch {} p.kill(); setTimeout(() => { try { rmSync(dir, { recursive: true, force: true }) } catch {} }, 400) } }
}
