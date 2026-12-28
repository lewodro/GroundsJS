# Paths

`buildPath(kind, points, options, terrain)` builds roads, plazas and garden paths as closed geometry with measured parts. `groundsjs/paths` loads this part alone. Run `npm run dev` and open `/examples/paths.html`. Add `?kind=road`, `&view=near` or `&stones`.

| Kind | What it is |
| --- | --- |
| `road` | [Street, country lane or gravel path](#roads) with gutter, kerb, sidewalks, inlets and dropped kerbs |
| `roadJunction`, `roundabout` | [T-junction or crossroads](#t-junctions), [three or four streets around an island](#roundabouts) |
| `driveway` | [Twin wheel tracks](#twin-track-driveways) |
| `drain` | [Channel drain](#channel-drains): `cover` is `grate`, `slot`, `gravel` or `open` |
| `plaza` | Two end centres 2 to 16 m apart. `shape`: `rectangle`, `corner`, `island`, `triangle`, `grate` or `parterre`. `pattern`: `diamonds`, `chevron`, `medallion` or `bond`. Also `width`, `settSize`, `openingRatio`, `sectors`, `pedestal` |
| `paving` | Sawn slabs in courses: `width`, `rows`, `slabLength`, `gap`. `startY`, `endY` and `crossSlope` fit it between fixed levels |
| `stonePath` | Natural stone: `profile` is `flags`, `coursed`, `cobbles` or `earth`. Also `width`, `stoneSize`, `gap` |
| `stepping` | Stepping stones: `width`, `spacing`, `height`, `scatter`, `sizeVariation` |
| `edging` | Edging blocks: `width`, `blockLength`, `height`, `gap` |

- **Points** are `[x, z]` or `{ x, z }` in metres. `terrain` is `heightAt(x, z)` or an object with `heightAt`, `meshes` and `ceiling`.
- **Result**: `group`, `plan`, `stats`, `bounds` and `dispose()`. `detail: 'low'` gives a lighter model with the same dimensions.
- **Plan**: parts, walkable polygons and sockets in the format KonstruktJS reads. `createWalkSurface`, `createSnapIndex`, `describePlacement`, `approachTo` and `roadOnBridge` work across both libraries, so a road meets a bridge at its measured socket. Neither library imports the other.
- Steps, ramps, bridges, dry stone walls and rills stay in KonstruktJS.

## Real stones on a road

```js
import { buildPath, createPavingMaterial, layRoad } from 'groundsjs'

const street = buildPath('road', [[-8, 0], [0, 1], [8, 0]], {}, ground)
const stones = layRoad(street, { material: createPavingMaterial(), look: (x, z) => ({ wear: 0.4 }) })
stones.update(camera) // before each frame
```

`layRoad` lowers the smooth carriageway by `depth` (22 mm) to become the bed of the joints and lays [paving](API.md#createpavingoptions) at the planned height. Sockets and walking stay valid. Stones are cut at gutters, kerbs and islands. It works for `road`, `roadJunction` and `roundabout`. All other options go to `createPaving`. Call it once per path.

## Roads

```js
import { buildPath } from 'groundsjs'
import { createWalkSurface } from 'konstruktjs'

const route = [{ x: -7, z: 1 }, { x: 0, z: -.6 }, { x: 7, z: 1 }]
const ground = (x, z) => .055 * x + .02 * z
const street = buildPath('road', route, {
  profile: 'street', width: 3.4, crossfall: .02, maxGrade: .12,
  gutterWidth: .22, kerbHeight: .135, shoulderWidth: .32
}, ground)
scene.add(street.group)

const walk = createWalkSurface(ground)
walk.add('street', street.plan)
const hit = walk.sample(0, -.6)
console.log(hit.role, hit.partId, hit.floorY)
```

| Profile | Cross section from the centre out |
| --- | --- |
| `street` | Half a 3.4 m crowned carriageway, a 220 mm channel, a 155 mm wide kerb and a 320 mm shoulder. Each kerb and gutter block is an individual part. |
| `country` | Half a 3.4 m lane and a 520 mm shoulder. |
| `path` | Half a 1.8 m gravel path and a 150 mm shoulder. |

`width` (0.8–8 m) measures only the travel lane. `plan.road.overallWidth` includes the edges on both sides. A `shoulderWidth` of zero omits the shoulders. Otherwise use 0.06–1.5 m per side. Street gutters accept 0.08–0.5 m and kerb heights accept 0.045–0.24 m. The target `blockLength` is 0.86 m (0.32–1.5 m). The route divides into whole blocks.

The centre is the high point. `crossfall` is the drop per metre to either side (0–0.08, default 0.02). The survey samples the full footprint and leaves 28 mm of cover above the highest required ground level. `maxGrade` limits the centreline rise per horizontal metre (0–0.5, default 0.2). Zero gives a level road. The roadbed follows the terrain under the edge strips. Water can flood the road. Use a bridge for an open channel.

Fix either centre height with `startY` or `endY`. Two heights define a straight grade, raised locally where required for ground clearance. A fixed end cannot be moved. Incompatible end heights, a bend that folds the inside edge or a mesh obstacle in the travel prism raise a `RangeError`. Set `headroom` for the vehicle envelope (default 1.9 m). Height callbacks sample at intervals up to 0.2 m along the centreline. Use triangle meshes for thinner obstacles. A closed loop shares its seam and has no end sockets.

`plan.road.sections` stores the station in metres, the crown centre and a unit vector across the road. A placement transforms these frames along with the connectors. Walkable polygons identify `carriageway`, `gutter`, `kerb` and `shoulder` separately. Render and collision triangles share the same diagonal through each bend. The profile follows one route. It does not merge intersections or paint lane markings.

Pass a road connector to `approachTo('road', socket, run)` to continue a route along the outward tangent. Its `road` record supplies the profile, crossfall, shoulder width and any kerb and gutter dimensions. A bridge connector uses zero crossfall. Give the recipe the local ground survey when you build it.

### Dropped kerbs and street inlets

On a `street`, use metres along the path for each `at` value. The side is relative to the direction of the path. Length and width run parallel to the kerb.

```js
const street = buildPath('road', [{x:0,z:0},{x:7,z:0}], {
  gutterWidth:.34, shoulderWidth:.72,
  inlets:[{at:1.75, side:'right', length:.72}],
  crossings:[{at:4.15, side:'right', width:1.4}]
}, ground)
```

Inlets need at least 0.12 m of gutter. Choose a length of 0.4–1.5 m. The inlet replaces a section of the surface with a frame, recessed sump and grate. Walking queries bridge the gaps between bars. A crossing needs a sidewalk or at least 0.2 m of shoulder on its side. Allow an extra 0.42 m of transition at each end of the 0.7–4 m opening. Both lists accept up to 32 entries. Leave the openings and transitions inside the road ends. Read the resulting stations on `plan.streetDetails`.

### Sidewalks

Set `sidewalk` on a street to `'left'`, `'right'` or `'both'`. The default is `'none'`. On each selected side the paving takes the place of the shoulder. Choose a `sidewalkWidth` of 1–4 m (default 1.6 m) and a `sidewalkPattern` of `'bond'` (200 × 100 mm) or `'slabs'` (600 × 600 mm). The rows follow the street, fall 2% outwards and meet the tactile panel at a dropped kerb. Walking queries span the recessed joints.

```js
const lane = buildPath('road', [{x:0,z:0},{x:8,z:0}], {
  profile:'street', sidewalk:'left', sidewalkWidth:1.8,
  sidewalkPattern:'slabs', crossings:[{side:'left', at:4, width:1.5}]
}, x => .04 * x)
```

Read `plan.sidewalks` for the tile dimensions, counts and member IDs. `plan.road.leftExtent` and `rightExtent` measure from the crown. Their sum gives `overallWidth`. Use the signed offsets in `sidewalkBounds.left` and `sidewalkBounds.right` for placement. `safetyWidth` reserves the larger extent on both sides for bend checks. [Roadside drains](#channel-drains) follow the selected outer edge. `approachTo('road', socket, run)` preserves the paved side in world space even when the new run approaches against the original direction.

## Roundabouts

The first point is the centre. The second sets the heading and reach of the first arm (8–20 m). The other arms follow at equal angles. The finished ring is level. The arms blend back into the crowned profile of each connecting street.

```js
import { buildPath } from 'groundsjs'
import { approachTo, createSnapIndex } from 'konstruktjs'

const ground = () => 0
const circle = buildPath('roundabout', [{x:0,z:0},{x:0,z:9}], {
  arms:3, island:'paved', islandRadius:2, laneWidth:3.35, width:3.4
}, ground)
const snap = createSnapIndex()
snap.add('circle', circle.plan)
const streets = circle.plan.connectors.map(socket => {
  const r = approachTo('road', socket, 3)
  return buildPath(r.kind, r.points, r.options, ground)
})
scene.add(circle.group, ...streets.map(s => s.group))
```

- `arms` is 3 or 4. Each socket carries its street profile. `width` is the approach width (1.8–5.2 m). `laneWidth` controls the circular lane (2.4–5 m). `islandRadius` includes the kerb (0.85–3 m).
- Choose `island: 'gravel'`, `'paved'` or `'open'`. Open islands expose the host terrain. The raised edging remains. Set `markings: 'none'` to omit the inset zebra crossings.
- `cornerRadius` measures the return on the carriageway edge (0.65–3.2 m). Leave room for the gutter, kerb, shoulder and crossing. The planner rejects intersecting returns or short arms. Choose a larger reach or a narrower section.
- By default the circle clears the highest ground in its footprint. Set `levelY` for a fixed lane elevation. The whole junction sits on one pad. Split large grade changes onto the approach roads.
- `plan.roundabout.ring` closes at its first sample. `approaches` contains one line per arm. Pass the plan or `describePlacement` result to `createSnapIndex` to follow the circular route.

## T-junctions

Build the junction first. Each of the three sockets carries the measured profile needed by its extension. On a street from −X to +X, `side:'right'` opens a path towards +Z. The opposite gutter and kerb run through. Two curved returns taper to the branch shoulders. The path meets the street edge without a kerb or a gutter across the opening.

```js
import { buildPath } from 'groundsjs'
import { approachTo, createWalkSurface } from 'konstruktjs'

const terrain = () => 0
const node = buildPath('roadJunction', [{x:-3.2,z:0},{x:3.2,z:0}], {
  width:3.4, branchWidth:1.8, branchProfile:'path', side:'right',
  branchLength:3, cornerRadius:.75
}, terrain)
const walk = createWalkSurface(terrain)
walk.add('junction', node.plan)
scene.add(node.group)
const roads = node.plan.connectors.map(socket => {
  const r = approachTo('road', socket, 2.4)
  const arm = buildPath(r.kind, r.points, r.options, terrain)
  walk.add(socket.id, arm.plan)
  scene.add(arm.group)
  return arm
})
```

- The main street runs between two endpoints 5–24 m apart. The branch starts at its midpoint, perpendicular by default. Measure `branchLength` from the carriageway edge to the outer socket and `cornerRadius` at the land side of each turn. Leave room for both returns. Increasing branch width or corner radius can require a longer street.
- By default the junction sits on one level pad. Use `levelY` to prescribe the centre elevation. Preserve the through slope with `grade` (signed rise divided by length, positive towards the second point) or supply both `startY` and `endY` at the two main crowns. Use either method. The default `maxGrade` is 0.20. The surveyed profile must leave room for the pavement and gutter.
- Set `branchAngle` from 50° to 130° relative to the forward main street. The two sides use separate tangent stations. At 90° the branch is perpendicular. Sharper angles and wider shoulders require more room for the two returns. Lengthen either road when necessary.
- The street keeps its transverse `crossfall`, `gutterWidth`, `kerbHeight` and `shoulderWidth`. The branch can use its own `branchCrossfall` and `branchShoulderWidth`. At the branch socket the full transverse profile is restored. The three sockets are named `start`, `end` and `branch`.
- Read `plan.junction.sections` for the main street stations, centres and transverse unit vectors, ordered from start to end even for a left branch. `branchTransition` marks the first regular shoulder section after the returns.

```js
// The two main sockets differ by 48 cm on this 8 m street.
const hill = buildPath('roadJunction', [{x:-4,z:0},{x:4,z:0}], {
  grade: .06, branchAngle: 65, branchLength: 3.9
}, x => .06 * x)
const [downhill, uphill, spur] = hill.plan.connectors
```
- Use `plan.junction.center`, `branchOrigin` and `branchCrown` to follow the path across the street crown, edge and first full branch section. `createSnapIndex` uses both axes independently. The walk polygons use the same cuts as the mesh. Keep the junction footprint clear of other road meshes.
- The two input points can face any direction. Plan curves and changes in grade as separate approach runs.

### Crossroads

Set `arms:4` for a second opening across the main street. The two side arms share a line through the centre, even on a skew crossing. One continuous crown carries both. `side` chooses the first branch. The sockets are `start`, `end`, `branch` and `opposite`. Extend them with the same loop as above.

```js
const junction = buildPath('roadJunction', [{x:-4.8,z:0},{x:4.8,z:0}], {
  arms:4, branchAngle:65, grade:.065, branchLength:4.5, branchProfile:'country'
}, x => .065 * x)
const [first, second] = junction.plan.junction.branches
```

Each branch reports its own `origin`, `crown`, `transition`, angle and side. Snapping and placement use both axes. With the default `arms:3` the original single branch and its three connectors are unchanged.

## Twin-track driveways

```js
const drive = buildPath('driveway', [{x:0,z:0},{x:3,z:.5},{x:6,z:0}], {
  trackWidth:.62, trackSpacing:1.42, slabLength:1.25, jointGap:.014
}, ground)
```

Use an open path. The default 0.62 m strips have 1.42 m between their centre lines. Each strip samples the ground across its own width. Keep at least 0.2 m clear between the inner edges. The host can supply grass, soil or another surface through the gap. `createWalkSurface` registers just the slabs. `createSnapIndex` follows both tracks independently. Read `plan.driveway.sections` for the left and right wheel centres at each station. Each track also provides a socket at each end.

`trackWidth` accepts 0.4–1 m, `trackSpacing` 1.1–2 m, `slabLength` 0.55–2.5 m and `jointGap` 0.004–0.04 m. Use `clearance` for the lift above the surveyed soil, `thickness` for the depth of concrete and `startY` or `endY` to meet fixed elevations.

## Channel drains

Draw an open line with `buildPath('drain', points, options, ground)` or take the exact cross sections of an existing road. The second method keeps both sides of each bend on the original survey. Use an open ground road. A kerbed street needs space for a shoulder beyond its kerb.

```js
import { buildPath, createDrainCut, drainAlongRoad } from 'groundsjs'
import { createWalkSurface } from 'konstruktjs'

const ground = (x, z) => .04 * x
const road = buildPath('road', [{x:-6,z:0},{x:0,z:.6},{x:6,z:0}],
  {profile:'country', width:3.7}, ground)
const recipe = drainAlongRoad(road.plan, 'right', {cover:'grate', width:.44})
const run = buildPath(recipe.kind, recipe.points, recipe.options)
scene.add(road.group, run.group)

const heightAt = createDrainCut(run.plan, ground)
const walk = createWalkSurface(heightAt)
walk.add('road', road.plan)
walk.add('drain', run.plan)
const discharge = run.plan.connectors.find(c => c.id === 'outlet')
console.log(discharge.position, run.plan.drain.fall)
```

Feed the returned height function to the host terrain as well. It lowers the height field to 2 mm below the base where necessary and leaves the rest alone. Use a sufficiently fine grid near the channel walls. Existing triangle meshes need their own cut. For a placed model, pass an upright `describePlacement` result to `createDrainCut` in the same frame as the terrain.

- `width` spans both outer faces (0.28–0.9 m). `depth` is the minimum distance from rim to invert, the bottom of the flow channel (0.12–0.65 m). The target block length is 0.4–1.5 m.
- `minFall` is the minimum vertical drop per horizontal metre, from 0 to 0.1. The default 0.01 gives 1 cm per metre. The lower endpoint is the outlet by default. Choose `outlet: 'start'` or `'end'` to direct flow. The bed can deepen beneath a crest. Split the run at abrupt steps or where it would need more than 3 m depth.
- `cover: 'open'` exposes the bed to walk and water queries. Both `'grate'` and `'slot'` have actual openings in the mesh and a continuous travel surface. The two levels of detail share the same dimensions, part IDs, connections and navigation polygons.
- `cover: 'gravel'` fills the channel between its concrete cheeks. The invert still falls towards the outlet. Foot traffic follows a continuous `gravel-fill` surface 22 mm below the rim. Each module batches the aggregate with the masonry. Use `detail: 'low'` for distant runs.
- `createDrainCut` also accepts a street with inlets. It lowers only the terrain inside the measured openings, leaving the carriageway and verges unchanged.
- `plan.drain.sections` gives the rim centre, transverse direction, invert and station. The inlet and outlet connectors sit on the invert. Use the channel profile for a water effect or a host simulation. GroundsJS does not calculate discharge capacity.
