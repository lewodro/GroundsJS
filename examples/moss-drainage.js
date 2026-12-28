// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
import { smooth, swellNoise } from '../src/surfaces/base.js'

// A shallow swale bends between two banks. Retained water collects in
// depressions on the same profile used to build the carrying surface.
export function swale(x, z) {
  const basin = swellNoise(.68*x-.27*z, .71*z+.32*x, 777)
  const cracks = swellNoise(x*1.8+basin,z*1.2-basin,781)
  const run = Math.exp(-1.5*(x+.48*Math.sin(1.7*z))**2)
  return Math.min(1, .61*basin+.36*cracks+.29*run)
}

export function hardscapeWeather(weather, site) {
  const paved = ['film','path','joints'].includes(site)
  const undisturbed = ['rust','mint','gold','round','cups','dry'].includes(site)
  if (undisturbed) weather.wear = (x,z) => .32*swellNoise(x*.9,z*.8,832)
  if(['mint','gold','rust','round'].includes(site)){
    // Erosion follows the same dipping beds used by the height field.
    // Preserve old colonies in the sheltered sides of cross fractures.
    const strike={mint:.34,gold:-.69,rust:.91,round:-1}[site]
    const scale=site==='round' ? .78 : 1
    weather.age=(x,z)=>{
      const u=scale*x+strike*z,v=scale*z-strike*x
      const fold=swellNoise(.65*u,.57*v,738)
      const cleft=Math.exp(-6*Math.abs(u-.47*v))
      const scour=swellNoise(.44*u+.28*fold,1.27*v,752)
      const refuge=.55*fold+.45*scour+.29*cleft
      return .06+.94*smooth(.28,.55,refuge)
    }
  }
  if (!paved) return
  if(site==='film'){
    weather.moisture=(x,z)=>.11+.54*fan(x,z)+.27*swale(x,z)+.26*Math.exp(-34*apronGap(x,z))
    weather.drainage=(x,z)=>.77-.61*fan(x,z)-.13*Math.exp(-24*apronGap(x,z))
    weather.litter=.37
    weather.litterBed=(x,z)=>.64*Math.exp(-13*apronGap(x,z))*(1-.74*fan(x,z))
    weather.wear=(x,z)=>.76*swellNoise(2*x,z,631)
    return
  }
  if(site==='path'||site==='joints'){
    weather.litter=.42
    weather.litterMix=[.62,.16,.13,.09]
    weather.litterBed=(x,z)=>{
      const catchment=site==='path'?Math.exp(-47*pathJoint(x,z)):swale(x,z)**3
      return catchment*(.16+.76*swellNoise(3*x,4*z,669))
    }
  }
  weather.moisture = (x,z) => .25+.59*swale(x,z)+.16*swellNoise(x*3,z*4,771)
  weather.drainage = (x,z) => .78-.61*swale(x,z)
  weather.wear = (x,z) => {
    const offset = x - 1.08 - .36*Math.sin(.87*z) - .15*swellNoise(x*3,z*3,934)
    return Math.exp(-offset*offset*5) * (.22+.71*swellNoise(x*3+z,z*2,192))
  }
}

// The washed path uses half-metre square slabs with unshifted courses.
export function pathJoint(x,z) {
  return Math.min(Math.abs(x-.5*Math.round(2*x)), Math.abs(z-.5*Math.round(2*z)))
}

// Shallow pans spill over saddles into a meandering run. Share
// settlement, retained water and the reach of the algal bloom.
export function fan(x,z) {
  const shelf=swellNoise(.46*x+.19*z,.51*z-.18*x,226)
  const bank=swellNoise(1.6*x+shelf,z*1.7,229)
  const axis=x+.72*Math.sin(1.53*z)+.63*(bank-.5)
  const run=Math.exp(-axis*axis/(.09+.69*shelf))
  const pool=swellNoise(.83*x+.68*bank,1.16*z-.39*x,884)
  const pan=Math.min(1,Math.max(0,3.8*(.57*pool+.43*shelf-.4)))
  return .71*Math.max(pan,run)+.29*bank
}

// Seepage crosses a broken apron of alternating 90 × 60 cm flags.
// Use the original slab courses to keep the surface and runoff aligned.
export function apronGap(x,z){
  const row=Math.floor(z/.6)
  const u=x/.9+.5*row
  return Math.min(.9*Math.abs(u-Math.round(u)),Math.abs(z-.6*Math.round(z/.6)))
}

export function seepageBed(x,z){
  const row=Math.floor(z/.6), u=x/.9+.5*row, column=Math.floor(u)
  const gap=apronGap(x,z)
  const toe=Math.abs(x+.43*Math.sin(z*1.72))
  const run=fan(x,z)
  const tilt=.046*(swellNoise(column,row,842)-.5)
  const bed=.034*z+.058*smooth(.25,1.56,toe)-.084*run-.016*swale(x,z)
  const broken=.044*smooth(.61,.86,swellNoise(column,row,844))
  return bed+(tilt+broken*(u-column))*smooth(0,.045,gap)-.013*Math.exp(-52*gap)
}
