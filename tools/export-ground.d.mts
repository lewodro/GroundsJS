// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
import type { GroundGrid } from '../src/height.js'

/** Write raw float32 maps, water triangles and their JSON manifest. */
export function writeGround(grid: GroundGrid, directory: string): Promise<void>
