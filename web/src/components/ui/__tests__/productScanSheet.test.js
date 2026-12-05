import {describe,it,expect} from 'vitest';
import {productMacroPerPortion} from '../ProductScanSheet.jsx';

describe('product label nutrients',()=>{
 it('scales label values to the amount consumed without treating unknown as zero',()=>{
  expect(productMacroPerPortion('12.5',200)).toBe(25);
  expect(productMacroPerPortion('0',150)).toBe(0);
  expect(productMacroPerPortion('',150)).toBeNull();
  expect(productMacroPerPortion(null,150)).toBeNull();
 });
 it('rejects invalid label values and amounts',()=>{
  expect(productMacroPerPortion('101',100)).toBeNull();
  expect(productMacroPerPortion('-1',100)).toBeNull();
  expect(productMacroPerPortion('x',100)).toBeNull();
  expect(productMacroPerPortion('12',0)).toBeNull();
 });
});
