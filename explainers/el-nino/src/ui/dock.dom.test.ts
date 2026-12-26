import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { t } from '@core/i18n';
import {
  bindPhaseButtons,
  bindPhaseStatus,
  bindScrubber,
  createPhaseButtons,
} from '@core/ui/scrubber';
import { TEXT_REFRESH_INTERVAL_MS } from '@core/ui/throttle';
import elNino from '..';
import { VIEW_IDS } from '../ids';
import { EL_NINO_CHOICES, VIEW_TOGGLES } from './dock';
import { initTestLocale } from './testing';

const { timeline } = elNino;
const [YEAR] = EL_NINO_CHOICES;

function mountDock() {
  const store = elNino.createStore();
  const buttons = createPhaseButtons(timeline);
  const [value, name] = [document.createElement('span'), document.createElement('span')];
  const input = document.createElement('input');
  input.type = 'range';
  bindPhaseButtons(buttons, store, timeline);
  bindPhaseStatus(value, name, store, timeline);
  bindScrubber(input, store, timeline);
  return {
    store,
    scrub: (month: number) => {
      input.value = String(month);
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

describe('el nino dock', () => {
  beforeAll(() => initTestLocale());
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
  });
  afterEach(() => vi.useRealTimers());

  it('names the month and the phase of the event', () => {
    const { store, lit, line } = mountDock();
    store.getState().setPhase(10.5);
    expect(lit()).toEqual(['peak']);
    expect(line()).toEqual(['Nov 1997', t('timeline.phase.peak')]);
  });

  it('lights no phase in another year and goes back to the event for a phase', () => {
    const { store, lit, line, press } = mountDock();
    store.getState().setYear('normal');
    store.getState().setPhase(10.5);
    expect(lit()).toEqual([]);
    expect(line()).toEqual([t('timeline.otherYear', { month: 'November', year: '1' }), '']);
    press('draining');
    expect(store.getState()).toMatchObject({ year: 'el-nino', phase: 13 });
    expect(lit()).toEqual(['draining']);
  });

  it('says that the ocean has settled, until the reader drags the timeline', () => {
    const { store, line, scrub } = mountDock();
    store.getState().setWind(0);
    expect(line()[0]).toBe(t('timeline.settled'));
    expect(YEAR.select(store.getState())).toBe('');
    scrub(3);
    expect(store.getState()).toMatchObject({ wind: null, phase: 3, playing: false });
    expect(line()[0]).toBe('Apr 1997');
    expect(YEAR.select(store.getState())).toBe('el-nino');
  });

  it('switches the year', () => {
    const { store } = mountDock();
    YEAR.options.forEach(({ value }) => {
      YEAR.apply(store.getState(), value);
      expect(YEAR.select(store.getState())).toBe(value);
    });
    expect(() => YEAR.apply(store.getState(), 'la-nada')).toThrow();
  });

  it('gives every view a toggle with a key of its own', () => {
    expect(VIEW_TOGGLES.map(({ view }) => view)).toEqual([...VIEW_IDS]);
    const keys = [...VIEW_TOGGLES, ...EL_NINO_CHOICES].map(({ shortcut }) => shortcut);
    expect(new Set(keys).size).toBe(keys.length);
  });
});
