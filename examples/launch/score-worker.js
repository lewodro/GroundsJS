// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
import {synthesize} from '../../tools/score.mjs'
const score=synthesize()
self.postMessage(score,[score.left.buffer,score.right.buffer])
