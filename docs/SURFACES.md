# Surfaces

<!-- Modified for matte field concrete, the fractured corner, boot treads, a shallow pool and dry meadow beds. -->

Every surface is one module in `src/surfaces/`. The same fields describe all of them, so a scene, a step sound or an editor never needs a special case.

| Name | Surface | Step kind | Notes |
| --- | --- | --- | --- |
| `gravel` | Crushed stone in sand | gravel | Uses the gravel maps, loose stones as geometry |
| `cartTrack` | Gravel worked by wheels | mud | `getSurface('cartTrack').profile(points)` returns the height field |
| `lawn` | Mown grass | grass | Blades as geometry |
| `bed` | Raked soil | soil | Plants come with `createGround` |
| `slabs` | Sawn limestone, 90 × 60 cm | stone | |
| `cobbles` | Granite setts, 13 × 10 cm, straight courses | stone | |
| `planks` | Boards 14.5 cm wide along X | wood | Open joints, paired nails |
| `floorboards` | Indoor strip floor along X, 10 cm × 1.8 m | wood | Tight joints. Worn lanes turn grey and matt, the rest keeps its dark wax |
| `parquet` | Oak herringbone, 9 × 54 cm | wood | Turn by 45° for the view along a room |
| `treadPlate` | Rolled steel, plates of 120 × 90 cm | metal | |
| `asphalt` | Poured floor asphalt | asphalt | Seams every 3 m |
| `rammedEarth` | Trodden earth | earth | Moves the mesh by about 1.5 cm |
| `sand` | Sand with wind ripples | sand | Moves the mesh by about 3 cm |
| `snow` | Soft drifts with filtered crystal highlights | snow | Static layer. Use [reactive ground](REACTIVE.md) for deep footprints and ruts |
| `tilth` | Dug garden or field soil | soil | Clods in the relief and as geometry, moves the mesh by about 3 cm |

Dimensions are design values. Only gravel, cart track and lawn require loaded images.

## Baked finishes

