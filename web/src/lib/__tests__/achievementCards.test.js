import {describe,it,expect} from 'vitest';
import {achievementCards,cardContent} from '../achievementCards.js';
import {buildExerciseProgress} from '../exerciseProgress.js';

const now=+new Date('2026-01-14T18:00:00');
const row=(day,weight=50,reps=8,extra={})=>({
  id:'set'+day,exercise_id:'lift-1',exercise_name:'Bench press',log_id:'private-'+day,
  completed_at:day+'T12:00:00',weight,reps,...extra,
});
const cards=(...rows)=>achievementCards(buildExerciseProgress(rows),now);
const by=(type,...rows)=>cards(...rows).find(c=>c.type===type);
const base=row('2025-12-31'),best=row('2026-01-13',55);

describe('personal achievement cards',()=>{
  it('only celebrates a first session as a milestone, never a new weight record',()=>{
    expect(cards(base).map(c=>c.type)).toEqual(['Milestone']);
    expect(by('Record',base,row('2026-01-02'))).toBeUndefined();
    expect(by('Record',base,{...base,id:'set2',weight:70})).toBeUndefined();
  });
  it('preserves the day the weight was first achieved, even after matching it',()=>{
    const card=by('Record',row('2026-01-14',55,10),best,base);
    expect(card.day).toBe('2026-01-13');
    expect(card.detail).toContain('8 reps');
    const safe=JSON.stringify(cardContent(card));
    expect(safe).not.toMatch(/kg|private-|lift-1|55|50/);
    expect(cardContent(card,true).caption).toContain('55 kg');
    expect(cardContent(card).caption).not.toContain('kg');
  });
  it('compares best reps across a year boundary only at a shared load',()=>{
    const latest=row('2026-01-12',50,11);
    expect(by('Month',base,best)).toBeUndefined();
    const gain=by('Month',base,latest,best,row('2025-12-15',50,10));
    expect(gain.title).toBe('+1 rep');
    expect(gain.detail).toContain('10 → 11');
    expect(cardContent(gain).caption).not.toContain('kg');
    expect(cardContent(gain,true).detail).toContain('50 kg');
  });
  it('ignores future, cancelled, excluded and warmup sets',()=>{
    expect(cards({...base,cancelled_at:'date'},{...best,excluded:true},row('2026-01-16'),
      row('2026-01-12',20,7,{set_type:'warmup'}),row('2026-01-14',50,0))).toEqual([]);
  });
  it('avoids assistance, split sides and uncatalogued lifts for comparisons',()=>{
    for(const change of [{exercise_id:null},{exercise_name:'Assisted dips'},{reps_left:10}]){
      expect(by('Record',{...base,...change},{...best,...change})).toBeUndefined();
    }
  });
  it('counts unique sessions and sets with Monday boundaries',()=>{
    const items=cards(best,best,{...best,id:'second'},row('2026-01-11'));
    const weeks=items.filter(c=>c.type==='Week');
    expect(weeks.map(c=>c.title)).toEqual(['1 workout','1 workout']);
    expect(weeks[0].name).toBe('2 working sets');
    expect(weeks[1].previous).toBe(true);
  });
  it('counts consecutive weeks and does not bridge gaps',()=>{
    expect(by('Streak',base,best)).toBeUndefined();
    const rows=[base,row('2026-01-02'),row('2026-01-07'),row('2026-01-08'),best];
    expect(by('Streak',...rows).title).toBe('3 weeks');
    expect(by('Milestone',...rows).title).toBe('5 workouts');
  });
});

it('keeps private workout details off both versions of a shared card',()=>{
  const record=by('Record',base,{...best,notes:'private-note',client_id:'private-account'});
  for(const weight of [true,false]){
    const content=cardContent(record,weight);
    expect(Object.keys(content).sort()).toEqual(['caption','date','detail','label','name','scene','title']);
    expect(JSON.stringify(content)).not.toMatch(/private-|lift-1/);
    expect(content.caption.endsWith('https://www.gym-iq.co.za')).toBe(true);
  }
});
