import {describe, expect, it} from 'vitest';
import {readFileSync} from 'node:fs';
import foods from '../../../../supabase/functions/_shared/nutrition/foods.json';
import sugar from '../usdaSugarPer100g.json';
import {foodCategory, searchFoods} from '../foodSearch';

describe('common grocery foods', () => {
  it('offers distinct, source-labelled beetroot preparations with USDA values', () => {
    const raw = foods.find(food => food.id === '169145');
    const boiled = foods.find(food => food.id === '169146');
    expect(raw.name).toMatch(/beetroot.*raw/i);
    expect(boiled.name).toMatch(/beetroot.*boiled/i);
    expect(raw.kcal).toBe(43);
    expect(boiled.kcal).toBe(44);
    expect(raw.source_url).toContain('/food-details/169145/');
    expect(boiled.source_url).toContain('/food-details/169146/');
    expect(searchFoods(foods, 'cooked beetroot').map(food => food.id)).toContain('169146');
    expect(sugar['169145']).toBeGreaterThan(0);
  });

  it('keeps database seed data, categories and dietary labels consistent', () => {
    const sql = readFileSync(new URL('../../../../supabase/migrations/20261205162915_common_grocery_foods.sql', import.meta.url), 'utf8');
    const rows = [...sql.matchAll(/\('(\d+)', '((?:[^']|'')*)'::jsonb\)/g)];
    expect(rows.length).toBeGreaterThanOrEqual(60);
    for (const [, id, payload] of rows) {
      const food = foods.find(item => item.id === id);
      expect(food).toEqual(JSON.parse(payload.replace(/''/g, "'")));
      expect(food.source_url).toContain(`/food-details/${id}/`);
      expect(food.portion_grams).toBe(100);
      expect([food.kcal, food.protein, food.carbs, food.fat].every(Number.isFinite)).toBe(true);
    }
    const sardine = foods.find(food => food.id === '175139');
    expect(foodCategory(sardine)).toBe('meat_fish');
    expect(sardine.allergens).toContain('fish');
    expect(sardine.vegetarian).toBe(false);
  });
});
