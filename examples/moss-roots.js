// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
import { outcropField } from '../src/outcrops.js'

export function rootBank(weather) {
  const roots = [
    {kind:'root', radius:.23, points:[[-1.28,-.48],[-.61,-.19],[-.24,.04],[.18,.08],[.65,.43],[1.28,.6]]},
    {kind:'root', radius:.109, points:[[-.52,-.13],[-.33,.23],[-.4,.48],[-.06,.87],[.1,1.56]]},
    {kind:'root', radius:.092, points:[[-.33,.02],[-.1,-.28],[.46,-.37],[.79,-.85]]},
    {kind:'root', radius:.154, points:[[-.99,-.35],[-1.23,.32],[-.98,.97],[-1.41,1.67]]},
  ]
  const wood = outcropField(roots)
  const exposed = (x,z) => wood(x,z)[0]
  // Catch needles on the upwind bank, expose the convex bark.
  weather.litterBed = (x,z) => (1-exposed(x,z)) * (.15+.29*exposed(x-.04,z-.065))
  // Hold a narrow line of ageing shoots on the protected side.
  weather.age = (x,z) => 1-exposed(x,z)*(.34+.52*exposed(x+.041,z+.09))
  weather.litterMix = [.68,.23,.05,.04]
  weather.litter = .54
  weather.moss = .92
  return roots
}
