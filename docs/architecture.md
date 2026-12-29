# Architecture

```
 input ──► web/js/main.js ──► game.wasm (Blood) ──► flat buffers ──► web/js/gpu.js ──► WebGPU
                │                    │
                │                    └─ sounds, events ──► audio.js, hud.js
                └─ audio-worker.js ──► audio.wasm (Blood) renders the score and effects once, at load
```

Two rules hold the design together.

1. **All game rules are in Blood.** JavaScript turns devices into an `Input`, uploads buffers and plays sounds. It never decides anything.
2. **A run is a seed and a list of inputs.** Replays, the Director, the trailer and most tests depend on this.

## The simulation

`Game.step` in `game/director.blood` advances one tick. The page picks the tick rate at start-up so a whole number of ticks fits each display frame (usually 120 per second), and the rate is stored with the replay.

Order within a tick: clock → collision and route map if the room changed → story → Vale → enemies → shots → pickups → props → bodies → animation → particles → flow → prompt → camera.

There are three clocks. `rdt` is real time. `ts` is the time scale after hit-stop, slow motion and focus. `dt` is `rdt * ts`. Player-facing timers that should not stretch, such as the camera and hit flashes, use `rdt`.

### Keeping replays exact

- Input is quantised in `game/main.blood` *before* it is used, so the tape is what was played.
- There are two random streams. `g.rng` is for the fight. `g.vis` is for looks. Never draw from `g.rng` for something visual.
- Nothing may depend on what the host does. Reading sounds late, or not at all, must not change the fight. That was a real bug once: `tools/replay-check.mjs` now records while presenting and draining, then replays without either.
- `lw_digest` hashes the state. The check compares it every two seconds.

A replay is only valid for the build that made it. `BUILD` in `web/js/main.js` marks the version; change it when you change the simulation.

## The boundary

`game/main.blood` exports everything the page can call.

| Export | Purpose |
|---|---|
| `lw_open(seed, mode, level, cinema, hz, stage, bot)` | Start a session. `bot`: 0 none, 1 expert, 2 novice |
| `lw_tick`, `lw_play` | Advance one tick from live input or from a tape |
| `lw_view`, `lw_present`, `lw_read` | Set the camera, build a frame, copy a buffer out |
| `lw_tape`, `lw_digest` | The recorded inputs; a hash of the state |
| `lw_cast`, `lw_debug` | Debug dumps for F3 and `tools/sim.mjs` |

`web/js/sim.js` is the only file that calls them.

## Animation

There are no animation files. A move is a handful of key poses in `game/combat/moves.blood`: hips, chest, head, and where the hands and feet should be. `engine/animation/pose.blood` solves the limbs. Layers go on in order: gait or move, cross-fade from the last pose, aim, recoil, lean. Coat tails are simulated. Dead and thrown bodies hand over to the ragdoll in `engine/animation/ragdoll.blood` from the pose they were in.

One of the tests runs every move at many times and asserts that no limb changes length.

## Enemies

One distance field spreads out from Vale (`engine/ai/nav.blood`) and every enemy reads it: downhill approaches, uphill retreats, across circles. It is recalculated about eight times a second and rebuilt when furniture breaks. `Game.brain` in `game/enemies/foes.blood` chooses plans and limits how many attack at once.

## Rendering

`engine/rendering/frame.blood` fills instance, bone, light, sprite and decal buffers and bins lights into a 3D grid. `web/js/gpu.js` runs a fixed list of passes over them:

noise volumes (once, at load) → shadows (sun and up to four spots) → mirrored scene for wet and polished floors → scene, floor, decals, glass, sprites → haze → occlusion and bounced light → bloom → final grade → FXAA when multisampling is off

There are no image textures anywhere. What you see on a surface comes from these, all in `shaders/`:

| Technique | Where | How |
|---|---|---|
| Procedural noise | `noise.wgsl` | A compute pass fills two tiling 3D volumes: smooth noise with its slope, and cells, cracks, veins and grain |
| Normal detail | `material.wgsl` | `feel()` turns noise slopes into bumps for each material, in the object's own space so cloth keeps its folds as it moves |
| Roughness | `material.wgsl` | The same noise varies gloss: tarnish on brass, wear on lacquer, puddles on asphalt |
| Ambient occlusion | `gi.wgsl`, and baked per vertex by the asset build | Screen-space, tinted by what is nearby, plus one bounce of coloured light |
| Soft shadows | `light.wgsl` | Blocker search, then a penumbra that widens with distance |
| Subsurface scattering | `light.wgsl` | Light wraps and bleeds through skin, wax, leaves and coloured glass |
| Planar reflections | `gpu.js`, `floor.wgsl` | The room is drawn upside down, then blurred by roughness and height |
| Caustics | `light.wgsl`, `floor.wgsl` | Two moving layers of cell seams, on pool floors and on whatever stands beside them |
| Fresnel rim light | `light.wgsl`, `scene.wgsl` | Edges catch the lamps behind them; the game tints the rim for danger |
| Volumetric haze | `fog.wgsl` | Twelve to thirty-four steps through drifting smoke, lit and shadowed by the strongest lamps |
| Bloom | `post.wgsl` | Seven levels from bright sources only |
| ACES tone mapping | `final.wgsl` | A fitted curve, so highlights roll off instead of clipping |

`node tools/shader-check.mjs` compiles every shader in Chrome and prints the real errors.

Characters come at three levels of detail. The renderer picks the full one when a metre covers more than about 230 pixels, the middle one in ordinary play, and the lowest for shadows and reflections.

Quality levels are the `QUALITY` table at the top of `web/js/gpu.js`. `pace()` in `main.js` lowers resolution when frames start arriving late.

`GRID_CAP` exists in `engine/rendering/frame.blood`, `shaders/common.wgsl` and `web/js/gpu.js`. Change all three together.

## Sound

`audio/score.blood` writes eight looping stems, 16 bars in F minor at 126 BPM, and `audio/bank.blood` writes 47 effects with up to six takes each. A worker renders them all at load. `web/js/audio.js` is the mixer: it fades stems with the fight, picks takes, places sounds by distance and walls, answers them with the reverb of the street, foyer or hall, dips the music under big hits, and drops it exactly one semitone in slow motion so tuned effects stay in key. Variation is derived from what is played, never from a random stream, so a replay sounds the same twice.

## Tests

| Command | What it proves |
|---|---|
| `blood test` | Scoring, collision and routing regressions, determinism, the contract can be won, standing still loses, limb lengths, every sound is audible and bounded |
| `node tools/assets-check.mjs` | GLB files are well formed, within budget, and match the mesh table |
| `node tools/replay-check.mjs` | Tapes replay to the same state |
| `tools/sweep.sh` | A bot plays 20 runs across modes and difficulties without getting stuck |
| `node tools/audio-check.mjs` | No clicks, hum, clipping or loop seams; effects sit above the music; the written theme is what plays. `--mix` measures a bot's fight through the real mixer in Chrome |
| `node tools/modes.mjs OUT` | Every mode and quality level opens in Chrome without GPU errors |
| `node tools/pad.mjs OUT` | Menus, play, death, replay and clip recording with a simulated controller |

The last two need Chrome with a GPU and a running dev server, so CI does not run them.
