import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom/server';
import { buildExerciseProgress } from '../../../lib/exerciseProgress.js';
import SessionRecords, { RecordPanel } from '../SessionRecords.jsx';
import ExerciseProgressList from '../ExerciseProgressList.jsx';

vi.mock('../ExerciseInsight.jsx', () => ({
  useInsightCatalog: () => ({ data: {
    muscles: [{id:'chest',name:'Chest'}, {id:'arms',name:'Triceps'}],
    exercises: [
      {id:'press', primary_muscle_id:'chest', secondary_muscle_fraction:{arms:0.5,legs:0}},
      {id:'fly', primary_muscle_id:'chest'},
      {id:'extension', primary_muscle_id:'arms'},
      {id:'squat', primary_muscle_id:'legs'},
    ],
  }}),
}));

const item = {exerciseId:'press', name:'Bench Press'};
const progress = buildExerciseProgress([
  ['press','Bench Press',70], ['fly','Fly',12], ['extension','Extension',25],
  ['squat','Squat',120], [null,'Personal lift',33],
].map(([exercise_id,exercise_name,weight],i) => ({
  id:i, log_id:'past', exercise_id, exercise_name, weight, reps:8, completed_at:'2026-10-01',
})));
const render = (Component, props={}) => renderToStaticMarkup(React.createElement(Component,
  {item,progress,historyStatus:'ready',...props}));

describe('in-workout records', () => {
  it('uses a dialog trigger and keeps history in the workout', () => {
    expect(render(SessionRecords)).toContain('aria-haspopup="dialog"');
    const html=render(RecordPanel);
    expect(html).toContain('70 kg × 8');
    expect(html).toContain('View weight &amp; rep history');
    expect(html).not.toContain('href=');
  });
  it('keeps related primary and secondary muscle records separate and excludes unrelated exercises', () => {
    const [active,related]=render(RecordPanel).split('Records for the same muscles');
    expect(active).toContain('Chest · Triceps');
    expect(active).not.toContain('Fly');
    expect(related).toContain('Fly');
    expect(related).toContain('Extension');
    expect(related).not.toMatch(/Bench Press|Squat|Personal lift/);
  });
  it('matches custom exercises by normalized name only', () => {
    const html=render(RecordPanel,{item:{name:'PERSONAL LIFT'}});
    expect(html).toContain('33 kg × 8');
    expect(html).not.toContain('Records for the same muscles');
  });
  it('does not borrow bests from another exercise with the same name', () => {
    const html=render(RecordPanel,{item:{name:'Bench Press',exerciseId:'custom'}});
    expect(html).toContain('No records yet');
    expect(html).not.toContain('70 kg');
  });
  it.each(['loading','error'])('never presents partial history as a personal best during %s', historyStatus => {
    const html=render(RecordPanel,{historyStatus});
    expect(html).toContain('Last session');
    expect(html).not.toMatch(/Heaviest set|Most reps|No records yet|Records for the same muscles/);
  });
  it('retains full-page search, links and editing outside the workout', () => {
    const html=renderToStaticMarkup(React.createElement(StaticRouter,{location:"/workout/stats"},
      React.createElement(ExerciseProgressList,{progress,onEdit:vi.fn(),onPreset:vi.fn()})));
    expect(html).toContain('Find an exercise');
    expect(html).toContain('/workout/history/past');
    expect(html).toContain('Edit Bench Press');
    expect(html).toContain('Set next-session target');
  });
});
