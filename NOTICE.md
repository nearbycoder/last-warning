# Third-party work

| What | Where | Licence |
|---|---|---|
| Bodoni Moda, © 2020 The Bodoni Moda Project Authors | `web/fonts/bodoni-moda-italic.woff2` | [SIL OFL 1.1](web/fonts/OFL-bodoni.txt) |
| Barlow Condensed, © 2017 The Barlow Project Authors | `web/fonts/barlow-condensed-*.woff2` | [SIL OFL 1.1](web/fonts/OFL-barlow.txt) |
| [Blood](https://github.com/anomalyco/blood), © 2026 Anomaly | Compiler; parts of its standard library are in the built `.wasm` files | [MIT](licenses/blood.txt), with [notices for what it contains](licenses/blood-third-party.md) and the [Unicode licence](licenses/blood-unicode.txt) |
| [Bloodshot](https://github.com/anomalyco/bloodshot), © 2026 Anomaly | Used to build models; not distributed here | MIT |
| ACES filmic curve fit, by Stephen Hill (from [BakingLab](https://github.com/TheRealMJP/BakingLab)) | The constants in `shaders/final.wgsl` | [MIT](licenses/bakinglab.txt) |

No other code, models, audio or images come from outside the project.

## Published techniques

These parts are written for this project but follow ideas other people published.

| Technique | Where | From |
|---|---|---|
| Fast approximate anti-aliasing | `shaders/final.wgsl` | Timothy Lottes, NVIDIA |
| Interleaved gradient noise, the 13-tap bloom filter and coloured multi-bounce occlusion | `shaders/light.wgsl`, `gi.wgsl`, `post.wgsl`, `final.wgsl` | Jorge Jimenez and co-authors, Activision |
| Microfacet reflection (GGX, Smith, Schlick) | `shaders/light.wgsl` | Walter and co-authors; Christophe Schlick |