Use the following names with the same registry. Most layers sample the requested rectangle into a mipmapped colour and depth texture during construction. Aggregate has analytic joints and a separate gravel map. Asphalt uses the local layer coordinates for the saw cut and worn stripe. The shader estimates slopes from neighbouring depths at close range. Larger undulations affect the actual mesh and footing. See [weather and transitions](API.md#weather-and-transitions) for adding deposits.

The roundel in `romanMosaic`, road markings, junctions, the broken gutter and the strip in `ruttedIce` have fixed positions in the layer. Adjacent patches can sample different parts of the same design with `centre`. To place the whole mosaic at (20, 20), keep `centre: [0, 0]` and use `ground.group.position.set(20, 0, 20)`.

| Key | Description and scale |
| --- | --- |
| `wildCobbles` | Warped 126 mm courses with variable widths, split faces and depressed seams |
| `aggregate` | Half-metre panels with elliptical grains about 5 to 20 mm across |
| `oldConcrete` | Stained concrete with wandering fractures |
| `roadSlabs` | Settled, tilted 1.24 × 1.65 m panels |
| `pavers`, `clinker` | Keyed 200 × 105 mm blocks and 215 × 103 mm fired bricks |
| `polygonSlabs` | Irregular flags around 30 cm across |
| `terrazzo`, `largeTerrazzo` | Fine chips on 6 mm centres or angular veined marble on 115 mm centres |
| `roadAsphalt` | Fractured pavement, local rectangular repair and interrupted worn stripe parallel to Z |
| `ballast`, `pebbles` | Angular ballast on 45 mm centres or embedded round stones on jittered 133 mm centres, with smaller stones fitted into the gaps |
| `desert`, `volcanic` | Red stone pavement and dark volcanic gravel |
| `forestFloor`, `forestTrack` | Layered needles, bark, fallen cones and green shoots, or twin ruts at 1.38 m gauge with grassy shoulders |
| `ploughed`, `sown` | Furrows at 340 mm and 160 mm spacing along Z. Turned earth has partly buried 10–250 mm clods |
| `crackedClay` | Upturned plate edges with dust in two scales of fissures |
| `slush`, `ruttedIce` | Dirty thaw patches and a polished ice strip about 780 mm wide with fractured snow banks |

The default limit is 1120 texels per axis, about 11 mm on a 12 m sheet. Forest litter uses up to 800, forest tracks 970, river pebbles 1152 and large marble 1536. Clay stores signed and unsigned edge distances, crack width and plate tone. The marble stores edge coverage in alpha and the asphalt stores signed fracture distances in red and green. Use small rectangles for fine terrazzo and narrow joints. Bakes are unique to each layer. The largest river pebble bake uses about 6.75 MiB including mipmaps. Use the same angle and scale across adjacent pieces to keep the procedural pattern aligned. Filtered boundaries may still show a seam.

A separate 512 × 512 grain map stores pigment, two signed slopes and roughness. The shader combines a 200 mm repeat with a rotated 355 mm repeat and a third scale of about 1.56 m. The third scale retains visible grain at eye height as the finer scales filter down. All three use filtered mipmaps. This preserves fine grain when a large plot loses detail in its depth map. It cannot recover an individual fracture or chip smaller than the coarse texel. The washed gravel map uses the same packing with height in the last channel. Its 400 mm repeat is distorted by the slower stain field.

## Field ways

Use `createSurfaces(groundPresets.tractorTrack)` or spread a preset to change its size or quality. These are complete landscapes with their own height fields, independent of the single-material registry. Keep the supplied cell size for close views. Run `npm run dev` and open [the library](../examples/library.html?preset=tractorTrack) with `?preset=` and the key below. Each comparison shows eye height, knee height and a plan view, first in low sun and then under cloud.

| Preset | Construction and scale |
| --- | --- |
| [`tractorTrack`](media/tractor-track.webp) | Wet clay, 1.55 m gauge, mirrored 490 mm tyres, broken 40–58 mm cuts and a narrow car pass. Use `tread: 'tractor'` or `'car'` on a `createGrounds` path to cut the same profiles on your own line. Later passes press earlier ones flat. |
| [`rutPools`](media/rut-pools.webp) | Scoured wheel beds and shallow hollows. Water stays horizontal through the exposed bars, with a damp fringe and suspended silt. Give the scene a sky environment for reflections. |
| [`fieldRoad`](media/field-road.webp) | Wheels carry silt onto matte grey-beige concrete. Between the lanes, patches of sand and small stones interrupt the cement skin around hairline cracks and dried puddle rims. A broken corner exposes coarse gravel and an undercut lip above grass and soil at the joint. The slab stands 4–8 cm above the eroded bank. Walk toward −Z past Z ≈ 0.63 m to follow the dirt lanes. |
| [`leafMud`](media/leaf-mud.webp) | Three 30 cm boot prints pass a shallow pool. A heel presses a leaf into the mud. Use `tread: 'boot'` on a walking line for tread bars, a raised rim and a short toe slide. Set `weather.leafPressure` to a number or a function of X and Z, from 0 for loose leaves to 1 for glossy leaves partly pressed into silt. |
| [`meadowTrack`](media/meadow-track.webp) | Dry, stony wheel beds 1.53 m apart sit 5–9 cm below torn grass shoulders. Tufts and low herbs grow on the centre strip and verges. Set `imprints.stubble` to a number from 0 to 1 or a function of X and Z to scatter broken straw across the beds. |
| [`fieldPanels`](media/field-panels.webp) | Large concrete pours with offset diagonal joints. Fractured corners settle in the mesh. Dark earth and moss collect along the cuts, with pale lichen colonies on patches of exposed aggregate. |

After regenerating the field road sheet, run `npm test` with FFmpeg on the path. The image check reads both plan views and compares column means in linear light. The middle 60 cm may be up to 15% brighter than the wheel lanes. A sliding 7.5 cm window also checks for narrow bright bands.

## Fields

| Field | Meaning |
| --- | --- |
| `name`, `title`, `family` | Camel case key, label and group |
| `step` | `kind` is the real surface. `material` is the closest contact material and `hard` indicates whether prints can form |
| `depth(x, z)` | Fine relief in metres, zero at the top and negative in joints. Analytic shaders use the same function. Baked finishes store filtered samples |
| `swell(x, z)` | Optional slow relief that moves the mesh and the footing |
| `relief` | Largest depth in metres |
| `glsl` | Must define `void <name>Surface(vec2 p, inout Surface s)` |
| `pars`, `chunks`, `needs` | Extra GLSL, shared GLSL and other surfaces whose GLSL is required |
| `maps` | Loaded maps that must be present |
| `stones`, `blades` | Asks for loose stones or grass blades |
| `clods` | Loose lumps as geometry: `cell`, `share` of the cells that hold one and `radius` from and to |
| `world` | The layer cannot be turned or scaled |
| `shader` | Reuses the GLSL of another surface |

The shader fills `colour` (linear), `slope`, `rough`, `metal`, `ao`, `lit`, `depth` and `pores`. Blending, wetness, puddle film and contact shade follow for all surfaces together. Dust and plant cover are added before the wetness. `pores` says how strongly water darkens the material. Use `gTex(p * s, s)` for noise, `gSeam(distance, halfWidth)` for joints and `reliefGLSL(name, shape)` to turn a depth function into parallax, slopes and small shadows.

## Add your own

```js
import { registerSurface } from 'groundsjs'

registerSurface({
  name: 'clay', title: 'Clay court', family: 'loose',
  step: { kind: 'earth', material: 'earth', hard: false },
  depth: () => 0,
  glsl: `void claySurface(vec2 p, inout Surface s){
    s.colour = vec3(.42,.16,.08)*(.85 + .3*gTex(p*.4, .4).r); s.rough = 1.; s.pores = .9; }`
})
```

## Cost

GPU time in milliseconds at 2560 × 1440, whole picture minus the same picture without the ground, median and in brackets the 90th percentile of 24 frames. Measured with `lab.tempo()` on a GeForce RTX 3080 Laptop GPU while other programs were using the machine, so single values scatter by several tenths. Read them as an order of magnitude.

| Surface | high near | high eye level | medium eye level | low eye level |
| --- | --- | --- | --- | --- |
| Gravel | 1.68 (3.31) | 1.15 (1.60) | 0.90 (0.91) | 0.79 (0.80) |
| Wheel tracks | 1.43 (1.45) | 1.20 (1.20) | 2.30 (3.42) | 1.41 (2.62) |
| Lawn | 1.07 (1.67) | 1.49 (2.10) | 0.84 (1.40) | 0.46 (0.86) |
| Flower bed soil | 0.27 (0.27) | 0.24 (0.25) | 0.24 (0.24) | 0.53 (1.04) |
| Stone slabs | 0.98 (1.91) | 0.85 (1.00) | 0.45 (0.80) | 1.06 (1.09) |
| Cobblestones | 1.16 (2.10) | 0.73 (0.73) | 1.09 (1.10) | 1.01 (1.18) |
| Planks | 1.81 (1.82) | 1.67 (1.69) | 1.59 (1.63) | 1.67 (2.14) |
| Parquet | 1.59 (1.86) | 1.02 (1.56) | 1.30 (1.55) | 1.01 (1.04) |
| Tread plate | 1.29 (1.31) | 1.13 (1.14) | 1.14 (1.58) | 1.13 (1.25) |
| Poured asphalt | 1.01 (1.01) | 0.97 (0.98) | 0.31 (0.32) | 0.31 (0.32) |
| Rammed earth | 0.39 (0.62) | 0.34 (0.35) | 0.35 (0.86) | 0.34 (0.35) |
| Sand | 0.56 (0.87) | 0.47 (0.47) | 0.34 (0.34) | 0.32 (0.33) |
| Blend: courtyard, three layers | 1.50 (2.58) | 2.41 (2.54) | 0.63 (0.63) | 0.57 (0.88) |
| Blend: beach walk | 0.75 (1.05) | 0.92 (1.35) | 0.50 (0.50) | 0.45 (0.71) |
| Blend: terrace | 1.07 (1.07) | 0.97 (0.98) | 0.39 (0.64) | 0.77 (0.78) |

Several rows are no faster on the lower levels. The clock of the graphics chip was not fixed, so these runs cannot rank the levels against each other.

Measured later in one separate run at eye level on the high level (20 frames, same graphics chip, other work running): park path 3.72 (4.03), the same view in version 0.2.0 3.76 (4.04), old lawn 4.33 (4.58), planting from afar 4.21 (4.79), hall with lanes and dust 1.38 (1.63), fountain rim 1.45 (1.70), floorboards 1.21 (1.46). Compare these values with each other, not with the table.

`lab.parity(name)` compares `depth()` in JavaScript with the shader at 16,384 points. The largest difference found was below 0.001 mm for slabs, cobbles, planks, floorboards, tread plate and sand.
