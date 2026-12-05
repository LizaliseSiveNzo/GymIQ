import {describe,it,expect,vi} from 'vitest';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import CorrectionForm, {parseCorrectedProductMacros} from '../CorrectionForm.jsx';

const foods=[{id:'rice',name:'Brown rice · cooked',kcal:123,protein:2.7,carbs:25.6,fat:1}];
const props={setCorrecting:vi.fn(),foods,busy:false,onSave:vi.fn(),onCancel:vi.fn()};
describe('food corrections',()=>{
  it('shows existing ingredients, editable portions and an updated estimate',()=>{
    const html=renderToStaticMarkup(createElement(CorrectionForm,{...props,correcting:{name:'Lunch',slot:'lunch',manual:false,items:[{food_id:'rice',grams:200}]}}));
    expect(html).toContain('Brown rice · cooked');
    expect(html).toContain('value="200"');
    expect(html).toContain('Estimated 246 kcal');
    expect(html).toContain('Save correction');
    const revised=renderToStaticMarkup(createElement(CorrectionForm,{...props,correcting:{name:'Lunch',slot:'lunch',manual:false,items:[{food_id:'rice',grams:150}]}}));
    expect(revised).toContain('Estimated 185 kcal');
  });
  it('keeps direct-calorie entries editable without replacing them with ingredients',()=>{
    const html=renderToStaticMarkup(createElement(CorrectionForm,{...props,correcting:{name:'Snack',slot:'snack',manual:true,kcal:240,items:null}}));
    expect(html).toContain('Calories eaten');
    expect(html).toContain('value="240"');
    expect(html).not.toContain('Add ingredient');
  });
  it('shows optional nutrients for product entries and preserves zero versus unknown',()=>{
    const html=renderToStaticMarkup(createElement(CorrectionForm,{...props,correcting:{name:'Product',slot:'snack',manual:true,kcal:240,items:null,product_macros:{protein:0,carbs:20,fat:null}}}));
    expect(html).toContain('calories and nutrients can be corrected separately');
    expect(html).toContain('Protein · g');
    expect(parseCorrectedProductMacros({protein:'0',carbs:'12.5',fat:''})).toEqual({protein:0,carbs:12.5,fat:null});
    expect(()=>parseCorrectedProductMacros({protein:'3001'})).toThrow();
  });
});
