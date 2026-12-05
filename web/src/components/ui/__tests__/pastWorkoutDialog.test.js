import React from 'react';
import {describe,it,expect,vi} from 'vitest';
import {renderToStaticMarkup} from 'react-dom/server';
import PastWorkoutDialog from '../PastWorkoutDialog.jsx';

describe('past workout entry',()=>{
 it('shows the date, asks for the activity and does not pretend sets are recorded',()=>{
  const html=renderToStaticMarkup(React.createElement(PastWorkoutDialog,{day:'2026-12-04',onClose:vi.fn(),onSaved:vi.fn()}));
  expect(html).toContain('2026-12-04');expect(html).toContain('What did you do?');
  expect(html).toContain('won’t add sets, weights or exercise records');
 });
});
