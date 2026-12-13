import {describe,it,expect} from 'vitest';
import {assignSlot,patternAt,suggestedPattern,resolveSchedule} from '../trainingSchedule.js';
import {calendarWeekDays} from '../workoutWeek.js';

const days=['a','b','c','d','e'].map(id=>({id}));
const week='2026-12-07';
const slots=['b','rest','c','d','a','rest','e'];
const rows=[{starts_on:week,slots}];
const options={week,days,rows,today:week,fallback:'a'};

describe('repeating workout calendar',()=>{
 it('starts on the right weekday and repeats across calendar years',()=>{
  expect(resolveSchedule({...options,today:'2027-01-06',week:'2027-01-04'})).toMatchObject({
   slots,next:'c',nextDate:'2027-01-06',restDates:['2027-01-05','2027-01-09']
  });
 });
 it('keeps logged days and prior weeks intact around an edit',()=>{
  const edited=assignSlot(slots,0,'c');
  expect(edited.slice(0,3)).toEqual(['c','rest','b']);
  const revisions=[{starts_on:'2026-12-09',slots:edited},...rows];
  const plan=resolveSchedule({...options,rows:revisions,today:'2026-12-09',statuses:{b:{complete:true}}});
  expect(plan.next).toBe('d');
  expect(plan.slots[0]).toBe('b');
  expect(patternAt(revisions,'2026-12-14',days)[0]).toBe('c');
  expect(patternAt(revisions,'2026-12-01',days)).toBeUndefined();
 });
 it('respects a later Monday without shifting the current week',()=>{
  const revisions=[{starts_on:'2026-12-14',slots:assignSlot(slots,0,'a')},...rows];
  expect(resolveSchedule({...options,rows:revisions}).next).toBe('b');
  expect(patternAt(revisions,'2026-12-14',days)[0]).toBe('a');
 });
 it('keeps rest dates subordinate to real activity, including pending sessions',()=>{
  const plan=resolveSchedule({...options,marked:[week]});
  expect(plan.next).toBe('c');
  const calendar=calendarWeekDays({week,today:week,trainingDates:[week],pendingDates:['2026-12-08'],restDates:plan.restDates});
  expect(calendar.slice(0,2).map(d=>d.status)).toEqual(['workout','in_progress']);
 });
 it('keeps the existing next workout when unscheduled and ignores stale ids',()=>{
  expect(resolveSchedule({...options,rows:[]}).next).toBe('a');
  expect(patternAt(rows,week,days.filter(d=>d.id!=='b'))[0]).toBe('');
  expect(resolveSchedule({...options,rows:[],statuses:{a:{complete:true}}}).next).toBeNull();
 });
 it('does not send someone to an unscheduled workout on a rest day',()=>{
  const rest=[{starts_on:week,slots:Array(7).fill('rest')}];
  expect(resolveSchedule({...options,rows:rest})).toMatchObject({next:null,resting:true});
 });
 it('fills spare days with rest, avoids one-off rest and permits flexible dates',()=>{
  const suggestion=suggestedPattern(days,week,[week]);
  expect(suggestion[0]).toBe('rest');
  expect(suggestion.filter(slot=>slot!=='rest')).toEqual(days.map(d=>d.id));
  expect(assignSlot(slots,4,'')[4]).toBe('');
  expect(assignSlot(slots,6,'rest').filter(slot=>slot==='rest')).toHaveLength(3);
 });
});
