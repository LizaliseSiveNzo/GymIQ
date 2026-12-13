import {afterEach, describe, expect, it, vi} from 'vitest';
import {readSaved, toggleSaved, validStory, writeSaved} from '../insightSaved.js';

const story = {id:'abc-123',topic:'nutrition',title:'Example',source_url:'https://www.nature.com/example'};
const card = {kind:'story',id:story.id,story};
afterEach(()=>vi.unstubAllGlobals());

describe('Insight bookmarks',()=>{
  it('stores only guide references and keeps a story after it rotates out',()=>{
    const exercise = {kind:'exercise',id:story.id,exercise:{name:'Example'}};
    const list = toggleSaved(toggleSaved([],exercise),card);
    expect(list).toEqual([card,{kind:'exercise',id:story.id}]);
    expect(toggleSaved(list,exercise)).toEqual([card]);
  });
  it('isolates accounts and honours session-only devices',()=>{
    const values = new Map();
    vi.stubGlobal('localStorage',{getItem:()=> 'false'});
    vi.stubGlobal('sessionStorage',{getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)});
    expect(writeSaved('one',[card])).toBe(true);
    expect(readSaved('two')).toEqual([]);
    expect(readSaved('one')).toEqual([card]);
  });
  it('ignores malformed data, untrusted links and unexpected image paths',()=>{
    for (const bad of [{source_url:'javascript:alert(1)'},{topic:'../other'},{id:'../test'},{summary:{}}]) {
      expect(validStory({...story,...bad})).toBe(false);
    }
    vi.stubGlobal('localStorage',{getItem:()=>'{',setItem:()=>{throw Error('full')}});
    expect(readSaved('one')).toEqual([]);
    expect(writeSaved('one',[card])).toBe(false);
  });
});
