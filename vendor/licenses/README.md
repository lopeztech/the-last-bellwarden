# Third-party licenses

Each text is copied unchanged from the library's official npm release.

| Library | Version | License | Files in `vendor/` | Changed here? |
| --- | --- | --- | --- | --- |
| [three.js](https://github.com/mrdoob/three.js) | r186 | [MIT](three.txt) | `three.core.js`, `three.module.js`, `addons/` except `libs/` | `GLTFLoader.js`: one line, so textures always load through `<img>` |
| [postprocessing](https://github.com/pmndrs/postprocessing) | 6.39.6 | [Zlib](postprocessing.txt) | `postprocessing.js` | No |
| [n8ao](https://github.com/N8python/n8ao) | 2.1.2 | [CC0 1.0](n8ao.txt) | `n8ao.js` | One import path; source map comment removed |
| [three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh) | 0.9.18 | [MIT](three-mesh-bvh.txt) | `three-mesh-bvh.js` | No |
| [meshoptimizer](https://github.com/zeux/meshoptimizer) | 1.1 | [MIT](meshoptimizer.txt) | `addons/libs/meshopt_decoder.module.js` | No |

The typefaces in `assets/fonts/` are [Alegreya Sans](alegreya-sans.txt) and [Grenze Gotisch](grenze-gotisch.txt), both under the SIL Open Font License 1.1, copied from the Fontsource 6.0.2 packages.

The art in `assets/` is CC0 and is credited in [CREDITS.md](../../CREDITS.md).
These licenses cover only the libraries above, not the game itself.
