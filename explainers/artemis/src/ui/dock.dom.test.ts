import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Explainer, Playback } from '@core/explainer';
import { t } from '@core/i18n';
import { mountDock } from '@core/ui/dock';
import { TEXT_REFRESH_INTERVAL_MS } from '@core/ui/throttle';
import artemis from '..';
import { VIEW_IDS } from '../ids';
import type { PhaseId } from '../ids';
import { MOMENTS, REAL_PASS } from '../model';
import type { ArtemisStore } from '../state';
import { liveSeconds } from '../state';
import { ARTEMIS_CHOICES, VIEW_TOGGLES } from './dock';
import { clockText } from './format';
import { initTestLocale } from './testing';

const DOCK = readFileSync(
  resolve(import.meta.dirname, '../../../../src/core/partials/dock.html'),
  'utf8',
);
const [LOOK] = ARTEMIS_CHOICES;
const MISSED_PASS = 3045;
const THE_FLIGHT = ['fuel', 'boost', 'climb', 'orbit', 'moon', 'home'];

describe('artemis dock', () => {
  let store: ArtemisStore;
  let unmount = () => {};
  beforeAll(() => initTestLocale());
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
    document.body.innerHTML = DOCK;
    store = artemis.createStore();
    unmount = mountDock(document, store, artemis as unknown as Explainer<Playback>);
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
  const line = () => {
    vi.advanceTimersByTime(TEXT_REFRESH_INTERVAL_MS + 1);
    return [textOf('[data-status="phase"]'), textOf('[data-status="name"]')];
  };
  const scrubber = () => {
    const input = document.querySelector<HTMLInputElement>('[data-control="scrubber"]');
    if (!input) throw new Error('No scrubber');
    return input;
  };
  const scrub = (unit: number) => {
    scrubber().value = String(unit);
    scrubber().dispatchEvent(new Event('input'));
  };
  const expectAgreement = (phase: PhaseId) => {
    expect(lit()).toEqual([phase]);
    expect(line()).toEqual([
      clockText(liveSeconds(store.getState())),
      t(`timeline.phase.${phase}`),
    ]);
    expect(Number(scrubber().value)).toBeCloseTo(store.getState().phase, 1);
  };

  it('names the time and the part of the flight while the reader drags', () => {
    expect(chips()).toEqual(THE_FLIGHT);
    scrub(36);
    expect(store.getState()).toMatchObject({ phase: 36, playing: false });
    expectAgreement('climb');
    expect(scrubber().getAttribute('aria-valuetext')).toContain(t('timeline.detail.climb'));
  });

  it('has the chips of the rocket that keeps everything, down to its fall', () => {
    store.getState().setStaging('keep');
    expect(chips()).toEqual(['fuel', 'boost', 'climb', 'fall']);
    press('fall');
    expectAgreement('fall');
    scrub(100);
    expectAgreement('fall');
    store.getState().setStaging('drop');
    expect(chips()).toEqual(THE_FLIGHT);
    expectAgreement('climb');
  });

  it('ends near the Earth on another way round the Moon', () => {
    store.getState().setPass(MISSED_PASS);
    expect(chips()).toEqual([...THE_FLIGHT.slice(0, -1), 'arrival']);
    expectAgreement('moon');
    press('arrival');
    expectAgreement('arrival');
    store.getState().setPass(REAL_PASS);
    expect(chips()).toEqual(THE_FLIGHT);
    expectAgreement('moon');
  });

  it('brings the real flight back with a new chapter', () => {
    store.getState().setStaging('keep');
    store.getState().applyPreset('home');
    expect(chips()).toEqual(THE_FLIGHT);
    store.getState().pause();
    expectAgreement('moon');
    press('home');
    expectAgreement('home');
  });

  it('starts again from the filling when the flight is over', () => {
    scrub(100);
    expect(line()[0]).toBe(clockText(MOMENTS.end));
    document.querySelector<HTMLElement>('[data-control="play"]')?.click();
    expect(store.getState()).toMatchObject({ phase: 0, playing: true });
    expectAgreement('fuel');
  });

  it('switches between the outside and the cut rocket', () => {
    LOOK.options.forEach(({ value }) => {
      LOOK.apply(store.getState(), value);
      expect(LOOK.select(store.getState())).toBe(value);
    });
    expect(() => LOOK.apply(store.getState(), 'inside')).toThrow();
  });

  it('gives every view a toggle with a key of its own', () => {
    expect(new Set(VIEW_TOGGLES.map(({ view }) => view))).toEqual(new Set(VIEW_IDS));
    const keys = [...VIEW_TOGGLES, ...ARTEMIS_CHOICES].map(({ shortcut }) => shortcut);
    expect(new Set(keys).size).toBe(keys.length);
  });
});
