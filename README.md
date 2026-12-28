<h1 align="center">GroundsJS</h1>
<p align="center">58 surfaces for <strong>Three.js</strong> with height, wetness, wear and footstep data.</p>

<p align="center">
  <a href="https://maxliebscher.github.io/GroundsJS/"><img src="docs/media/open-demo.svg" width="300" alt="Open the live demo"></a>
</p>

<p align="center">
  <a href="https://maxliebscher.github.io/GroundsJS/promo/GroundsJS-Launch.mp4"><picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/media/launch.jpg">
    <img src="docs/media/launch.webp" width="100%" alt="GroundsJS launch film. A tennis ball lands in snow.">
  </picture></a>
</p>

<p align="center">
  <a href="https://maxliebscher.github.io/GroundsJS/promo/GroundsJS-Launch.mp4"><strong>GroundsJS launch film · 64.5 seconds with sound</strong></a><br>
  <a href="https://maxliebscher.github.io/GroundsJS/examples/launch.html?drive">Drive the ball</a> ·
  <a href="https://maxliebscher.github.io/GroundsJS/examples/library.html">Surface library</a> ·
  <a href="#gallery">Gallery</a> · <a href="#quick-start">Quick start</a> ·
  <a href="docs/API.md">API</a> · <a href="#limits">Limits</a> · <a href="#licence">Apache 2.0</a>
</p>

## Drive the ball

