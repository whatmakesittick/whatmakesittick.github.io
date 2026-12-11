import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { MACHINE_IDS } from '../ids';
import { createCoffeeStore } from '../state';
import type { CoffeeStore } from '../state';
import { mountPressureChart } from './pressureChart';
import { initTestLocale } from './testing';

const LATE = 600;

function attribute(selector: string, name: string): string | null | undefined {
  return document.querySelector(selector)?.getAttribute(name);
}

describe('pressure chart', () => {
  let store: CoffeeStore;
  let dispose: () => void;

  beforeAll(() => initTestLocale());

  beforeEach(() => {
    document.body.innerHTML = '<div class="gauge"></div>';
    store = createCoffeeStore({ playing: false });
    dispose = mountPressureChart(
      document.querySelector<HTMLElement>('.gauge') as HTMLElement,
      store,
    );
  });

  afterEach(() => dispose());

  it('draws one curve and one dot per machine', () => {
    const curves = [...document.querySelectorAll('.coffee-chart__curve')];
    const dots = [...document.querySelectorAll('.coffee-chart__dot')];
    expect(curves.map((node) => node.getAttribute('data-machine'))).toEqual([...MACHINE_IDS]);
    expect(dots.map((node) => node.getAttribute('data-machine'))).toEqual([...MACHINE_IDS]);
  });

  it('marks the curve and dot of the chosen machine', () => {
    store.getState().setMachine('drip');
    const chosen = document.querySelectorAll('.coffee-chart__curve--chosen');
    expect(chosen).toHaveLength(1);
    expect(chosen[0].getAttribute('data-machine')).toBe('drip');
    expect(document.querySelector('.coffee-chart__dot--chosen')?.getAttribute('data-machine')).toBe(
      'drip',
    );
    store.getState().setMachine('espresso');
    expect(
      document.querySelector('.coffee-chart__curve--chosen')?.getAttribute('data-machine'),
    ).toBe('espresso');
  });

  it('moves the dot with the phase', () => {
    const dot = '.coffee-chart__dot[data-machine="espresso"]';
    store.getState().setPhase(0);
    const before = attribute(dot, 'cx');
    store.getState().setPhase(LATE);
    expect(attribute(dot, 'cx')).not.toBe(before);
  });

  it('describes the three pressures in the label', () => {
    store.getState().setPhase(LATE);
    const label = attribute('.coffee-chart', 'aria-label') ?? '';
    expect(label).toMatch(/moka pot \d+\.\d bar/);
    expect(label).toMatch(/drip machine 0\.0 bar/);
    expect(label).toMatch(/espresso machine \d+\.\d bar/);
    expect(attribute('.coffee-chart', 'role')).toBe('img');
  });

  it('keeps the label still while playing and refreshes it on pause, machine change and scrub', () => {
    const label = () => attribute('.coffee-chart', 'aria-label');
    store.getState().setPhase(0);
    store.getState().play();
    const before = label();
    store.getState().setPhase(LATE);
    expect(label()).toBe(before);
    store.getState().pause();
    expect(label()).not.toBe(before);
    const paused = label();
    store.getState().setPhase(0);
    expect(label()).not.toBe(paused);
    store.getState().play();
    const playing = label();
    store.getState().setPhase(LATE);
    store.getState().setMachine('drip');
    expect(label()).not.toBe(playing);
  });

  it('removes itself on dispose', () => {
    dispose();
    expect(document.querySelector('[data-coffee-chart]')).toBeNull();
  });
});
