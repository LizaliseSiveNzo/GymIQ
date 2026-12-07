import {afterEach,describe,expect,it,vi} from 'vitest';
const h=vi.hoisted(()=>({effects:[]}));
vi.mock('react',()=>({useRef:value=>({current:value}),useEffect:fn=>h.effects.push(fn)}));
import useDismissibleMenu from '../useDismissibleMenu.js';

describe('shared menu behavior',()=>{
 afterEach(()=>{vi.unstubAllGlobals();h.effects=[];});
 it('closes on outside pointer, Escape and focus leaving, and restores focus for Escape',()=>{
  const doc=new EventTarget();vi.stubGlobal('document',doc);
  const menu=useDismissibleMenu(),focus=vi.fn(),inside={};
  const details={open:true,contains:target=>target===inside,querySelector:()=>({focus})};menu.details.current=details;
  const cleanup=h.effects[0]();
  const pointer=new Event('pointerdown');Object.defineProperty(pointer,'target',{value:{}});doc.dispatchEvent(pointer);expect(details.open).toBe(false);
  details.open=true;const escape=new Event('keydown',{cancelable:true});Object.defineProperty(escape,'key',{value:'Escape'});doc.dispatchEvent(escape);
  expect(details.open).toBe(false);expect(focus).toHaveBeenCalledOnce();expect(escape.defaultPrevented).toBe(true);
  details.open=true;menu.onBlur({currentTarget:details,relatedTarget:inside});expect(details.open).toBe(true);
  menu.onBlur({currentTarget:details,relatedTarget:null});expect(details.open).toBe(false);
  details.open=true;menu.close();expect(details.open).toBe(false);cleanup();
 });
});
