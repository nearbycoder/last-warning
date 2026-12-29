# Making models with Bloodshot

Every model is a Blood function in `bloodshot/`. Nothing is sculpted by hand or downloaded.

```sh
tools/assets.sh            # rebuild if a source changed
tools/assets.sh --force    # rebuild anyway
node tools/assets-check.mjs
tools/build.sh web         # copy the result into dist/
```

The first run fetches a pinned revision of Bloodshot and its own Blood toolchain into `.bloodshot/` (about 300 MB, git-ignored). On a Mac that needs current Xcode Command Line Tools. On Linux it also needs Clang 19 or newer and the packages in [Bloodshot's setup guide](https://github.com/anomalyco/bloodshot/blob/4c150a2084b316c524710b5153d3b8eea8181e55/docs/setup.md#linux-headless), with wgpu-native installed in `/usr/local`. This has only been tried on a Mac. After that a full rebuild takes a minute or two. Commit the GLB files with the source that made them.

| File | Makes |
|---|---|
| `bloodshot/kit.blood` | Shared helpers: shapes, materials, detail levels |
| `bloodshot/props.blood` | The list of set pieces → `set.glb` |
| `bloodshot/furniture.blood`, `building.blood`, `fixtures.blood` | Tables, seats and bottles; walls, columns and doors; speakers, lights, neon, plants and debris |
| `bloodshot/statue.blood`, `dressing.blood`, `overhead.blood` | The dancer; pictures, coats, rugs, pipes and barware; ceilings and trusses |
| `bloodshot/weapons.blood` | Weapons → `arms.glb` |
| `bloodshot/body.blood` | Distance fields for faces, hands, clothes, armour |
| `bloodshot/characters.blood` | Dresses the cast, adds hair, eyes and fittings, binds them to the skeleton → one GLB each |
| `bloodshot/sculpt.blood` | Distance-field shorthand, outlines, meshing and thinning |
| `bloodshot/glb.blood` | The GLB writer |

## Conventions

- One unit is a metre. Y is up.
- Props stand on the ground at the origin. Weapons have the grip at the origin and the muzzle along +Z.
- Characters use the 20-bone skeleton in `engine/animation/skeleton.blood`, which the game and the asset build share.
- Budgets, enforced by the checker: 40,000 triangles for a prop, 90,000 for a character, 32,000 and 16,000 for its two simpler versions. Anything repeated many times should be far below.
- A model can have two simpler versions: `name_mid` for the game camera and `name_lod` for shadows and reflections. Set pieces build their own with `tier()` and `seg()`; weapons are thinned automatically by `Model.far`. Without them the full one is drawn everywhere.

## Materials

There are no textures. Each vertex carries a `Paint`: colour, roughness, metalness, what it is made of, and how much it takes the instance's tint and glow. The shaders add grain, weave, veins and bumps for that material from the vertex position.

- `ink(r, g, b, rough)` for ordinary surfaces, `alloy(…)` for metal
- `tinted(p)` lets the game recolour it per instance
- `glow(r, g, b)` emits light, multiplied by the instance's tint and glow
- `of(K_VELVET, paint)` says what it is made of: plain, cloth, velvet, skin, stone, wood, leather, hair, panel, leaf, glass, wax, silk or mirror

Colours are sRGB from 0 to 255. Keep blacks near 15 to 30: at zero nothing catches the light.

## Characters

A person is a list of `Piece`s. Each piece is a distance field in `wear_field` (`body.blood`), meshed on its own so a collar meets a lapel along a clean edge. `Outfit.wear` meshes it once, thins it to three levels of detail, takes normals from the field, and darkens each vertex by how closely the rest of the outfit crowds it. `Outfit.pin` adds parts built directly: locks of hair, eyes, buttons, buckles, a watch.

To make a new one, add a `Look` to `cast()`. It sets build, face, hair, clothes and colours; most of the variety in the cast comes from there.

Hard edges are always slightly round (`smax` with a few millimetres). A sharp cut through a distance field comes out ragged.

## Adding a prop

1. Write a function that returns a `Model` at a given detail and add it to `set_pieces()` in `props.blood`. Function names are shared across `bloodshot/`, so pick one nobody else uses.
2. Add its name to `MESHES` in `game/meshes.blood`, with an `M_` constant for its position. Grow the array and `MESH_COUNT`, and repeat the count in `names()` in `web/js/sim.js`.
3. Give it a size, health and behaviour in `spec` in `game/worlds/world.blood`.
4. Place it in `game/worlds/velvet.blood`.

## Destruction

Breaking is done at run time, not in the asset. `Game.crash` in `game/worlds/world.blood` swaps a prop for its broken version if it has one (`column` → `column_stump`) and throws chunk and shard meshes in its colour.

## Pictures

```sh
node tools/shot.mjs /tmp/a '40' '62;5'       # 40 s into a run; 62 s into the boss
node tools/film.mjs /tmp/b 6,10              # filmstrips of deeds by tag number
node tools/trailer.mjs /tmp/c                # the trailer, rendered from the game
```

These need the dev server running and Chrome installed. `film.mjs`, `trailer.mjs` and `media.mjs` also need ffmpeg.
