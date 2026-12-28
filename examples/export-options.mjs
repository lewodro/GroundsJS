// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
export default {
  paths: [
    {points:[[-4,-3],[4,3]], width:3, gauge:1.2, rutWidth:.09},
    {points:[[-4,2],[4,-2]], width:3, gauge:1.4, rutWidth:.12, order:2}
  ],
  height:(x,z)=>.018*x-.18*Math.max(0,1-(x*x+z*z)*.7),
  walks:[{points:[[-4,0],[4,1]]}],
  standing:[{position:[2,2],radius:.38}],
  bake:{size:[8,8],resolution:[401,401],puddles:{fill:.78}}
}
