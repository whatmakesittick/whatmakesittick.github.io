import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Explainer, Playback } from '@core/explainer';
import { t } from '@core/i18n';
import { mountDock } from '@core/ui/dock';
import { TEXT_REFRESH_INTERVAL_MS } from '@core/ui/throttle';
import aurora from '..';
import { PHASE_IDS, SIGHT_IDS, VIEW_IDS } from '../ids';
import { phaseAt } from '../model';
import type { AuroraStore } from '../state';
import { steadyClockText } from './clockText';
import { AURORA_CHOICES, VIEW_TOGGLES } from './dock';
import { initTestLocale } from './testing';

const DOCK = readFileSync(
  resolve(import.meta.dirname, '../../../../src/core/partials/dock.html'),
  'utf8',
);
const [SIGHT] = AURORA_CHOICES;

describe('the dock', () => {
  let store: AuroraStore;
  let unmount = () => {};
  beforeAll(() => initTestLocale());
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
    document.body.innerHTML = DOCK;
    store = aurora.createStore();
    unmount = mountDock(document, store, aurora as unknown as Explainer<Playback>);
  });
  afterEach(() => {
    unmount();
    vi.useRealTimers();
    document.body.replaceChildren();
  });

  const buttons = () => [...document.querySelectorAll<HTMLElement>('[data-phase]')];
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
  const expectAgreement = () => {
    vi.advanceTimersByTime(TEXT_REFRESH_INTERVAL_MS + 1);
    const { phase: unit, imf } = store.getState();
    const calm = imf === 'north';
    const phase = calm ? 'quiet' : phaseAt(unit);
    expect(lit()).toEqual([phase]);
    expect(textOf('[data-status="phase"]')).toBe(steadyClockText(unit));
    expect(textOf('[data-status="name"]')).toBe(t(`timeline.phase.${phase}`));
    expect(scrubber().getAttribute('aria-valuetext')).toContain(
      t(`timeline.detail.${calm ? 'calm' : phase}`),
    );
    expect(Number(scrubber().value)).toBeCloseTo(unit, 1);
  };

  it('has one clock in all three places', () => {
    [4, 25, 38, 60, 92].forEach((unit) =>
      SIGHT_IDS.forEach((sight) => {
        SIGHT.apply(store.getState(), sight);
        scrub(unit);
        expect(store.getState()).toMatchObject({ sight, phase: unit });
        expectAgreement();
      }),
    );
  });

  it('tells of a calm night while the wind points north, until a chip asks for the snap', () => {
    store.getState().setImf('north');
    [10, 30, 45, 60, 95].forEach((unit) => {
      scrub(unit);
      expectAgreement();
      expect(buttons().map(({ dataset }) => dataset.phase)).toEqual([...PHASE_IDS]);
    });
    document.querySelector<HTMLElement>('[data-phase="snap"]')?.click();
    expect(store.getState().imf).toBe('south');
    expectAgreement();
  });

  it('goes through the phases, the places and the views', () => {
    expect(buttons().map(({ dataset }) => dataset.phase)).toEqual([...PHASE_IDS]);
    expect(SIGHT.options.map(({ value }) => value)).toEqual([...SIGHT_IDS]);
    expect(VIEW_TOGGLES.map(({ view }) => view)).toEqual([...VIEW_IDS]);
    const keys = [
      SIGHT.labelKey,
      ...SIGHT.options.map(({ labelKey }) => labelKey),
      ...VIEW_TOGGLES.flatMap(({ nameKey, shortKey, hintKey }) => [nameKey, shortKey, hintKey]),
    ];
    keys.forEach((key) => expect(t(key)).not.toBe(key));
  });
});
