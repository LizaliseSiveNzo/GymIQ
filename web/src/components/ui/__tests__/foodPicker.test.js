import { describe, expect, it, vi } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import FoodPicker, { FoodPickerGroup } from '../FoodPicker.jsx';
import { searchFoods } from '../../../lib/foodSearch.js';

const vegetables = Array.from({ length: 12 }, (_, i) => ({
  id: `veg-${i}`, name: `Vegetable ${i}`, category: 'vegetable',
}));
const group = { id: 'vegetable', label: 'Vegetables', foods: vegetables };
const renderGroup = (expanded) => renderToStaticMarkup(React.createElement(FoodPickerGroup, {
  group, expanded, onToggle: vi.fn(), onPick: vi.fn(),
}));

describe('food picker browsing', () => {
  it('renders a small preview and an accessible expansion control', () => {
    const html = renderGroup(false);
    expect(html).toContain('Vegetable 4');
    expect(html).not.toContain('Vegetable 5');
    expect(html).toContain('Show all 12 Vegetables');
    expect(html).toContain('aria-expanded="false"');
  });

  it('shows every food in an expanded category and allows collapsing it', () => {
    const html = renderGroup(true);
    expect(html).toContain('Vegetable 11');
    expect(html).toContain('Show fewer Vegetables');
    expect(html).toContain('aria-expanded="true"');
  });

  it('keeps foods outside the preview searchable and opens with the preview', () => {
    const html = renderToStaticMarkup(React.createElement(FoodPicker, {
      foods: vegetables, value: '', onChange: vi.fn(), initialOpen: true,
    }));
    expect(html).not.toContain('Vegetable 11');
    expect(searchFoods(vegetables, 'Vegetable 11')[0].id).toBe('veg-11');
  });
});
