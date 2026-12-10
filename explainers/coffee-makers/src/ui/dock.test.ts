import { describe, expect, it } from 'vitest';
import { createCoffeeStore } from '../state';
import { MACHINE_CHOICES, VIEW_TOGGLES } from './dock';

describe('dock', () => {
  it('offers one machine choice with the three machines', () => {
    expect(MACHINE_CHOICES.map((choice) => choice.id)).toEqual(['machine']);
    expect(MACHINE_CHOICES[0].options.map((option) => option.value)).toEqual([
      'moka',
      'drip',
      'espresso',
    ]);
  });

  it('applies and selects the chosen machine', () => {
    const store = createCoffeeStore();
    MACHINE_CHOICES[0].apply(store.getState(), 'espresso');
    expect(MACHINE_CHOICES[0].select(store.getState())).toBe('espresso');
  });

  it('toggles the cutaway on C and the labels on L', () => {
    expect(VIEW_TOGGLES.map(({ view, shortcut }) => [view, shortcut])).toEqual([
      ['cutaway', 'C'],
      ['labels', 'L'],
    ]);
  });
});
