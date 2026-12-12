import {describe, expect, it} from 'vitest';
import {matchPhotoFood, matchPhotoProduct, labelCalories} from '../../../../supabase/functions/_shared/mealPhotoMatch.js';
import foods from '../../../../supabase/functions/_shared/nutrition/foods.json';
import products from '../../../../supabase/functions/_shared/nutrition/saFoods.json';

describe('photo food matching', () => {
  it('does not turn ginger biscuits into ginger beer or peanut butter into a burger', () => {
    expect(matchPhotoProduct('Gingerbread biscuits', '', products)).toBeNull();
    expect(matchPhotoProduct('Crunchy peanut butter', '', products)).toBeNull();
    expect(matchPhotoFood('ginger biscuits', foods)).toBeNull();
    expect(matchPhotoFood('crunchy peanut butter', foods)).toBeNull();
  });

  it('matches only a full, unambiguous product name and checks a visible brand', () => {
    expect(matchPhotoProduct('KFC Double Crunch Burger', 'KFC', products)?.name).toBe('KFC Double Crunch Burger');
    expect(matchPhotoProduct('KFC Double Crunch Burger', 'Other brand', products)).toBeNull();
    expect(matchPhotoProduct('Crunch Burger', '', products)).toBeNull();
    expect(matchPhotoProduct('Same', '', [{name:'Same'}, {name:'Same'}])).toBeNull();
  });

  it('matches a whole ingredient name and handles safe aliases without guessing variants', () => {
    expect(matchPhotoFood('chicken breast', foods)?.name).toContain('Chicken breast');
    expect(matchPhotoFood('peanut butter', foods)?.name).toContain('Peanut butter');
    expect(matchPhotoFood('carrots', [{name:'Carrot', id:'carrot'}])?.id).toBe('carrot');
    expect(matchPhotoFood('chicken', [{name:'Chicken breast'}, {name:'Chicken thigh'}])).toBeNull();
    expect(matchPhotoFood('rice', [{name:'Rice · white'}, {name:'Rice · brown'}])).toBeNull();
    expect(matchPhotoFood('cooked chicken breast', foods)?.name).toBe('Chicken breast · cooked');
    expect(matchPhotoFood('boiled potato', foods)?.name).toBe('Potato · boiled');
    expect(matchPhotoFood('raw potato', foods)?.name).toBe('Potato · raw');
    expect(matchPhotoFood('rice', foods)).toBeNull();
    expect(matchPhotoFood('chicken', foods)).toBeNull();
  });

  it('accepts only readable per-100 label energy and converts kJ accurately', () => {
    expect(labelCalories({basis:'100', unit:'g', energy_value:1255.2, energy_unit:'kJ'})).toBe(300);
    expect(labelCalories({basis:'100', unit:'ml', energy_value:410, energy_unit:'kcal'})).toBe(410);
    expect(labelCalories({basis:'100', unit:null, energy_value:200, energy_unit:'kcal'})).toBeNull();
    expect(labelCalories({basis:'serving', unit:'g', energy_value:200, energy_unit:'kcal'})).toBeNull();
    expect(labelCalories({basis:'100', unit:'g', energy_value:null, energy_unit:'kcal'})).toBeNull();
    expect(labelCalories({basis:'100', unit:'g', energy_value:5000, energy_unit:'kcal'})).toBeNull();
  });
});

