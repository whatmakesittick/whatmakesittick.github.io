import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { mountActions } from '@core/ui/actions';
import { FRAMING_IDS, MOMENT_IDS, PROPELLER_SET_IDS } from '../ids';
import type { ChapterActionId } from '../ids';
import { MOMENTS } from '../model';
import { createAirTaxiStore } from '../state';
import type { AirTaxiStore } from '../state';
import { THEME } from '../theme';
import { CHAPTER_ACTIONS } from './actions';
import { CHAPTER_MARKUP, TEST_LOCALE, initTestLocale, isFilled } from './testing';
import { mountAirTaxiUi } from './mountChapters';

const READOUT_IDS = [
  'hoverRpm',
  'hoverHeight',
  'tiltAngle',
  'tiltUp',
  'tiltForward',
  'heldUp',
  'handoverWing',
  'handoverProps',
  'wingRpm',
  'wingTip',
  'backSpeed',
  'backWing',
  'failHeaviest',
  'failRpm',
];

const ACTION_VALUES: Readonly<Record<ChapterActionId, readonly string[]>> = {
  framing: FRAMING_IDS,
  moment: MOMENT_IDS,
  propellers: PROPELLER_SET_IDS,
};

const I18N_KEYS = /data-i18n(?:-html)?="([^"]+)"|data-i18n-attr="[^":]+:([^"]+)"/g;
const CLIMB_S = 38;

function readout(id: string): string | null | undefined {
  return document.querySelector(`[data-readout="${id}"]`)?.textContent;
}

function chip(action: string, value: string): HTMLElement {
  const element = document.querySelector<HTMLElement>(
    `[data-action="${action}"][data-value="${value}"]`,
  );
  if (!element) throw new Error(`No ${action} chip ${value}`);
  return element;
}

function slide(control: string, value: number): void {
  const slider = document.querySelector<HTMLInputElement>(`[data-control="${control}"]`);
  if (!slider) throw new Error(`No ${control} slider`);
  slider.value = String(value);
  slider.dispatchEvent(new Event('input', { bubbles: true }));
}

function lookUp(key: string): unknown {
  return key
    .split('.')
    .reduce<unknown>(
      (node, part) => (node && typeof node === 'object' ? Reflect.get(node, part) : undefined),
      TEST_LOCALE,
    );
}

describe('air taxi chapter widgets', () => {
  let store: AirTaxiStore;
  let unmount = () => {};
  beforeAll(() => initTestLocale());
  afterEach(() => {
    unmount();
    document.body.replaceChildren();
  });

  function mount(phase = 10) {
    document.body.innerHTML = CHAPTER_MARKUP;
    store = createAirTaxiStore({ phase, playing: false });
    unmount = mountAirTaxiUi(document, store);
    mountActions(document, store, CHAPTER_ACTIONS);
  }

  it('finds every text key of the chapters in the English locale', () => {
    const keys = [...CHAPTER_MARKUP.matchAll(I18N_KEYS)].map(
      ([, text, attribute]) => text ?? attribute,
    );
    expect(keys.length).toBeGreaterThan(0);
    keys.forEach((key) => expect(typeof lookUp(key), key).toBe('string'));
  });

  it('offers only chips the actions know', () => {
    mount();
    const chips = [...document.querySelectorAll<HTMLElement>('[data-action]')];
    expect(chips.length).toBeGreaterThan(0);
    chips.forEach(({ dataset: { action, value } }) => {
      const values = ACTION_VALUES[action as ChapterActionId];
      expect(values, action).toBeDefined();
      expect(values, `${action} ${value}`).toContain(value);
    });
  });

  it('fills every live readout', () => {
    mount();
    READOUT_IDS.forEach((id) => expect(isFilled(readout(id)), id).toBe(true));
  });

  it('splits the push into up and forward parts of the arrow', () => {
    mount(CLIMB_S);
    expect(readout('tiltAngle')).toBe('60°');
    expect(readout('tiltUp')).toBe('87 %');
    expect(readout('tiltForward')).toBe('50 %');
    store.getState().setPhase(MOMENTS.propsForward);
    expect(readout('tiltAngle')).toBe(TEST_LOCALE.units.tiltForward);
    expect(readout('tiltForward')).toBe('100 %');
  });

  it('sinks the model when the propellers tilt early and colours the shortfall', () => {
    mount(CLIMB_S);
    const heldUp = document.querySelector<HTMLElement>('[data-readout="heldUp"]');
    expect(readout('heldUp')).toBe('100 % of the weight');
    expect(heldUp?.style.getPropertyValue('--tone')).toBe('');
    slide('earlyTilt', 30);
    expect(store.getState().earlyTilt).toBe(30);
    expect(document.querySelector('output[for="early-tilt"]')?.textContent).toBe(
      '30° further forward',
    );
    expect(readout('heldUp')).toBe('70 % of the weight');
    expect(readout('handoverWing')).toBe('28 %');
    expect(readout('handoverProps')).toBe('42 %');
    expect(heldUp?.style.getPropertyValue('--tone')).toBe(THEME.shortfall);
    slide('earlyTilt', 0);
    expect(heldUp?.style.getPropertyValue('--tone')).toBe('');
  });

  it('reads the propeller speed and its tip speed on the wing', () => {
    mount(MOMENTS.propsSlow);
    expect(readout('wingRpm')).toBe('300 rpm');
    expect(readout('wingTip')).toBe('164 km/h');
  });

  it('stops two propellers from the chips and loads the heaviest of the four', () => {
    mount(16);
    expect(readout('failHeaviest')).toBe('17 % of the weight');
    expect(readout('failRpm')).toBe('700 rpm');
    chip('propellers', 'twoStopped').click();
    expect(store.getState().propellers).toBe('twoStopped');
    expect(chip('propellers', 'twoStopped').getAttribute('aria-pressed')).toBe('true');
    expect(readout('failHeaviest')).toBe('26 % of the weight');
    expect(readout('failRpm')).toBe('870 rpm');
    expect(readout('hoverRpm')).toBe('860 rpm, average of four');
  });

  it('pauses on every moment chip and presses it', () => {
    mount();
    store.getState().play();
    const moments = new Set(
      [...document.querySelectorAll<HTMLElement>('[data-action="moment"]')].map(
        ({ dataset }) => dataset.value ?? '',
      ),
    );
    moments.forEach((moment) => {
      chip('moment', moment).click();
      expect(store.getState()).toMatchObject({
        playing: false,
        phase: MOMENTS[moment as keyof typeof MOMENTS],
      });
      expect(chip('moment', moment).getAttribute('aria-pressed')).toBe('true');
    });
  });

  it('keeps the scrubber still when a framing chip switches the view', () => {
    mount();
    store.getState().applyPreset('tilt');
    store.getState().setPhase(CLIMB_S);
    chip('framing', 'linkage').click();
    expect(store.getState()).toMatchObject({ preset: 'linkageClose', phase: CLIMB_S });
    document
      .querySelectorAll('[data-action="framing"][data-value="linkage"]')
      .forEach((element) => expect(element.getAttribute('aria-pressed')).toBe('true'));
    chip('framing', 'side').click();
    expect(store.getState()).toMatchObject({ preset: 'tilt', phase: CLIMB_S });
  });
});
