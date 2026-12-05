import {describe,it,expect} from 'vitest';
import {readFileSync,readdirSync} from 'node:fs';
import foods from '../../../../supabase/functions/_shared/nutrition/foods.json';

describe('basic food catalogue',()=>{
 it('contains source-labelled raw and cooked vegetables with matching database seed values',()=>{
  const migrations=new URL('../../../../supabase/migrations/',import.meta.url);
  const files=readdirSync(migrations).filter(name=>name.endsWith('_basic_vegetables.sql'));
  expect(files).toHaveLength(1);
  const seed=readFileSync(new URL(files[0],migrations),'utf8');
  const expected=[['170438',87],['170026',77],['170441',100],['170394',35]];
  for(const [id,kcal] of expected){
   const matches=foods.filter(food=>food.id===id);
   expect(matches).toHaveLength(1);
   expect(matches[0].kcal).toBe(kcal);
   expect(matches[0].source_url).toContain(`/food-details/${id}/`);
   expect(seed).toContain(`'${id}'`);
   expect(seed).toContain(`"id":"${id}"`);
  }
 });
});