[Open the road](https://maxliebscher.github.io/GroundsJS/examples/launch.html?drive) and drag or use **WASD** to steer. The two lanes cover all 58 surfaces in a loop. The film shows [ten pairs up close](https://maxliebscher.github.io/GroundsJS/examples/launch.html?t=24.500) before [the full causeway comes into view](https://maxliebscher.github.io/GroundsJS/examples/launch.html?t=41.500). You can also start driving at the end of the film.

The mesh and the rolling ball use the same height data. Sample a point to get its height, normal, surface type and wetness.

## Examples

- Watch [snow melt into puddles](https://maxliebscher.github.io/GroundsJS/examples/launch.html?t=17.500) or [a cart track fill with water and wear down](https://maxliebscher.github.io/GroundsJS/examples/launch.html?t=47.000).
- Compare tracks in [snow](https://maxliebscher.github.io/GroundsJS/examples/reactive/?ground=snow), [mud](https://maxliebscher.github.io/GroundsJS/examples/reactive/?ground=mud) and [sand](https://maxliebscher.github.io/GroundsJS/examples/reactive/?ground=sand). Use **Shift** to run, **Space** to jump, **F** to slide and **V** to drive.
- Inspect [moss on steps](https://maxliebscher.github.io/GroundsJS/examples/moss.html?site=steps&view=close) and [layers of autumn leaves](https://maxliebscher.github.io/GroundsJS/examples/litter.html?bed=autumn&view=eye) up close.
- Adjust **Wetness** and **Wear** on [cracked clay](https://maxliebscher.github.io/GroundsJS/examples/?site=Cracked%20clay), [cobbles](https://maxliebscher.github.io/GroundsJS/examples/?site=Cobblestones&wet=1) or [a cart track](https://maxliebscher.github.io/GroundsJS/examples/?site=Cart%20track). Press **←** or **→** to change surfaces. Choose **Eye**, **Detail** or **Wide**, drag to orbit and scroll to zoom.
- Compare joints in [encaustic tiles](https://maxliebscher.github.io/GroundsJS/examples/?site=Encaustic%20carpet), [laid paving](https://maxliebscher.github.io/GroundsJS/examples/paving.html?view=near) and [curved paths](https://maxliebscher.github.io/GroundsJS/examples/paths.html).
- Inspect [loose gravel](https://maxliebscher.github.io/GroundsJS/examples/?site=Gravel), [ground depth](https://maxliebscher.github.io/GroundsJS/examples/ground-depth.html) and [exposed earth](https://maxliebscher.github.io/GroundsJS/examples/earth.html).
- Drag wood across the channel in the [debris flow lab](https://maxliebscher.github.io/GroundsJS/examples/flow/) to divert the mud.

## Gallery

Each image opens its film frame or interactive scene.

<p>
  <a href="https://maxliebscher.github.io/GroundsJS/examples/launch.html?t=3.700"><img src="docs/media/print.webp" width="49%" alt="Heel, arch and tread in the snow"></a>
  <a href="https://maxliebscher.github.io/GroundsJS/examples/launch.html?t=11.300"><img src="docs/media/roots.webp" width="49%" alt="A boot print on a mossy path"></a>
  <a href="https://maxliebscher.github.io/GroundsJS/examples/launch.html?t=45.500"><img src="docs/media/wire.webp" width="49%" alt="Exposed height mesh with the ball and footprints"></a>
  <a href="https://maxliebscher.github.io/GroundsJS/examples/launch.html?t=15.600"><img src="docs/media/wet.webp" width="49%" alt="A splash in the reflected light on wet stones"></a>
  <a href="https://maxliebscher.github.io/GroundsJS/examples/launch.html?t=42.700"><img src="docs/media/road.webp" width="49%" alt="All 58 surfaces in two lanes across the water"></a>
  <a href="https://maxliebscher.github.io/GroundsJS/examples/launch.html?t=22.800"><img src="docs/media/dune.webp" width="49%" alt="A boot print in windblown sand"></a>
  <a href="https://maxliebscher.github.io/GroundsJS/examples/?site=Park%20path"><img src="docs/media/park-path.webp" width="49%" alt="Mown blades beside loose gravel"></a>
  <a href="https://maxliebscher.github.io/GroundsJS/examples/?site=Cart%20track"><img src="docs/media/cart-track.webp" width="49%" alt="Water film in the wheel beds of a cart track"></a>
</p>

## Quick start

From a checkout with Node.js and npm, run

```sh
npm install
npm run dev
```

Open the [GroundsJS launch film](http://127.0.0.1:4720/examples/launch.html) or the [surface lab](http://127.0.0.1:4720/examples/) locally. In the [field lab](https://maxliebscher.github.io/GroundsJS/examples/reactive/), **C** crouches, **X** lies down and **H** shows the [controls and diagnostics](docs/REACTIVE.md#field-lab).

To prepare the demo site, run `npm run thumbnails` with Playwright Chromium installed, then `npm run site`. The library loads the small WebP previews from `examples/library-thumbnails/` and renders any missing ones live.

For a separate Three.js project, install the checkout by path with `npm install ../GroundsJS`. Use a compatible Three.js peer (`>=0.185.1 <0.189`) and `WebGLRenderer`. The examples below assume a scene, a camera and a unit vector pointing toward the sun.

```js
import { corridor, createGround, createGrounds, loadTextures } from 'groundsjs'

const walk = [[0, -8], [1, 0], [0, 8]]
const path = corridor(walk, 3)
const ground = createGround({
  size: [16, 16],
  textures: await loadTextures(),
  grounds: createGrounds({ paths: [{ points: walk, width: 3, strength: 0.3 }] }),
  lawn: (x, z) => -path(x, z),
  sun: sunDirection
})
scene.add(ground.group)

// In the render loop
ground.update(camera, seconds)
ball.position.y = (ground.at(ball.position.x, ball.position.z) ?? 0) + radius
```

Blend surfaces from the collection:

```js
import { corridor, createSurfaces, maskOf } from 'groundsjs'

const lane = corridor([[0, -8], [0, 8]], 2.6)
const court = createSurfaces({
  size: [16, 16],
  layers: ['cobbles', { surface: 'rammedEarth', mask: maskOf((x, z) => -lane(x, z), 1.6) }],
  wear: 0.6
})
const step = court.surfaceAt(0, 0) // { height, normal, kind: 'stone', wet, ... }
```

## API

| For | Start with |
| --- | --- |
| Heights, normals and wheel ruts | [`createGrounds`](docs/API.md#creategroundsoptions) works on its own with your material |
| Lawns, gravel edges, planting and basin openings | [`createGround`](docs/API.md#creategroundoptions) |
| The registry, custom surfaces and blends | [Surface catalogue](docs/SURFACES.md) · [Layers and transitions](docs/API.md#weather-and-transitions) |
| Setts, slabs, kerbs, streets and junctions | [`createPaving`](docs/API.md#createpavingoptions) · [`buildPath`](docs/PATHS.md) |
| Footprints, wheel marks and deformable ground | [Impressions](docs/IMPRESSIONS.md) · [Reactive ground](docs/REACTIVE.md) |
| Debris, water and moving obstacles | [Flow simulation](docs/FLOW.md) |

Keep the three WebP maps in `textures/` next to `src/`, or pass their directory URL to `loadTextures()`. The reactive surface generates its own grain map.

## Moss, lichen and algae

Choose `weather.growth` when creating a surface. Set `moss` for cushions and shoots or `algae` for a film. Moisture, shade, age and wear accept values from 0 to 1 or functions of world coordinates in metres. The underlying surface still determines the footstep sound.

```js
import { createSurfaces } from 'groundsjs'

const paving = createSurfaces({
  layers: ['slabs'],
  size: [8, 8],
  weather: {
    growth: 'joints', moss: 0.9, moisture: 0.78, age: 1,
    shade: (x, z) => 0.6 + 0.25 * Math.sin(x + z),
    wear: x => Math.exp(-3 * x * x)
  }
})
scene.add(paving.group)
// Call paving.update(camera) as the camera moves.
```

The exported `growthModes` list and TypeScript type `GrowthMode` cover `carpet`, `joints`, `dry`, `lava`, `cups`, `mint`, `gold`, `rust`, `round` and `film`. The [forest path](https://maxliebscher.github.io/GroundsJS/examples/moss.html?site=path&view=eye), [schist ledge](https://maxliebscher.github.io/GroundsJS/examples/moss.html?site=rock&view=eye), [lava field](https://maxliebscher.github.io/GroundsJS/examples/moss.html?site=lava&view=eye) and [stone steps](https://maxliebscher.github.io/GroundsJS/examples/moss.html?site=steps&view=close) include example scenery. Use the camera and quality menus to compare the same patch at different distances and detail levels.

## Ground litter

Explore [autumn leaves](https://maxliebscher.github.io/GroundsJS/examples/litter.html?bed=autumn&view=eye), [climbing ivy](https://maxliebscher.github.io/GroundsJS/examples/litter.html?bed=ivy&view=eye), [roots in gravel](https://maxliebscher.github.io/GroundsJS/examples/litter.html?bed=roots&view=eye) and [windfall against masonry](https://maxliebscher.github.io/GroundsJS/examples/litter.html?bed=wall&view=near). Each study has eye, near and far views. The example builds its own walls and overhead branches.

```js
import { createLitter } from 'groundsjs'

const bed = createLitter({
  bedType: 'autumn', layers: ['slabs'], size: [8, 12], seed: 42,
  density: 320, pressure: (x, z) => Math.exp(-18 * (x - 0.12 * Math.sin(z)) ** 2)
})
scene.add(bed.group)
// In the render loop
bed.update(camera, seconds)
```

Placement happens once at construction. Use `transport` to move pieces before settling and `deposit` to concentrate them. Query footing with `bed.surfaceAt(x, z)`, change wetness with `bed.setWetness(value)` and release resources with `bed.dispose()`. TypeScript exposes `CreateLitterOptions` and `LitterBed`.

## Ways and winter

Walk the [heath boardwalk](https://maxliebscher.github.io/GroundsJS/examples/ways.html), [vineyard](https://maxliebscher.github.io/GroundsJS/examples/ways.html?place=1), [park alley](https://maxliebscher.github.io/GroundsJS/examples/ways.html?place=2), [forest hollow](https://maxliebscher.github.io/GroundsJS/examples/ways.html?place=3) or [winter wood](https://maxliebscher.github.io/GroundsJS/examples/ways.html?place=5). Drag to look and use **WASD** to walk. Choose **low** for lighter geometry.

`createWays` takes polylines in metres. Set `gauge` for paired wheel tracks or leave it at zero for a footpath. Pass `height` to `createGrounds` and use `mask` for a worn surface layer. The example adds vegetation, structures and ice separately.

```js
import { createWays } from 'groundsjs'

const track = createWays({
  lines: [{ points: [[0, 12], [1, 0], [-2, -12]], width: 2.4, gauge: 1.4, ditch: 0.12 }],
  season: 'autumn'
})
const sample = {}
track.sample(1, 0, sample) // Reuse for height, wear, wet, growth and litter.
```


## Limits

- `WebGLRenderer` only. The materials use GLSL and do not run on `WebGPURenderer`.
- Static sites are intended for up to about 40 × 40 m per ground. The surface mesh and the stones are built up front. Blades are built as the camera approaches.
- The reactive field follows a player or camera. A fixed-size cache retains recently visited tracks just outside the detailed area. Long trips, teleports and cache pressure can retire them. Use a local coordinate system for large worlds.
- Blades and stones receive shadows but do not cast them.
- Plants are not part of this library. A plant library can pass its far colour to the ground with `setCover`, see [Planting](docs/API.md#planting).

## Licence

Code: [Apache License 2.0](LICENSE) © 2026 Max Liebscher. Use it in games, products and client work, free or paid. If you pass on the code or something built from it, include the licence and the credit from [NOTICE](NOTICE). The credits screen or the documentation is a good place.

Film and pictures: [CC BY 4.0](LICENSE-MEDIA.md).
