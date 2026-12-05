import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { mountActions } from '@core/ui/actions';
import { MOMENTS } from '../model';
import { createWhaleStore } from '../state';
import { echoStepOf } from '../state/echoScale';
import type { WhaleStore } from '../state';
import { CHAPTER_ACTIONS } from './actions';
import { CHAPTER_FIXTURE, TEST_LOCALE, fill, initTestLocale, isFilled } from './testing';
import { mountWhaleUi } from '.';

const { units, chapters } = TEST_LOCALE;

function readout(id: string): string | null | undefined {
  return document.querySelector(`[data-readout="${id}"]`)?.textContent;
}

function click(action: string, value: string): void {
  document.querySelector<HTMLElement>(`[data-action="${action}"][data-value="${value}"]`)?.click();
}

function slide(id: string, value: number): void {
  const input = document.querySelector<HTMLInputElement>(`#${id}`);
  if (!input) throw new Error('No range');
  input.value = String(value);
  input.dispatchEvent(new Event('input'));
}

describe('chapter widgets', () => {
  let store: WhaleStore;
  let dispose: () => void;

  beforeAll(() => initTestLocale());

  beforeEach(() => {
    document.body.innerHTML = CHAPTER_FIXTURE;
    store = createWhaleStore({ playing: false });
    dispose = mountWhaleUi(document, store) as () => void;
    mountActions(document, store, CHAPTER_ACTIONS);
  });

  afterEach(() => dispose());

  it('fills every readout with a finished text', () => {
    const texts = [...document.querySelectorAll('[data-readout]')].map((node) => node.textContent);
    expect(texts).toHaveLength(14);
    texts.forEach((text) => expect(isFilled(text), text ?? '').toBe(true));
  });

  it('switches the oxygen stores between whale and human', () => {
    expect(readout('oxygenPerKg')).toBe(fill(units.mlPerKg, { value: '77' }));
    click('oxygen', 'human');
    expect(readout('oxygenPerKg')).toBe(fill(units.mlPerKg, { value: '20' }));
    expect(readout('oxygenLungs')).toBe(fill(units.percent, { value: '24' }));
  });

  it('follows the probe slider', () => {
    expect(readout('probePressure')).toBe(fill(units.atm, { value: '2.0' }));
    slide('probe-depth', 100);
    expect(readout('probePressure')).toBe(fill(units.atm, { value: '11' }));
    expect(readout('probeAir')).toBe(fill(units.percent, { value: '9.1' }));
    expect(store.getState().probeDepthM).toBe(100);
  });

  it('seeks to a depth mark and keeps the playing state', () => {
    click('depthMark', 'tower');
    expect(readout('markDepth')).toBe(fill(units.meters, { value: '828' }));
    expect(store.getState().phase).toBeGreaterThan(MOMENTS.flukeUp);
    expect(store.getState().playing).toBe(false);
    expect(store.getState().depthMark).toBe('tower');
  });

  it('writes the caption of the chosen click step', () => {
    expect(readout('noseCaption')).toBe(chapters.nose.captions.lips);
    click('noseStep', 'bounce');
    expect(readout('noseCaption')).toBe(chapters.nose.captions.bounce);
  });

  it('turns the echo slider into delays and a click mode', () => {
    slide('echo-range', echoStepOf(150));
    const delayMs = Math.round((2 * store.getState().echoRangeM * 1000) / 1500);
    expect(readout('echoDelay')).toBe(fill(units.milliseconds, { value: String(delayMs) }));
    expect(readout('clickGap')).toBe(fill(units.seconds, { value: '1.00' }));
    expect(readout('clickMode')).toBe(chapters.hunt.modeUsual);
  });

  it('reaches 9 m and 10 m and flips the click mode between them', () => {
    slide('echo-range', echoStepOf(10));
    expect(store.getState().echoRangeM).toBe(10);
    expect(readout('clickMode')).toBe(chapters.hunt.modeUsual);
    slide('echo-range', echoStepOf(9));
    expect(store.getState().echoRangeM).toBe(9);
    expect(readout('clickMode')).toBe(chapters.hunt.modeBuzz);
    expect(readout('clickGap')).toBe(fill(units.milliseconds, { value: '20' }));
  });
});
