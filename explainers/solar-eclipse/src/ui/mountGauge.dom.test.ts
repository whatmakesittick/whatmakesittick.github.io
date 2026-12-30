import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { isFilled } from '@core/ui/page.testkit';
import { CITY_IDS, EVENT_IDS } from '../ids';
import { createEclipseStore } from '../state';
import { gaugeClock } from './clockText';
import { mountGauge } from './mountGauge';
import { ECLIPSE_READOUTS } from './readouts';
import { initTestLocale } from './testing';

const longest = (texts: readonly string[]) => Math.max(...texts.map((text) => text.length));

describe('the gauge', () => {
  beforeAll(() => initTestLocale());
  afterEach(() => document.body.replaceChildren());

  it('has room for every text from the start', () => {
    const store = createEclipseStore();
    const unmount = mountGauge(document.body, store);
    const room = [...document.querySelectorAll('.gauge-sun__room > *')].map(
      ({ textContent }) => textContent ?? '',
    );
    room.forEach((text) => expect(isFilled(text), text).toBe(true));
    const shown = EVENT_IDS.flatMap((event) =>
      CITY_IDS.flatMap((place) =>
        [2, 30, 50, 98].flatMap((phase) =>
          (['space', 'sun'] as const).map((sight) =>
            gaugeClock({ ...store.getState(), event, place, phase, sight }),
          ),
        ),
      ),
    );
    expect(longest(shown)).toBeLessThanOrEqual(longest(room));
    unmount();
    expect(document.body.childElementCount).toBe(0);
  });

  it('has a meter from nothing to the whole Sun', () => {
    const store = createEclipseStore();
    const meter = ECLIPSE_READOUTS.find(({ id }) => id === 'covered')?.meter;
    store.getState().setSight('ground');
    const shares = [0, 20, 41, 50, 100].map((unit) => {
      store.getState().setPhase(unit);
      return meter?.share(store.getState()) ?? -1;
    });
    expect(shares[0]).toBe(0);
    expect(shares[3]).toBe(1);
    shares.forEach((share) => expect(share).toBeLessThanOrEqual(1));
  });
});
