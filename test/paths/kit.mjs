// Paths come from this library, bridges, sockets and walking from KonstruktJS. The tests cover both working together.
import * as built from 'konstruktjs'
import { buildPath, pathKinds } from '../../src/index.js'

export const { approachTo, createAssemblyRig, createRadialSite, createSnapIndex, createTerrainMesh, createWalkSurface, describePlacement, spanBetween } = built
export { createDrainCut, drainAlongRoad, roadOnBridge } from '../../src/index.js'
export const buildStructure = (kind, ...rest) => (pathKinds.includes(kind) ? buildPath : built.buildStructure)(kind, ...rest)
