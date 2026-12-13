import { describe, it, expect } from 'vitest';
import { normalizeFood, foodCategory, searchFoods, groupFoods } from '../foodSearch.js';

const foods = [
  { id: '1', name: 'Chicken breast · cooked', vegetarian: false },
  { id: '2', name: 'Banana', vegetarian: true },
  { id: '3', name: 'Brown rice · cooked', vegetarian: true },
  { id: '4', name: 'Broccoli · cooked', vegetarian: true },
  { id: '5', name: 'Almonds', vegetarian: true },
  { id: '6', name: 'Orange · raw', vegetarian: true },
];

describe('normalizeFood', () => {
  it('lowercases and strips diacritics', () => {
    expect(normalizeFood('  Café  Éclair ')).toBe('cafe eclair');
  });
});

describe('foodCategory', () => {
  it('classifies by name keywords', () => {
    expect(foodCategory(foods[0])).toBe('meat_fish');
    expect(foodCategory(foods[1])).toBe('fruit');
    expect(foodCategory(foods[2])).toBe('grain');
    expect(foodCategory(foods[3])).toBe('vegetable');
    expect(foodCategory(foods[4])).toBe('nut_seed');
  });
});

describe('searchFoods', () => {
  it('keeps filtered catalogues independent and returns the original records in tie order', () => {
    const raw = { id: '1', name: 'Peas · raw', synonyms: ['green peas'] };
    const cooked = { id: '2', name: 'Peas · cooked', synonyms: ['green peas'] };
    const all = [raw, cooked];
    expect(searchFoods(all, 'green peas', 1)).toEqual([raw]);
    expect(searchFoods([cooked], 'green peas')).toEqual([cooked]);
    expect(searchFoods(all, 'peas')[1]).toBe(cooked);
    expect(searchFoods([{ ...raw, name: 'Lentils', synonyms: [] }], 'peas')).toEqual([]);
  });
  it('ranks exact matches first', () => {
    expect(searchFoods(foods, 'banana')[0].id).toBe('2');
  });
  it('finds by substring', () => {
    expect(searchFoods(foods, 'chick').some((f) => f.id === '1')).toBe(true);
  });
  it('finds by token match across words', () => {
    expect(searchFoods(foods, 'chicken cooked').some((f) => f.id === '1')).toBe(true);
  });
  it('returns empty for no match', () => {
    expect(searchFoods(foods, 'zzzz')).toEqual([]);
  });
  it('puts plain potato, carrot and apple before processed alternatives and recognises plurals', () => {
    const variants=[{id:'chips',name:'Potato chips · salted'},{id:'sweet',name:'Sweet potato · boiled'},{id:'potato',name:'Potato · boiled'},{id:'cake',name:'Carrot cake'},{id:'carrot',name:'Carrot · raw'},{id:'juice',name:'Apple juice'},{id:'apple',name:'Apple · with skin'}];
    expect(searchFoods(variants,'potatoes')[0].id).toBe('potato');
    expect(searchFoods(variants,'carrots')[0].id).toBe('carrot');
    expect(searchFoods(variants,'apples')[0].id).toBe('apple');
  });
  it('keeps processed foods searchable when specifically requested', () => {
    const variants=[{id:'chips',name:'Potato chips · salted'},{id:'potato',name:'Potato · boiled'}];
    expect(searchFoods(variants,'potato chips')[0].id).toBe('chips');
  });
  it('places beef mince first without hiding other kinds or preparations', () => {
    const variants=[{id:'turkey',name:'Turkey mince · raw'},{id:'beef',name:'Beef mince · 10% fat, pan-cooked'}];
    expect(searchFoods(variants,'mince').map(f=>f.id)).toEqual(['beef','turkey']);
    expect(searchFoods(variants,'turkey mince').map(f=>f.id)).toEqual(['turkey']);
  });
  it('recognises familiar South African and international names without inventing substitutes', () => {
    const ingredients=[
      {id:'beet-raw',name:'Beetroot · raw'},
      {id:'beet-cooked',name:'Beetroot · boiled'},
      {id:'aubergine',name:'Aubergine · raw'},
      {id:'courgette',name:'Courgette · cooked'},
      {id:'corn',name:'Sweet corn · boiled'},
      {id:'maize-meal',name:'Maize meal · cooked'},
      {id:'carrot',name:'Carrot · raw'},
    ];
    expect(searchFoods(ingredients,'beets').map(f=>f.id)).toEqual(['beet-raw','beet-cooked']);
    expect(searchFoods(ingredients,'beat root').map(f=>f.id)).toEqual(['beet-raw','beet-cooked']);
    expect(searchFoods(ingredients,'beetroot cooked').map(f=>f.id)).toEqual([]);
    expect(searchFoods(ingredients,'brinjal')[0].id).toBe('aubergine');
    expect(searchFoods(ingredients,'baby marrow')[0].id).toBe('courgette');
    expect(searchFoods(ingredients,'mielies')[0].id).toBe('corn');
    expect(searchFoods(ingredients,'mielie meal').map(f=>f.id)).toEqual(['maize-meal']);
    expect(searchFoods(ingredients,'unlisted vegetable')).toEqual([]);
  });
});

describe('groupFoods', () => {
  it('groups foods into categories', () => {
    const ids = groupFoods(foods).map((g) => g.id);
    expect(ids).toContain('meat_fish');
    expect(ids).toContain('fruit');
    expect(ids).toContain('grain');
  });
});
