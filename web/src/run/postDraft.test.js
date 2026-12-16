import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest'
import {clearPost,photoSource,readPost,rememberPhoto,rememberPost} from './postDraft.js'

const run={date:123456,metres:2150,points:[{x:1,y:2}],projection:{cx:1}}
const settings={height:1080,theme:'photo',crop:{x:.5,y:.6,zoom:1.2},privacy:true,hasPhoto:true}
const data='data:image/jpeg;base64,ZWQ='
const photo={toDataURL:()=>data}
describe('run share editor recovery',()=>{
  let storage
  beforeEach(()=>{
    storage=new Map()
    vi.stubGlobal('sessionStorage',{
      getItem:key=>storage.get(key)??null,
      setItem:(key,value)=>storage.set(key,value),
      removeItem:key=>storage.delete(key)
    })
    rememberPost('runner',run,settings)
    rememberPhoto(photo)
  })
  afterEach(()=>{vi.unstubAllGlobals();vi.useRealTimers()})
  it('restores a square photo and crop without duplicating location data',()=>{
    expect(readPost('runner',run)).toMatchObject(settings)
    expect(photoSource()).toBe(data)
    expect([...storage.values()].join('')).not.toMatch(/points|projection/)
    clearPost()
    expect(storage.size).toBe(0)
  })
  it.each([['another',run],['runner',null],['runner',{...run,date:123457}],['runner',{...run,metres:2151}]])(
    'does not restore a photo against a different account or activity', (user,last)=>{
      expect(readPost(user,last)).toBeNull()
      expect(photoSource()).toBeNull()
    })
  it('forgets old drafts on a later visit',()=>{
    vi.useFakeTimers()
    vi.setSystemTime(Date.now()+31*60000)
    expect(readPost('runner',run)).toBeNull()
    expect(storage.size).toBe(0)
  })
  it('does not bring back a replaced image when saving the next photo fails',()=>{
    rememberPhoto({toDataURL:()=>{throw Error('unavailable')}})
    expect(photoSource()).toBeNull()
    expect(readPost('runner',run)?.height).toBe(1080)
  })
  it('leaves the live editor usable when tab storage is unavailable',()=>{
    vi.stubGlobal('sessionStorage',null)
    expect(()=>{rememberPhoto(photo);rememberPost('runner',run,settings);clearPost()}).not.toThrow()
    expect(readPost('runner',run)).toBeNull()
    expect(photoSource()).toBeNull()
  })
})
