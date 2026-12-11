import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { mountActions } from '@core/ui/actions';
import { createCoffeeStore } from '../state';
import type { CoffeeStore } from '../state';
import { CHAPTER_ACTIONS } from './actions';
import { CHAPTER_FIXTURE, TEST_LOCALE, initTestLocale, isFilled } from './testing';
import { mountCoffeeUi } from './mountChapters';

const { chapters } = TEST_LOCALE;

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
  let store: CoffeeStore;
  let dispose: () => void;

  beforeAll(() => initTestLocale());

  beforeEach(() => {
    document.body.innerHTML = CHAPTER_FIXTURE;
    store = createCoffeeStore({ playing: false });
    dispose = mountCoffeeUi(document, store) as () => void;
    mountActions(document, store, CHAPTER_ACTIONS);
  });

  afterEach(() => dispose());

  it('fills every readout with a finished text', () => {
    const texts = [...document.querySelectorAll('[data-readout]')].map((node) => node.textContent);
    expect(texts.length).toBeGreaterThan(0);
    texts.forEach((text) => expect(isFilled(text), text ?? '').toBe(true));
  });

  it('follows the boiler temperature slider', () => {
    slide('boiler-temp', 70);
    expect([
      readout('mokaVapour'),
      readout('mokaAir'),
      readout('mokaTotal'),
      readout('mokaPush'),
    ]).toEqual(['0.31 bar', '1.16 bar', '1.47 bar', '0.46 bar']);
    slide('boiler-temp', 100);
    expect(readout('mokaTotal')).not.toBe('1.47 bar');
  });

  it('follows the heater power slider', () => {
    slide('heater-power', 1000);
    expect(readout('dripFlow')).toBe('3.2 g/s');
    expect(readout('dripPotTime')).toBe('6.5 min');
    slide('heater-power', 1600);
    expect(readout('dripFlow')).not.toBe('3.2 g/s');
  });

  it('follows the grind slider', () => {
    slide('grind', 30);
    expect(document.querySelector('output[for="grind"]')?.textContent).toBe('400 µm');
    expect(readout('grindFlow')).toBe('1.6 g/s');
    expect(readout('grindShotTime')).toBe('30 s');
    expect(readout('grindVerdict')).toBe(chapters.puck.verdicts.good);
    slide('grind', 0);
    expect(document.querySelector('output[for="grind"]')?.textContent).toBe('700 µm');
    expect(readout('grindVerdict')).toBe(chapters.puck.verdicts.tooCoarse);
  });

  it('shows the caption of the pressed path step and the none caption without one', () => {
    store.getState().setPathStep(null);
    expect(readout('pathCaption')).toBe(chapters.espresso.captions.none);
    click('pathStep', 'pump');
    expect(store.getState().pathStep).toBe('pump');
    expect(readout('pathCaption')).toBe(chapters.espresso.captions.pump);
    store.getState().setPathStep(null);
    expect(readout('pathCaption')).toBe(chapters.espresso.captions.none);
  });

  it('shows the compared values of the chosen machine in the cup', () => {
    click('machine', 'moka');
    expect(readout('comparePressure')).toBe('about 1.5 bar');
    click('machine', 'drip');
    expect(readout('compareTime')).toBe('about 8 min');
    click('machine', 'espresso');
    expect(readout('compareTime')).toBe('25 to 32 s');
  });

  it('leaves no braces in any readout after every machine and step', () => {
    for (const machine of ['moka', 'drip', 'espresso'] as const) {
      store.getState().setMachine(machine);
      for (const step of [null, 'tank', 'cup'] as const) {
        store.getState().setPathStep(step);
        document
          .querySelectorAll('[data-readout]')
          .forEach((node) => expect(isFilled(node.textContent), node.textContent ?? '').toBe(true));
      }
    }
  });
});
