# Building encounters

Recipes, smallest first. After any of them:

```sh
tools/build.sh game && blood test && tools/sweep.sh
```

There is no visual editor yet. Use F3 in Sandbox to see collision and routes while you work.

## Change who turns up

`CAST` in `game/director.blood` lists everyone in the contract as `(stage, kind, weapon, x, z)`. x runs east, z runs south, in metres. Update the array length when you add a row.

Stages: 0 street, 1 foyer, 2 to 4 the hall's three waves. Kinds: 1 Enforcer, 2 Runner, 3 Duelist, 4 Warden. Weapons are the `A_` numbers in `game/weapons/arsenal.blood`.

Hall waves should enter from a doorway; `DOORS` in the same file lists usable spots. Endless picks from `DOORS` and its own table in the `G_ENDLESS` case.

## Add a weapon

1. `game/weapons/arsenal.blood`: add an `A_` constant and a row to `ARMS`, and grow both the type and the length. `grip` decides how it is held and animated.
2. `web/js/text.js`: add its name to `ARMS` in the same position. In `web/js/hud.js`, the line that sets `gun`, `blade` and `item` goes by number, so add the new one there too.
3. Model it in `bloodshot/weapons.blood`, add it to `armory()`, and add the mesh as in [assets.md](assets.md). Or reuse an existing mesh to try the idea first.
4. Put it in the room with `g.lay(weapon, x, z)`, or in someone's hands in `CAST`.

If enemies will carry it, set how many rounds they fire in the `a.burst = match` line in `Game.brain`.

## Add a move

1. `game/combat/moves.blood`: add a `V_` constant, raise `V_COUNT`, and add an `mv(hit, cancel, advance, keys)` to the library in the same position. Three to five key poses are plenty: wind-up, contact, follow-through.
2. `game/combat/strikes.blood`: give it a `blow_of` row and decide when it is chosen.
3. `web/js/debug.js`: add its name to `CLIP`.

Look at it from the side with `tools/film.mjs`. `blood test` fails if any limb stretches.

## Add an enemy

1. `game/state.blood`: a `K_` constant.
2. `game/present.blood`: a rim colour in `FACE`, and grow its length. Everyone is drawn with the mesh that has the same number as their kind, so point the new kind at its own mesh in the `mesh: a.kind` line.
3. `Game.spawn`: health, stagger, preferred distance.
4. `Game.brain`: when it attacks and with which plan. Start attacks with `Game.swing` or plan 1, so warnings and the limit on simultaneous attackers apply.
5. `Game.land_blow`: what its hits do.
6. A `Look` in `bloodshot/characters.blood`, its group in `tools/assets.sh`, its name in `MESHES` in `game/meshes.blood` with an `M_` constant for its position, `MODELS` in `web/js/glb.js`, and `KIND` in `web/js/debug.js`.

An enemy earns its place by making the player do something they were not already doing. It must be readable by outline, and nothing it does may be unavoidable.

## Add a room

`game/worlds/velvet.blood` is the example. A room is:

- `g.floors`: rectangles with a material number
- `g.walls(x0, z0, x1, z1, mesh, facing, tint)`: walls and their collision
- `g.prop(mesh, x, z, yaw)`: furniture, which brings its own collision
- `g.gate(x, z, along_x, tag)`: doors the story opens
- `g.lamp(light, kind, zone)`: lights; the kind says how it moves

Then add its stages to `step_story`. Walls must be 3.8 m tall, because someone in mid-vault passes over anything lower and leaves the world. Leave gaps at least 1.2 m wide or enemies will queue in them.

Only one room exists, so `new_game` builds the Velvet Room directly. A second room needs a room number in `Options`, which then becomes part of a replay.

## Add a mode

Modes are numbers checked where they matter: 0 contract, 1 One Take, 2 Glass, 3 Improviser, 4 Endless, 5 Daily, 6 Sandbox. Search for `opt.mode` in `game/`. Add an entry to `MODES` in `web/js/text.js`, and a line to `tools/sweep.sh` so the bot plays it.
