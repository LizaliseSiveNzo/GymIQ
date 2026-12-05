import React from 'react';
import {describe,it,expect,vi} from 'vitest';
import {renderToStaticMarkup} from 'react-dom/server';
import DiaryNutrientsDialog from '../DiaryNutrientsDialog.jsx';

describe('diary nutrition details',()=>{
 it('shows the nutrients for the logged amount and distinguishes zero from unknown',()=>{
  const html=renderToStaticMarkup(React.createElement(DiaryNutrientsDialog,{data:{name:'Rice bowl',protein:12.45,carbs:30,fat:0,sugar:null},onClose:vi.fn()}));
  expect(html).toContain('Rice bowl');
  for(const label of ['Protein','Carbs','Fat','Sugar'])expect(html).toContain(label);
  expect(html).toContain(`${new Intl.NumberFormat(undefined,{maximumFractionDigits:1}).format(12.45)} g`);expect(html).toContain('30 g');expect(html).toContain('0 g');expect(html).toContain('Not available');
  expect(html).toContain('aria-labelledby="diary-nutrients-title"');expect(html).toContain('Close nutrition details');
 });
});
