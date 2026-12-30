import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Explainer, Playback } from '@core/explainer';
import { t } from '@core/i18n';
import { mountDock } from '@core/ui/dock';
import { TEXT_REFRESH_INTERVAL_MS } from '@core/ui/throttle';
import eclipse from '..';
import { SIGHT_IDS, VIEW_IDS } from '../ids';
import type { PhaseId, SightId } from '../ids';
import { phaseAt } from '../model';
import { liveRun, liveUt } from '../state';
import type { EclipseStore } from '../state';
import { clockText } from './clockText';
import { ECLIPSE_CHOICES, VIEW_TOGGLES } from './dock';
import { initTestLocale } from './testing';

const DOCK = readFileSync(
  resolve(import.meta.dirname, '../../../../src/core/partials/dock.html'),
  'utf8',
);
const [SIGHT] = ECLIPSE_CHOICES;
const FROM_SPACE = ['outer', 'atlantic', 'africa', 'arabia', 'leave'];
const FROM_THE_DARK = ['bite', 'thin', 'dark', 'back'];

describe('the dock', () => {
  let store: EclipseStore;
  let unmount = () => {};
  beforeAll(() => initTestLocale());
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
    document.body.innerHTML = DOCK;
    store = eclipse.createStore();
    unmount = mountDock(document, store, eclipse as unknown as Explainer<Playback>);
  });
  afterEach(() => {
    unmount();
    vi.useRealTimers();
    document.body.replaceChildren();
  });

  const buttons = () => [...document.querySelectorAll<HTMLElement>('[data-phase]')];
  const chips = () => buttons().map(({ dataset }) => dataset.phase);
  const press = (id: PhaseId) =>
    document.querySelector<HTMLElement>(`[data-phase="${id}"]`)?.click();
  const lit = () =>
    buttons().flatMap((button) =>
      button.getAttribute('aria-pressed') === 'true' ? [button.dataset.phase] : [],
    );
  const textOf = (selector: string) => document.querySelector(selector)?.textContent;
  const scrubber = () => {
    const input = document.querySelector<HTMLInputElement>('[data-control="scrubber"]');
    if (!input) throw new Error('No scrubber');
    return input;
  };
  const scrub = (unit: number) => {
    scrubber().value = String(unit);
    scrubber().dispatchEvent(new Event('input'));
  };
  const goTo = (sight: SightId) => SIGHT.apply(store.getState(), sight);
  const expectAgreement = () => {
    vi.advanceTimersByTime(TEXT_REFRESH_INTERVAL_MS + 1);
    const state = store.getState();
    const phase = phaseAt(state.phase, liveRun(state));
    expect(lit()).toEqual([phase]);
    expect(textOf('[data-status="phase"]')).toBe(clockText(liveRun(state), state.phase));
    expect(textOf('[data-status="name"]')).toBe(t(`timeline.phase.${phase}`));
    expect(scrubber().getAttribute('aria-valuetext')).toContain(t(`timeline.detail.${phase}`));
    expect(Number(scrubber().value)).toBeCloseTo(state.phase, 1);
  };

  it('has one clock in all three sights', () => {
    [12, 26.5, 33, 41].forEach((unit) => {
      goTo('space');
      scrub(unit);
      const ut = liveUt(store.getState());
      SIGHT_IDS.forEach((sight) => {
        goTo(sight);
        expect(chips()).toEqual(sight === 'space' ? FROM_SPACE : FROM_THE_DARK);
        expect(liveUt(store.getState())).toBeCloseTo(ut, 3);
        expectAgreement();
      });
    });
  });

  it('has the chips of the eclipse that is on', () => {
    store.getState().setMonth(0);
    expect(chips()).toEqual(['miss']);
    expectAgreement();
    store.getState().setMoon(407_000);
    expect(chips()).toEqual(['bite', 'thin', 'ring', 'back']);
    expectAgreement();
    store.getState().applyPreset('ground');
    press('dark');
    expect(store.getState()).toMatchObject({ phase: 41, playing: false });
    expectAgreement();
  });

  it('goes through the sights and the views with a key each', () => {
    expect(SIGHT.shortcut).toBe('V');
    expect(SIGHT.options.map(({ value }) => value)).toEqual(SIGHT_IDS);
    expect(VIEW_TOGGLES.map(({ view, shortcut }) => [view, shortcut])).toEqual([
      ['track', 'T'],
      ['glasses', 'G'],
      ['labels', 'L'],
    ]);
    expect(new Set(VIEW_TOGGLES.map(({ view }) => view))).toEqual(new Set(VIEW_IDS));
    [...SIGHT.options.map(({ labelKey }) => labelKey), SIGHT.labelKey].forEach((key) =>
      expect(t(key)).not.toBe(key),
    );
    VIEW_TOGGLES.flatMap(({ nameKey, shortKey, hintKey }) => [nameKey, shortKey, hintKey]).forEach(
      (key) => expect(t(key)).not.toBe(key),
    );
  });
});
