# Third-party assets

## Shenzhen summer school uniform

The boys’ polo texture in `assets/textures/shenzhen-polo.webp` uses a rectified crop of the white collar, buttons and green chest embroidery from the [Shenzhen blue summer uniform shop photograph by Monsai Coralmei 2A822](https://commons.wikimedia.org/wiki/File:SZ_Shenzhen_shop_blue_uniform_summer_clothing_July_2025_R12S_01.jpg), released under [CC0](https://creativecommons.org/publicdomain/zero/1.0/). The dark long trousers and side stripes are modeled after the [school sportswear photograph by Sparktour](https://commons.wikimedia.org/wiki/File:Shenzhen_Middle_Schools_Summer_Uniform_201709.jpg).

All gameplay, animation solvers, user interface, procedural equipment and hall
geometry are supplied as local source. No third-party service is needed to play.

## Three.js 0.180.0

- Source: https://github.com/mrdoob/three.js
- License: MIT. Full license is bundled at `vendor/three/LICENSE` in the portable build.

## MakeHuman anatomical asset

- Source: https://github.com/makehumancommunity/makehuman
- Data: `makehuman/data/3dobjs/base.obj`, `default.mhskel`,
  `default_weights.mhw`, and the young Asian male / muscle morph targets.
- License: CC0 for the asset data, included at `assets/MAKEHUMAN-CC0.md`.
- The game uses a morphed, scaled, reweighted and packed version of the data,
  not MakeHuman application code. Clothing boundaries, shoes, facial details,
  vertex pigment, hand posing and runtime animation were added for this game.
- Reproducible conversion script: `tools/compile-athlete.mjs` in the source project.

## MakeHuman CC0 skin (7.2)

- Young Asian male skin texture from the MakeHuman system CC0 asset pack: https://files.makehumancommunity.org/asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip
- The local 2048px JPEG was obtained from the downscaled CC0 asset mirror at https://github.com/NastyFFM/HumanGenWeb/blob/main/data/skins/young_asian_male.jpg . Its README documents the original system asset pack and conversion.
- Source file SHA256: `b695f6ac860f05477288f94e9810ec8f83e2f5d8ddf4a0126ea9aeea4ca6acaf`.
- Opponent and first-person hands share one local texture and their anatomical UVs. Hand colour is also baked into vertices as a fallback if the optional texture fails, with an independent UV set for small skin creases.
- jpeg-js 0.4.4 (BSD-3-Clause) is a build-only dependency used for hand pigment baking. No jpeg-js code is shipped to game clients.

## Poly Haven PBR surfaces

- Wood: https://polyhaven.com/a/wooden_floor_02
- Rubber: https://polyhaven.com/a/rubber_tiles
- License: CC0, https://polyhaven.com/license
- Local 1K JPEG color, normal and roughness maps live in `assets/textures/`.
  From 7.10 the court uses procedural PVC micro-relief instead of rubber tile
  normal/roughness maps. Older rubber maps remain bundled for compatibility.

## ASTROX 100ZZ reference

- Product specifications: https://www.yonex.com/ax100zz
- Dark Navy photo reference: https://badmintonworldbalcatta.com/products/astrox-100zz-dark-navy-4ug5
- The racket is a game-specific procedural approximation; product photographs are not bundled. Yonex names and marks belong to their respective owner. This is not an official Yonex game.
- From version 7.1, the default first-person hands use a separately posed, refined and elbow-capped portion of the same CC0 anatomical topology. Reproducible conversion: `tools/compile-hand-anatomy.mjs`. The wrist and palm remain continuous. The low-load startup fallback is an independent procedural closed sculpt.

## Crowd, arena and lineup assets in 7.47

- The two applause excerpts are trimmed, normalized and faded from *Applause* by LeeZH. [Recording](https://opengameart.org/content/applause) · [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/).
- Ambient stands, rally, win and championship cues are edited excerpts of *Free Crowd Cheering Sounds* by Gregor Quendel, tracks 01, 03, 04, 05, 06 and 10. Trimmed, normalized, faded and encoded as MP3. [Recordings](https://opengameart.org/content/free-crowd-cheering-sounds) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- The optional second player face (`assets/player-face-02.webp`) is a game-specific head texture derived from a photograph provided by the game owner. The original photograph is not distributed. It is separate from the CC0 base mesh.
- The spectator face profile samples the CC0 MakeHuman base mesh. Lineup portraits are rendered in game kit from the game's athlete models. [Base mesh](https://github.com/makehumancommunity/makehuman/blob/master/makehuman/data/3dobjs/base.obj).
- The stands use a reduced, desaturated diffuse map from Poly Haven's *Concrete Block Wall*. [Material](https://polyhaven.com/a/concrete_block_wall) · [CC0](https://polyhaven.com/license).
