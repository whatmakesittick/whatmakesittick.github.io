import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Explainer, Playback } from '@core/explainer';
import { t } from '@core/i18n';
import { mountDock } from '@core/ui/dock';
import { TEXT_REFRESH_INTERVAL_MS } from '@core/ui/throttle';
import tornado from '..';
import { PHASE_IDS, PRESET_IDS, VIEW_IDS } from '../ids';
import type { PhaseId } from '../ids';
import { CYCLE, unitOf } from '../model/clock';
import type { TornadoStore } from '../state';
import { formatPhase } from '../timeline';
import { VIEW_TOGGLES } from './dock';
import { mountRadarSwitch } from './radarSwitch';
import { initTestLocale } from './testing';

const DOCK = readFileSync(
  resolve(import.meta.dirname, '../../../../src/core/partials/dock.html'),
  'utf8',
);

describe('tornado dock', () => {
  let store: TornadoStore;
  let unmount = () => {};
  beforeAll(() => initTestLocale());
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
    document.body.innerHTML = DOCK;
    store = tornado.createStore();
    unmount = mountDock(document, store, tornado as unknown as Explainer<Playback>);
  });
  afterEach(() => {
    unmount();
    vi.useRealTimers();
    document.body.replaceChildren();
  });

  const buttons = () => [...document.querySelectorAll<HTMLElement>('[data-phase]')];
  const press = (selector: string) => document.querySelector<HTMLElement>(selector)?.click();
  const lit = () =>
    buttons().flatMap((button) =>
      button.getAttribute('aria-pressed') === 'true' ? [button.dataset.phase] : [],
    );
  const line = () => {
    vi.advanceTimersByTime(TEXT_REFRESH_INTERVAL_MS + 1);
    return document.querySelector('[data-status="phase"]')?.textContent;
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
    expect(line()).toBe(formatPhase(store.getState().phase));
    expect(Number(scrubber().value)).toBeCloseTo(store.getState().phase, 1);
  };

  it('jumps to every part of the afternoon', () => {
    expect(buttons().map(({ dataset }) => dataset.phase)).toEqual([...PHASE_IDS]);
    PHASE_IDS.forEach((id) => {
      press(`[data-phase="${id}"]`);
      expectAgreement(id);
    });
  });

  it('gives the time and the part while the reader drags', () => {
    scrub(unitOf('cone'));
    expect(store.getState()).toMatchObject({ playing: false, held: false });
    expect(line()).toBe('16:11');
    expect(scrubber().getAttribute('aria-valuetext')).toContain(t('timeline.detail.funnel'));
  });

  it('offers the radar only where it has land to be painted on', () => {
    const release = mountRadarSwitch(document, store);
    const isOff = () => document.querySelector<HTMLButtonElement>('[data-view="radar"]')?.disabled;
    const offAt = PRESET_IDS.filter((id) => {
      store.getState().applyPreset(id);
      return isOff();
    });
    expect(offAt).toEqual(['inside', 'radar']);
    store.getState().setStand('outside');
    expect(isOff()).toBe(false);
    release();
  });

  it('shows the end of the run at the end of the bar', () => {
    const { max } = scrubber();
    expect(Number(max)).toBe(CYCLE);
    scrub(CYCLE);
    expect(store.getState().phase).toBe(CYCLE);
    expectAgreement('after');
  });

  it('runs on from the time of the chapter when the reader presses play', () => {
    store.getState().pause();
    store.getState().setShear(8);
    expect(line()).toBe(t('shown.otherStorm'));
    press('[data-control="play"]');
    expect(store.getState()).toMatchObject({ playing: true, held: false, shearMs: 30 });
    expect(line()).toBe(formatPhase(store.getState().phase));
  });

  it('gives every view a toggle', () => {
    expect(VIEW_TOGGLES.map(({ view }) => view)).toEqual([...VIEW_IDS]);
  });
});
