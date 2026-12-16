import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { t } from '@core/i18n';
import { BOOSTER_ENGINE_SETS, LIT_THROTTLE, MOMENTS, runAt } from '../model';
import { createStarshipCatchStore } from '../state';
import { ENGINE_SPOTS, mountEngineMap } from './engineMap';
import { TEST_LOCALE, initTestLocale } from './testing';

const { gauge: gaugeText } = TEST_LOCALE;
const SETTLED_S = 1;
const DRAWN_GROUP = 'g[data-vehicle]:not([display="none"])';

function drawnVehicles(gauge: HTMLElement): (string | null)[] {
  return [...gauge.querySelectorAll(DRAWN_GROUP)].map((group) =>
    group.getAttribute('data-vehicle'),
  );
}

function litBells(gauge: HTMLElement): number[] {
  const shown = gauge.querySelector(DRAWN_GROUP);
  return [...(shown?.children ?? [])].flatMap((bell, index) =>
    Number(bell.getAttribute('fill-opacity')) >= LIT_THROTTLE ? [index] : [],
  );
}

function modelLit(phase: number): number[] {
  return runAt(phase).vehicle.throttles.flatMap((throttle, index) =>
    throttle >= LIT_THROTTLE ? [index] : [],
  );
}

describe('engine map', () => {
  let unmount = () => {};
  beforeAll(() => initTestLocale());
  afterEach(() => {
    unmount();
    document.body.replaceChildren();
  });

  function mount(phase: number) {
    const store = createStarshipCatchStore({ phase });
    const gauge = document.createElement('div');
    document.body.append(gauge);
    unmount = mountEngineMap(gauge, store);
    return { store, gauge };
  }

  it('draws 33 bells for the booster with the opposite pair kept for five', () => {
    expect(ENGINE_SPOTS.booster).toHaveLength(33);
    expect(ENGINE_SPOTS.ship).toHaveLength(3);
    const [, , , third, , , , , eighth] = ENGINE_SPOTS.booster;
    expect(third.x + eighth.x).toBeCloseTo(100, 1);
    expect(third.y + eighth.y).toBeCloseTo(100, 1);
  });

  it('draws only the bells of the vehicle in flight', () => {
    const { store, gauge } = mount(0);
    expect(drawnVehicles(gauge)).toEqual(['booster']);
    store.getState().setPhase(MOMENTS.flipStart);
    expect(drawnVehicles(gauge)).toEqual(['ship']);
  });

  it('lights exactly the engines the model lights', () => {
    const { store, gauge } = mount(0);
    const phases = [
      0,
      MOMENTS.relight + SETTLED_S,
      MOMENTS.fiveEngines + SETTLED_S,
      MOMENTS.threeEngines + SETTLED_S,
      MOMENTS.caught + SETTLED_S,
      MOMENTS.flipStart,
      MOMENTS.twoEngines + SETTLED_S,
      MOMENTS.shipCaught - 0.5,
    ];
    phases.forEach((phase) => {
      store.getState().setPhase(phase);
      expect(litBells(gauge)).toEqual(modelLit(phase));
    });
    store.getState().setPhase(MOMENTS.fiveEngines + SETTLED_S);
    expect(litBells(gauge)).toEqual([...BOOSTER_ENGINE_SETS.five]);
  });

  it('names the vehicle and the lit count', () => {
    const { store, gauge } = mount(MOMENTS.threeEngines + SETTLED_S);
    expect(gauge.querySelector('svg')?.getAttribute('aria-label')).toBe(
      t('gauge.engineMapLabel', { count: '3', total: '33' }),
    );
    expect(gauge.textContent).toContain(gaugeText.engineMap);
    store.getState().setPhase(MOMENTS.flipStart);
    expect(gauge.textContent).toContain(gaugeText.shipEngineMap);
    expect(gauge.querySelector('svg')?.getAttribute('aria-label')).toBe(
      t('gauge.shipEngineMapLabel', { count: '3', total: '3' }),
    );
  });

  it('removes itself on unmount', () => {
    const { gauge } = mount(0);
    unmount();
    expect(gauge.querySelector('[data-engine-map]')).toBeNull();
  });
});
