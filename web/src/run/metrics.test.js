import {it,expect} from 'vitest'
import {blankRun,clock,recorder,fitTrack,rows} from './metrics.js'

const pos=(m,sec)=>({latitude:0,longitude:m/111195,timestamp:sec*1000,accuracy:4})
it('filters noise, impossible jumps, poor fixes and gaps, and skips paused movement',()=>{
  const r=blankRun(),add=recorder(r)
  add(pos(0,0),0)
  add(pos(1,1),1)
  add(pos(600,2),2)
  add({...pos(8,3),accuracy:90},3)
  expect(r.metres).toBe(0)
  add(pos(10,4),4)
  add(pos(800,60),60)
  recorder(r)(pos(1000,61),61)
  expect(r.metres).toBeCloseTo(10)
  expect(JSON.stringify(r)).not.toContain('latitude')
})
it('interpolates full and partial splits and crops the track before scaling',()=>{
  const r=blankRun(),add=recorder(r)
  for(let i=0;i<220;i++)add(pos(i*5,i*2),i*2)
  r.seconds=438
  expect(clock(r.splits[0])).toBe('6:40')
  expect(rows(r)[1].pace).toBeCloseTo(400)
  const points=fitTrack(r,200,0,0,500,500)
  expect(points.every(p=>p.d>=200&&p.d<=895.01)).toBe(true)
  expect(points[0].x).toBeCloseTo(0)
  expect(points.at(-1).x).toBeCloseTo(500)
  expect(fitTrack({...r,metres:389},200,0,0,500,500)).toEqual([])
})
it('does not count missing or noisy elevation as measured gain',()=>{
  const r=blankRun(),add=recorder(r)
  for(let i=0;i<5;i++)add({...pos(i*10,i*3),altitude:300+i,altitudeAccuracy:25},i*3)
  expect(r.gain).toBeNull()
})
