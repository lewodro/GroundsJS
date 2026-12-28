// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
import {liveStep,sampleRate} from '../../tools/score.mjs'
import {fps,seconds} from '../../tools/story.mjs'

export function soundtrack(clock,refresh) {
  let context, track, playing, worker, gain, anchor=0, enabled=false
  const steps=new Map()
  function toBuffer({left,right}) {
    const data=context.createBuffer(2,left.length,sampleRate)
    data.copyToChannel(left,0)
    data.copyToChannel(right,1)
    return data
  }
  function stop(){
    playing?.stop()
    playing=null
  }
  function start(buffer,offset=0){
    const player=context.createBufferSource()
    player.buffer=buffer
    player.connect(gain)
    player.start(0,offset)
    return player
  }
  function sync(){
    stop()
    if(!context) return
    const {running,position}=clock()
    gain.gain.value=enabled&&!document.hidden?1:0
    if(!enabled||!track||!running||document.hidden||position/fps>=seconds) return
    anchor=context.currentTime-position/fps
    playing=start(track,position/fps)
  }
  function toggle() {
    context??=new AudioContext()
    if(!gain) {
      gain=context.createGain()
      gain.connect(context.destination)
    }
    context.resume()
    enabled=!enabled
    if(enabled&&!track&&!worker) {
      worker=new Worker(new URL('./score-worker.js',import.meta.url),{type:'module'})
      worker.onmessage=({data})=>{
        track=toBuffer(data)
        worker.terminate()
        worker=null
        sync()
        refresh()
      }
      worker.onerror=()=>{
        worker.terminate()
        worker=null
        enabled=false
        refresh()
      }
    }
    sync()
    refresh()
  }
  function contacts(q,previous) {
    if(!enabled||document.hidden) return
    for(const e of q.marks) if(e.frame>previous&&e.frame<=q.frame){
      const key=e.kind+e.side
      if(!steps.has(key)) steps.set(key,toBuffer(liveStep(e)))
      start(steps.get(key))
    }
  }
  return {toggle,sync,contacts,frame:()=>playing?(context.currentTime-anchor)*fps:null,
    active:()=>enabled,label:()=>!enabled?'Sound off':!track&&!clock().live?'Preparing sound…':'Sound on'}
}
