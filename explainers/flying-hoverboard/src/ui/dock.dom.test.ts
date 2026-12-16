import { describe, expect, it } from 'vitest';
import { bindViewToggles, createViewToggles } from '@core/ui/viewToggles';
import { VIEW_IDS } from '../ids';
import { createHoverboardStore } from '../state';
import { HOVERBOARD_CHOICES, VIEW_TOGGLES } from './dock';

const [rider, motors] = HOVERBOARD_CHOICES;

describe('dock', () => {
  it('offers the rider on M and the motors on O', () => {
    expect(HOVERBOARD_CHOICES.map(({ id, shortcut }) => [id, shortcut])).toEqual([
      ['rider', 'M'],
      ['motors', 'O'],
    ]);
    expect(rider.options.map((option) => option.labelKey)).toEqual(
      ['60', '75', '100'].map((kg) => `controls.riderOptions.${kg}`),
    );
    expect(motors.options.map((option) => option.labelKey)).toEqual([
      'controls.motorsOptions.all',
      'controls.motorsOptions.oneOut',
    ]);
  });

  it('applies the rider and the motors without moving the playhead', () => {
    const store = createHoverboardStore({ phase: 20 });
    expect(rider.select(store.getState())).toBe('75');
    rider.apply(store.getState(), '100');
    expect(store.getState().riderKg).toBe(100);
    expect(rider.select(store.getState())).toBe('100');
    motors.apply(store.getState(), 'oneOut');
    expect(motors.select(store.getState())).toBe('oneOut');
    expect(store.getState()).toMatchObject({ phase: 20, playing: true });
    expect(() => rider.apply(store.getState(), '80')).toThrow();
  });

  it('has one toggle per view with its own shortcut and icon', () => {
    expect(VIEW_TOGGLES.map(({ view, shortcut }) => [view, shortcut])).toEqual([
      ['airflow', 'A'],
      ['forces', 'F'],
      ['centreOfMass', 'C'],
      ['labels', 'L'],
    ]);
    expect(VIEW_TOGGLES.map((toggle) => toggle.view)).toEqual([...VIEW_IDS]);
    VIEW_TOGGLES.forEach((toggle) => expect(toggle.icon).toContain('<path'));
  });

  it('shows only the labels pressed in the opening chapter', () => {
    const store = createHoverboardStore();
    const group = createViewToggles(VIEW_TOGGLES);
    bindViewToggles(group, store, VIEW_TOGGLES);
    const pressed = (view: string) =>
      group.querySelector(`[data-view="${view}"]`)?.getAttribute('aria-pressed');
    expect(VIEW_IDS.map(pressed)).toEqual(['false', 'false', 'false', 'true']);
  });
});
