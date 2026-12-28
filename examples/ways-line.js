// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
// Fixed survey points in descending Z. The deck, earthwork and walk
// start positions all interpolate the same measured line.
const surveys = [
  [[0,31],[0,9],[-1.28,5],[-1.45,2],[2,-7],[2.5,-11],[-3,-21],[0,-31]],
  [[0,31],[-.2,12],[.2,5],[.54,-8],[0,-21],[0,-31]],
  [[0,31],[0,-31]],
  [[0,31],[0,3],[3,-8],[-3,-21],[0,-31]],
  [[-.6,31],[.67,16],[0,12],[-.51,9],[0,6],[0,3],[1.38,-3],[-1,-13],[-.7,-21],[0,-31]],
  [[0,31],[0,12],[.86,7],[1,4],[-1.48,-4],[-2,-10],[2,-21],[0,-31]]
]

export function survey(id) {
  const points=surveys[id]
  function centre(z) {
    for(let i=1;i<points.length;i++){
      const a=points[i-1], b=points[i]
      if(z>=b[1]){
        const span=b[1]-a[1], t=(z-a[1])/span
        if(id!==0) return a[0]+(b[0]-a[0])*t
        // Shared tangents keep the two rails continuous through survey knots.
        const prev=points[i-2]??a, next=points[i+1]??b
        const left=(b[0]-prev[0])/(b[1]-prev[1])
        const right=(next[0]-a[0])/(next[1]-a[1])
        return a[0]+(b[0]-a[0])*t*t*(3-2*t)+span*t*(1-t)*(left*(1-t)-right*t)
      }
    }
    return points.at(-1)[0]
  }
  return {points,centre}
}

export function surveyQueries(profile,lines,terrain,wearProfile){
  // Wear depends only on the line survey. Avoid three terrain evaluations
  // per mask lookup and reuse adjacent material queries at the same point.
  // Beyond the outermost survey point plus two metres of shoulder,
  // wear and surface reach are zero. Hollow cuts still need full height.
  const corridor=lines.length===1 ? Math.max(...lines[0].points.map(p=>Math.abs(p[0])))+lines[0].width*.5+2 : Infinity
  let lastX,lastZ,lastWear
  return {...profile,
    height:(!lines[0].ditch && !lines[0].hollow) ? (x,z)=>Math.abs(x)>corridor?terrain(x,z):profile.height(x,z) : profile.height,
    mask(x,z){
      if(Math.abs(x)>corridor) return 0
      if(x!==lastX || z!==lastZ){
        lastX=x
        lastZ=z
        lastWear=wearProfile.mask(x,z)
      }
      return lastWear
    }
  }
}
