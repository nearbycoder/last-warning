# Contributing

Play the game first. Then read [docs/architecture.md](docs/architecture.md), and [docs/encounters.md](docs/encounters.md) for recipes.

## What helps most

1. **Feel.** Timing, cancels, hit reactions, camera. The rule for this project is that no new room is built until the Velvet Room is exceptional.
2. **Reports from real hardware.** Everything so far was tested in Chrome on one Mac. Other GPUs, Firefox, Safari and real controllers are open questions.
3. Items in [ROADMAP.md](ROADMAP.md). Open an issue before starting something large.

## Before you open a pull request

```sh
tools/check.sh
```

- Rules go in Blood, not JavaScript.
- Fixing a bug? Add a test that fails without the fix.
- Changing the simulation? Raise `BUILD` in `web/js/main.js`, since old replays will no longer match.
- Changing looks or animation? Attach a picture or a clip. The Director records clips.
- Changing a model? Commit the source and the rebuilt GLB together.
- Say how it felt to play, not only what changed.

## Style

Follow the file you are in. Comments say why, not what. In-game text is short and dry.

## Originality

Everything here was made for this game. Do not submit characters, names, music, poses, maps or models copied or traced from another game or film, or assets without a licence that allows it. Weapons are fictional and must not copy real products.

By contributing you agree to license code under [MIT](LICENSE) and creative work under [CC BY 4.0](LICENSE-ASSETS.md).

Be kind. Criticise work, not people. Maintainers may remove comments or contributors that make this a worse place to be.
