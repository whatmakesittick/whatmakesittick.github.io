import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { t } from '@core/i18n';
import {
  bindPhaseButtons,
  bindPhaseStatus,
  bindScrubber,
  createPhaseButtons,
} from '@core/ui/scrubber';
import { TEXT_REFRESH_INTERVAL_MS } from '@core/ui/throttle';
import starlink from '..';
import { PHASE_IDS, VIEW_IDS } from '../ids';
import { STARLINK_CHOICES, VIEW_TOGGLES } from './dock';
import { initTestLocale } from './testing';

const { timeline } = starlink;
const [ROUTE] = STARLINK_CHOICES;

function mountDock() {
  const store = starlink.createStore();
  const buttons = createPhaseButtons(timeline);
  const [value, name] = [document.createElement('span'), document.createElement('span')];
  const input = document.createElement('input');
  input.type = 'range';
  bindPhaseButtons(buttons, store, timeline);
  bindPhaseStatus(value, name, store, timeline);
  bindScrubber(input, store, timeline);
  return {
    store,
    buttons,
    scrub: (phase: number) => {
      input.value = String(phase);
      input.dispatchEvent(new Event('input'));
    },
    press: (id: string) => buttons.find(({ dataset }) => dataset.phase === id)?.click(),
    lit: () =>
      buttons.flatMap((button) =>
        button.getAttribute('aria-pressed') === 'true' ? [button.dataset.phase] : [],
      ),
    line: () => {
      vi.advanceTimersByTime(TEXT_REFRESH_INTERVAL_MS + 1);
      return [value.textContent, name.textContent];
    },
  };
}

describe('starlink dock', () => {
  beforeAll(() => initTestLocale());
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
  });
  afterEach(() => vi.useRealTimers());

  it('names the moment of the message and shows the route while the reader drags', () => {
    const { store, scrub, lit, line } = mountDock();
    scrub(26);
    expect(store.getState()).toMatchObject({ phase: 26, trip: true, playing: false });
    expect(lit()).toEqual(['space']);
    expect(line()).toEqual([t('units.ms', { value: '12.9' }), t('timeline.phase.space')]);
  });

  it('keeps the six chips in the other runs and comes back to the message with them', () => {
    const { store, buttons, press, lit, line } = mountDock();
    expect(buttons.map(({ dataset }) => dataset.phase)).toEqual([...PHASE_IDS]);
    store.getState().applyPreset('life');
    store.getState().setPhase(50);
    expect(lit()).toEqual([]);
    expect(line()).toEqual([t('units.age.dodge'), t('timeline.phase.dodge')]);
    press('london');
    expect(lit()).toEqual(['london']);
    expect(line()).toEqual([t('units.ms', { value: '20.6' }), t('timeline.phase.london')]);
    store.getState().setRace('long');
    store.getState().setPhase(50);
    expect(lit()).toEqual([]);
    expect(line()[1]).toBe(t('timeline.phase.race'));
    press('down');
    expect(store.getState()).toMatchObject({ race: null, trip: true, phase: 33.5 });
  });

  it('changes the milliseconds at the same place with the route', () => {
    const { store, line } = mountDock();
    store.getState().setPhase(41);
    expect(line()[0]).toBe(t('units.ms', { value: '20.6' }));
    store.setState({ route: 'near' });
    expect(line()[0]).toBe(t('units.ms', { value: '13.5' }));
  });

  it('switches the route', () => {
    const { store } = mountDock();
    ROUTE.options.forEach(({ value }) => {
      ROUTE.apply(store.getState(), value);
      expect(ROUTE.select(store.getState())).toBe(value);
    });
    expect(() => ROUTE.apply(store.getState(), 'moon')).toThrow();
  });

  it('gives every view a toggle with a key of its own', () => {
    expect(VIEW_TOGGLES.map(({ view }) => view)).toEqual([...VIEW_IDS]);
    const keys = [...VIEW_TOGGLES, ...STARLINK_CHOICES].map(({ shortcut }) => shortcut);
    expect(new Set(keys).size).toBe(keys.length);
  });
});
