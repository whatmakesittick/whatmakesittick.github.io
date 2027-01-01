import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Explainer, Playback } from '@core/explainer';
import { t } from '@core/i18n';
import { mountDock } from '@core/ui/dock';
import { TEXT_REFRESH_INTERVAL_MS } from '@core/ui/throttle';
import volcano from '..';
import { PHASE_IDS, VIEW_IDS } from '../ids';
import type { PhaseId } from '../ids';
import { CYCLE, unitOf } from '../model';
import type { VolcanoStore } from '../state';
import { formatPhase } from '../timeline';
import { VIEW_TOGGLES, VOLCANO_CHOICES } from './dock';
import { initTestLocale } from './testing';

const DOCK = readFileSync(
  resolve(import.meta.dirname, '../../../../src/core/partials/dock.html'),
  'utf8',
);
const [LOOK] = VOLCANO_CHOICES;

describe('volcano dock', () => {
  let store: VolcanoStore;
  let unmount = () => {};
  beforeAll(() => initTestLocale());
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
    document.body.innerHTML = DOCK;
    store = volcano.createStore();
    unmount = mountDock(document, store, volcano as unknown as Explainer<Playback>);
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

  it('jumps to every part of the eruption', () => {
    expect(buttons().map(({ dataset }) => dataset.phase)).toEqual([...PHASE_IDS]);
    PHASE_IDS.forEach((id) => {
      press(`[data-phase="${id}"]`);
      expectAgreement(id);
    });
  });

  it('names the date and the part while the reader drags', () => {
    scrub(unitOf('southTop'));
    expect(store.getState().playing).toBe(false);
    expectAgreement('fountain');
    expect(scrubber().getAttribute('aria-valuetext')).toContain(t('timeline.detail.fountain'));
    scrub(CYCLE);
    expectAgreement('stop');
  });

  it('ends the bar at three in the morning and not at the start of the loop', () => {
    store.getState().applyPreset('others');
    store.getState().setVolcano('kilauea');
    const { max } = scrubber();
    [max, String(CYCLE)].forEach((end) => {
      scrub(Number(end));
      expect(store.getState().phase).toBeCloseTo(Number(max));
      expect(line()).toBe(t('units.dateTime', { date: '16 February', time: '03:00' }));
      expectAgreement('stop');
    });
  });

  it('says so when the reader throws the lava, and shows the date again on play', () => {
    store.getState().setLaunch(60);
    expect(line()).toBe(t('timeline.trial'));
    store.getState().showRecord('episode43');
    expect(line()).toBe(t('timeline.record.episode43'));
    store.getState().showRecord('episode42');
    expect(line()).toBe(formatPhase(unitOf('southTop')));
    store.getState().setVolcano('helens');
    expect(line()).toBe(t('controls.volcanoOptions.helens'));
    expect(scrubber().getAttribute('aria-valuetext')).toBe(line());
    press('[data-control="play"]');
    expect(store.getState()).toMatchObject({ playing: true, volcano: 'kilauea' });
    expect(line()).toBe(formatPhase(store.getState().phase));
  });

  it('switches between the whole and the cut ground', () => {
    LOOK.options.forEach(({ value }) => {
      LOOK.apply(store.getState(), value);
      expect(LOOK.select(store.getState())).toBe(value);
    });
    expect(() => LOOK.apply(store.getState(), 'outside')).toThrow();
  });

  it('gives every view a toggle', () => {
    expect(VIEW_TOGGLES.map(({ view }) => view)).toEqual([...VIEW_IDS]);
  });
});
