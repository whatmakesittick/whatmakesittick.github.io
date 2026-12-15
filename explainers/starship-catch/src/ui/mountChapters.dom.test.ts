import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { mountActions } from '@core/ui/actions';
import { MOMENTS } from '../model';
import { createStarshipCatchStore } from '../state';
import type { StarshipCatchStore } from '../state';
import { CHAPTER_ACTIONS } from './actions';
import { fallBraking } from './mountChapters';
import { CHAPTER_MARKUP, initTestLocale, isFilled } from './testing';
import { mountStarshipCatchUi } from '.';

const READOUT_IDS = [
  'fallHeight',
  'fallSpeed',
  'fallBraking',
  'burnThrust',
  'burnRatio',
  'loadEach',
  'loadForce',
  'loadWhales',
];

function readout(id: string): string | null | undefined {
  return document.querySelector(`[data-readout="${id}"]`)?.textContent;
}

function click(action: string, value: string): void {
  document.querySelector<HTMLElement>(`[data-action="${action}"][data-value="${value}"]`)?.click();
}

describe('starship catch chapter widgets', () => {
  let store: StarshipCatchStore;
  let unmount = () => {};
  beforeAll(() => initTestLocale());
  afterEach(() => {
    unmount();
    document.body.replaceChildren();
  });

  function mount(phase = 10) {
    document.body.innerHTML = CHAPTER_MARKUP;
    store = createStarshipCatchStore({ phase });
    unmount = mountStarshipCatchUi(document, store);
    mountActions(document, store, CHAPTER_ACTIONS);
  }

  it('fills every live readout', () => {
    mount();
    READOUT_IDS.forEach((id) => expect(isFilled(readout(id))).toBe(true));
  });

  it('follows the fall and brakes only on the air', () => {
    mount(0);
    const start = readout('fallHeight');
    store.getState().setPhase(20);
    expect(readout('fallHeight')).not.toBe(start);
    expect(fallBraking(20)).toBeGreaterThan(1);
    expect(fallBraking(MOMENTS.relight + 1)).toBe(0);
  });

  it('updates the burn readouts from the engine chips', () => {
    mount();
    expect(readout('burnThrust')).toBe('31.9 MN');
    click('engines', '3');
    expect(readout('burnThrust')).toBe('7.4 MN');
    expect(readout('burnRatio')).toBe('2.2 to 3.8 times its weight');
  });

  it('turns the catch mass into the load on each point', () => {
    mount();
    expect(readout('loadEach')).toBe('135 t');
    const slider = document.querySelector<HTMLInputElement>('[data-control="catchMass"]');
    if (!slider) throw new Error('No catch mass slider');
    slider.value = '200';
    slider.dispatchEvent(new Event('input', { bubbles: true }));
    expect(store.getState().catchMassT).toBe(200);
    expect(readout('loadEach')).toBe('100 t');
    expect(readout('loadForce')).toBe('0.98 MN');
    expect(readout('loadWhales')).toBe('0.7 blue whales');
  });

  it('keeps the scrubber still when the framing chip switches the view', () => {
    mount();
    store.getState().applyPreset('burn');
    store.getState().setPhase(36);
    click('framing', 'bay');
    expect(store.getState()).toMatchObject({ preset: 'burnBay', phase: 36 });
    click('framing', 'plume');
    expect(store.getState()).toMatchObject({ preset: 'burn', phase: 36 });
  });
});
