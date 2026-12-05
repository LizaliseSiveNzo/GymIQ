import React from 'react';
import {describe,it,expect} from 'vitest';
import {renderToStaticMarkup} from 'react-dom/server';
import {TrainingCalendar} from '../WorkoutTab.jsx';

describe('training calendar labels',()=>{
 it('describes inferred past days without claiming they were definitely rest days',()=>{
  const days=[{date:'2026-12-01',status:'workout'},{date:'2026-12-02',status:'rest_or_missed'},{date:'2026-12-03',status:'planned_rest'},{date:'2026-12-04',status:'today'},{date:'2026-12-05',status:'upcoming'}];
  const html=renderToStaticMarkup(React.createElement(TrainingCalendar,{days,today:'2026-12-04'}));
  expect(html).toContain('Rest / missed · no workout logged');
  expect(html).toContain('Workout completed');
  expect(html).toContain('Rest marked');
  expect(html).toContain('Upcoming');
 });
});
