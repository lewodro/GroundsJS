// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
import type { Texture, Group, WebGLRenderer, WebGLRenderTarget } from 'three'
import type { GroundNormal, HeightFunction } from '../height.js'

export interface FlowSettings {
  viscosity: number
  yieldStress: number
  friction: number
  erosion: number
  deposition: number
  drying: number
}
export type DebrisKind = 'trunk' | 'branch' | 'stone' | 'twig'
export interface Debris {
  readonly kind: DebrisKind
  x: number
  y: number
  z: number
  vx: number
  vz: number
  angle: number
  stack: number
  pitch: number
  turn: number
  radius: number
  length: number
  held: boolean
  dirt: number
}
export interface FlowOptions extends Partial<FlowSettings> {
  bed?: { at: HeightFunction; surfaceAt?: (x: number, z: number, out: object) => object }
  size?: number
  resolution?: number
  capacity?: number
  channel?: boolean
  staticBed?: boolean
  onImpact?: (a: Debris, b: Debris) => void
  onImmersion?: (body: Debris, depth: number) => void
}
export interface FlowSample {
  height: number
  normal: GroundNormal
  flowDepth: number
  wet: number
  grip: number
  resistance: number
}
export interface Flow {
  readonly cell: number
  readonly resolution: number
  readonly size: number
  readonly capacity: number
  readonly settings: FlowSettings
  readonly stats: Readonly<{ ticks: number; supplied: number; discharged: number }>
  readonly bodies: readonly Debris[]
  readonly depth: Float32Array
  readonly ground: Float32Array
  readonly solid: Float32Array
  readonly wet: Float32Array
  readonly u: Float32Array
  readonly v: Float32Array
  readonly block: Float32Array
  at: HeightFunction
  surfaceAt<T extends object = {}>(x: number, z: number, out?: T): T & FlowSample
  index(x: number, z: number): number
  attach(): () => void
  add(kind: DebrisKind, x: number, z: number, length: number, radius: number, angle?: number): Debris | null
  source(x: number, z: number, radius: number, rate: number): { rate: number }
  step(seconds?: number): void
}
export function createFlow(options?: FlowOptions): Flow
/** A numeric side still selects the display grid with built-in daylight. */
export interface FlowViewOptions { side?: number; light?: 'scene' | 'daylight' }
export function createFlowView(
  flow: Flow,
  renderer: WebGLRenderer,
  options?: number | FlowViewOptions,
): {
  group: Group
  update(): void
  readonly surfaceMap: Texture
  readonly target: WebGLRenderTarget
  dispose(): void
}
