import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { isFilled } from '@core/ui/page.testkit';
import { CYCLE, LAUNCH_RANGE } from '../model';
import { VOLCANO_IDS } from '../ids';
import { createVolcanoStore } from '../state';
import type { VolcanoStoreState } from '../state';
import { mountGauge } from './mountGauge';
import { VOLCANO_READOUTS } from './readouts';
import { initTestLocale } from './testing';

const DIGIT = /\d/g;

describe('the gauge', () => {
  beforeAll(() => initTestLocale());
  afterEach(() => document.body.replaceChildren());

  it('has room from the start for every text that can come', () => {
    const store = createVolcanoStore();
    const unmount = mountGauge(document.body, store);
    const room = new Set(
      [...document.querySelectorAll('.gauge-tilt__room > *')].map(({ textContent }) => textContent),
    );
    const state = store.getState();
    const live = { ...state, launchMs: null, volcano: 'kilauea' as const };
    const moments: VolcanoStoreState[] = [];
    for (let phase = 0; phase <= CYCLE; phase += 0.25) moments.push({ ...live, phase });
    VOLCANO_IDS.forEach((volcano) => moments.push({ ...live, volcano }));
    moments.push({ ...live, launchMs: LAUNCH_RANGE.min }, { ...live, launchMs: LAUNCH_RANGE.max });
    const widest = Math.max(...[...room].map((text) => text?.length ?? 0));
    VOLCANO_READOUTS.forEach(({ id, value }) =>
      moments.map(value).forEach((text) => {
        expect(isFilled(text), id).toBe(true);
        expect(text.replace(DIGIT, '0').length, text).toBeLessThanOrEqual(widest);
      }),
    );
    unmount();
    expect(document.body.childElementCount).toBe(0);
  });

  it('shows the tilt of the moment', () => {
    const store = createVolcanoStore();
    const unmount = mountGauge(document.body, store);
    const shown = () => document.querySelector('.gauge-tilt__value > :first-child')?.textContent;
    store.getState().setPhase(48);
    expect(shown()).toBe('+31 µrad');
    store.getState().setPhase(88);
    expect(shown()).toBe('−2 µrad');
    unmount();
  });
});
