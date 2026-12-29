# Changelog

## Unreleased

First playable version: the Velvet Room.

**Play**

- Combat: shooting, contextual martial arts, counters, disarms, throws, finishers, slides, dives, vaults, focus
- Flow system that rewards variety, with grades
- Enforcers, Runners, Duelists, Wardens and the Maître
- Destructible tables, columns, glass, speakers and chandeliers, and a breaker that kills the lights
- Seven modes and three difficulty levels
- Replays, Director and clip recording

**Look**

- WebGPU renderer with no image textures: noise-driven marble, cloth, skin and metal, soft shadows, planar reflections, pool caustics, ambient occlusion, bounced light, skin scattering, rim light, volumetric haze, bloom and ACES tone mapping. [How a frame is made](docs/architecture.md#rendering)
- Characters sculpted from distance fields at three levels of detail, with tailored clothes, faces and hair
- Weapons and furniture modelled the same way
- Quality levels, and resolution that drops by itself when a machine falls behind

**Sound**

- An adaptive score in eight stems and 47 effects, synthesised at load, with the reverb of the street, the foyer and the hall

**Around it**

- Menus, settings, results, best scores and a loading screen that says what is missing when a browser cannot run the game
- Homepage where the game runs behind the title and Play takes it over
- Trailer and every picture on the homepage are shot by scripts from the game itself
- Debug overlay

Bugs found by the test bot and now covered by tests:

- Vaulting a low wall could leave the map
- Furniture could push an actor through a wall
- Enemies could not find Vale when Vale stood against furniture
- Holding fire on an empty gun never reloaded
- Replays could drift when many sounds played at once
- Long Endless runs froze every character once 64 bodies were on the floor
- The Daily Contract sent different waves to different players on the same day
