// Renders every effect, the three rooms and the score with the Blood synthesiser, off the main thread. Effects go first: a fight can start without music.
onmessage = async m => {
  try {
    const t = performance.now(), r = await fetch(m.data); if (!r.ok) throw new Error('missing ' + m.data)
    const e = (await WebAssembly.instantiate(await r.arrayBuffer(), {})).instance.exports; e.__wasm_call_ctors?.()
    const n = e.syn_len(), at = e.blood_alloc(n * 8 + 64, 16) >>> 0, copy = (k, from = 0) => new Float32Array(e.memory.buffer, at + from * 4, k).slice()
    const pair = k => { const l = copy(k), r = copy(k, k); return l.some((v, i) => v !== r[i]) ? [{ l, r }, [l.buffer, r.buffer]] : [{ l }, [l.buffer]] } // the kick has no sides: half the memory
    for (let i = 0; i < e.syn_bank(); i++) { const takes = Array.from({ length: e.syn_takes(i) }, (_, k) => copy(e.syn_take(i, k, at, n * 2))); postMessage({ sfx: i, takes }, takes.map(a => a.buffer)) }
    for (let i = 0; i < e.syn_rooms(); i++) { const [d, give] = pair(e.syn_room(i, at, n * 2)); postMessage({ room: i, ...d }, give) }
    for (let i = 0; i < e.syn_stems(); i++) { const [d, give] = pair(e.syn_stem(i, at, n * 2)); postMessage({ stem: i, ...d }, give) }
    postMessage({ done: 1, ms: performance.now() - t })
  } catch (x) { postMessage({ error: String(x?.message || x) }) } finally { close() }
}
