import React from 'react';
import {describe,it,expect,vi} from 'vitest';
import {renderToStaticMarkup} from 'react-dom/server';
import AddFoodSheet,{ADD_FOOD_CAMERA_CHOICES} from '../AddFoodSheet.jsx';

describe('add food choices',()=>{
 it('offers the four food entry routes in a labelled dialog',()=>{
  const html=renderToStaticMarkup(React.createElement(AddFoodSheet,{day:'2026-12-04',onClose:vi.fn(),onSearch:vi.fn(),onRecent:vi.fn(),onCamera:vi.fn(),onVoice:vi.fn()}));
  expect(html).toContain('aria-labelledby="add-food-title"');
  for(const option of ['Search food','Recent &amp; saved','Camera','Voice'])expect(html).toContain(option);
  expect(html).toContain('aria-label="Close"');
  expect(html).toContain('Logging for 2026-12-04');
 });
 it('keeps camera and gallery as separate direct photo choices',()=>{
  expect(ADD_FOOD_CAMERA_CHOICES.map(option=>option.key)).toEqual(['camera','gallery']);
  expect(ADD_FOOD_CAMERA_CHOICES.map(option=>option.title)).toEqual(['Take photo','Choose photos']);
 });
});
