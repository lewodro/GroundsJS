// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
import type {
  Camera,
  Color,
  ColorRepresentation,
  Group,
  Matrix4,
  MeshStandardMaterial,
  MeshStandardMaterialParameters
} from 'three'
import type { XZPoint } from './height.js'

export type PavingKindName = 'setts' | 'smallSetts' | 'slabs' | 'kerb'
export type PavingBond = 'across' | 'along'

/** Dimensions and defaults for a paving course. */
export interface PavingKind {
  course: number
  length: readonly [minimum: number, maximum: number]
  thickness: number
  gap: number
  bevel: number
  corner: number
  dome: number
  lift: number
  rough: number
  tilt: number
  bond: PavingBond
  palette: readonly ColorRepresentation[]
  variation?: number
  fill?: number
}

export type PavingKindOverrides = Partial<PavingKind>

/** Preset paving dimensions. These objects are also accepted as a custom `kind`. */
export const pavingKinds: Record<PavingKindName, PavingKind>

export interface PavingLook {
  /** Brightness multiplier for this stone. */
  tone?: number
  /** Per-channel multiplier, supplied as a Three.js Color. */
  tint?: Color
  damp?: number
  wear?: number
  /** Lowers this stone into the ground, in metres. */
  sink?: number
}

export interface CreatePavingOptions extends PavingKindOverrides {
  kind?: PavingKindName | PavingKind
  line: readonly XZPoint[]
  /** Covered offsets to the right of the line. Negative values lie on its left. */
  band?: readonly [minimum: number, maximum: number]
  height?: (x: number, z: number) => number
  /** Keep stones whose centre returns true. With `cut`, trim stones to the mask boundary. */
  mask?: (x: number, z: number) => boolean
  look?: (x: number, z: number, random: number) => PavingLook | undefined
  seed?: number
  material?: MeshStandardMaterial
  chunk?: number
  near?: number
  castShadow?: boolean
  cut?: boolean
}

export interface PavingStone {
  matrix: Matrix4
  colour: Color
  damp: number
  wear: number
}

export interface Paving {
  group: Group
  material: MeshStandardMaterial
  stones: PavingStone[]
  readonly count: number
  /** Updates which chunks use full or distant stone geometry. */
  update(camera: Camera): void
  dispose(): void
}

/** Creates laid stones and kerbs along a polyline. */
export function createPaving(options: CreatePavingOptions): Paving

export interface CreatePavingMaterialOptions extends MeshStandardMaterialParameters {
  /** Strength of the procedural normal detail. */
  bump?: number
}

/** Creates the shared shader material used by laid paving. */
export function createPavingMaterial(options?: CreatePavingMaterialOptions): MeshStandardMaterial
