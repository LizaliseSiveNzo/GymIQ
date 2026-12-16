import {it,expect} from 'vitest'
import {receivePage} from './device.js'
import {tileWindow} from './map.js'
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
  expect(r.points).toHaveLength(0)
  add(pos(15,5),5)
  add(pos(20,6),6)
  add(pos(25,7),7)
  add(pos(30,8),8)
  add(pos(800,60),60)
  recorder(r)(pos(1000,61),61)
  expect(r.metres).toBeCloseTo(10)
  expect(JSON.stringify(r)).not.toContain('latitude')
})
it('interpolates full and partial splits and crops the track before scaling',()=>{
  const r=blankRun(),add=recorder(r)
  for(let i=0;i<220;i++)add(pos(i*5,i*2),Math.max(0,i*2-2))
  r.seconds=434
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

it('relocks after a long signal gap without adding missing metres',()=>{
  const r={...blankRun(),streets:true},add=recorder(r)
  for(let i=0;i<60;i++)add(pos(i*4,i),i)
  const before=r.metres
  expect(r.projection.cx).toBeCloseTo(.5)
  for(let i=60;i<135;i++)add({...pos(i*4,i),accuracy:95},i)
  expect(add(pos(540,135),135)).toBe(false)
  expect(add(pos(544,136),136)).toBe(false)
  expect(add(pos(548,137),137)).toBe(true)
  expect(r.metres).toBe(before)
  expect(r.points.at(-1).start).toBe(true)
  expect(r.points.at(-1).x).toBeGreaterThan(500)
  expect(r.gaps).toBe(true)
  add(pos(552,138),138)
  expect(r.metres-before).toBeCloseTo(4)
})
it('rejects repeated pages and spike noise without losing a delayed run',()=>{
  const r=blankRun(),add=recorder(r)
  for(let i=0;i<451;i++)add(pos(i*4,i),i)
  const d=r.metres
  expect(d).toBeCloseTo(1792)
  for(let i=0;i<451;i++)expect(add(pos(i*4,i),i)).toBe(false)
  expect(add(pos(4000,451),451)).toBe(false)
  expect(r.metres).toBe(d)
  expect(r.projection).toBeUndefined()
})

it('acknowledges delayed fixes once, marks overflow and supports existing Android installs',()=>{
  const seen=[]
  const receive=fix=>seen.push(fix)
  const batch=[{seq:1},{seq:2}]
  const ack=receivePage(batch,0,receive)
  expect(ack).toBe(2)
  expect(receivePage([...batch,{seq:5}],ack,receive)).toBe(5)
  expect(seen).toEqual([...batch,{seq:5,missing:true}])
  expect(receivePage([pos(0,0)],0,receive)).toBe(0)
  expect(seen).toHaveLength(4)
})

it('only maps an opted-in run and never a legacy drawing',()=>{
  const run=blankRun()
  expect(tileWindow(run)).toBe('')
  const add=recorder(run)
  for(let i=0;i<5;i++)add(pos(i*4,i),i)
  expect(tileWindow(run)).toBe('')
  const mapped={...blankRun(),streets:true}
  const record=recorder(mapped)
  for(let i=0;i<5;i++)record(pos(i*4,i),i)
  expect(tileWindow(mapped)).toBe('14/8192/8192')
})
