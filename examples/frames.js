// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
// Share one draw across simultaneous inputs. Return true to keep animating.
export function onDemand(draw) {
  let queued = false, previous = -Infinity
  function frame(now) {
    if (now - previous < 1000 / 60 - .5) return requestAnimationFrame(frame)
    queued = false
    previous = now
    if (draw(now)) request()
  }
  function request() {
    if (!queued) requestAnimationFrame(frame)
    queued = true
  }
  return request
}
