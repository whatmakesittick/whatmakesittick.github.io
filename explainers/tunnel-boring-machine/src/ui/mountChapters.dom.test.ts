import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { t } from '@core/i18n';
import { mountActions } from '@core/ui/actions';
import type { MomentId } from '../ids';
import { MOMENTS, distanceAt, toTonnes } from '../model';
import { createTunnelStore, liveReading } from '../state';
import type { TunnelStore } from '../state';
import { CHAPTER_ACTIONS } from './actions';
import { formatLength, formatTonnes } from './format';
import { TEST_LOCALE, CHAPTER_MARKUP, initTestLocale, isFilled } from './testing';
import { mountTunnelUi } from '.';

const { readouts } = TEST_LOCALE;

const READOUT_IDS = [
  'headSpeed',
  'rimSpeed',
  'pressureWater',
  'pressureFace',
  'pressureState',
  'pressureDepth',
  'pushFace',
  'pushFriction',
  'pushCutting',
  'pushTotal',
  'pushTonnes',
  'ringPieces',
  'ringCycle',
  'tailRings',
  'tailDepth',
  'tailPace',
  'throughDistance',
  'throughSpeed',
  'throughThrust',
];

const SAMPLE_PHASES = [0, 45, 80, 106, 140, 160];
const BREAKTHROUGH_MOMENTS: readonly MomentId[] = [
  'firstDust',
  'bulge',
  'cracks',
  'firstFall',
  'groundGone',
  'headThrough',
];
const PUSH_PHASE = 4;
const BUILD_PHASE = 45;
const CLIMB_PHASE = 80;

function readout(id: string): string | null | undefined {
  return document.querySelector(`[data-readout="${id}"]`)?.textContent;
}

function chips(action: string, value?: string): HTMLElement[] {
  const valued = value ? `[data-value="${value}"]` : '';
  return [...document.querySelectorAll<HTMLElement>(`[data-action="${action}"]${valued}`)];
}

function click(action: string, value: string): void {
  chips(action, value)[0]?.click();
}

function slide(control: string, value: number): void {
  const slider = document.querySelector<HTMLInputElement>(`[data-control="${control}"]`);
  if (!slider) throw new Error(`No ${control} slider`);
  slider.value = String(value);
  slider.dispatchEvent(new Event('input', { bubbles: true }));
}

function supportOutput(): string | null | undefined {
  return document.querySelector('output[for="support-share"]')?.textContent;
}

describe('tunnel boring machine chapter widgets', () => {
  let store: TunnelStore;
  let unmount = () => {};
  beforeAll(() => initTestLocale());
  afterEach(() => {
    unmount();
    document.body.replaceChildren();
  });

  function mount(phase = PUSH_PHASE) {
    document.body.innerHTML = CHAPTER_MARKUP;
    store = createTunnelStore({ phase });
    unmount = mountTunnelUi(document, store);
    mountActions(document, store, CHAPTER_ACTIONS);
  }

  it('fills every live readout all along the run', () => {
    mount();
    SAMPLE_PHASES.forEach((phase) => {
      store.getState().setPhase(phase);
      READOUT_IDS.forEach((id) => expect(isFilled(readout(id)), `${id} at ${phase}`).toBe(true));
    });
  });

  it('reads the head and the split of the thrust while pushing', () => {
    mount();
    expect([readout('headSpeed'), readout('rimSpeed')]).toEqual(['1.8 rpm', '5 km/h']);
    expect([
      readout('pushFace'),
      readout('pushFriction'),
      readout('pushCutting'),
      readout('pushTotal'),
    ]).toEqual(['189 MN', '27 MN', '6 MN', '222 MN']);
    const { totalMn } = liveReading(store.getState()).thrust;
    expect(readout('pushTonnes')).toBe(formatTonnes(toTonnes(totalMn)));
  });

  it('moves the slurry with the slider and reads it against the window', () => {
    mount();
    expect(readout('pressureState')).toBe(readouts.window.inside);
    expect(readout('pressureFace')).toBe(supportOutput());
    slide('support', -0.4);
    expect(store.getState().supportShare).toBeCloseTo(-0.4, 9);
    expect(readout('pressureState')).toBe(readouts.window.low);
    expect(readout('pressureFace')).toBe(supportOutput());
    expect(readout('pressureDepth')).toBe('89 m');
  });

  it('presses the pressure and soil chips and changes the face pressure with the ground', () => {
    mount();
    click('pressure', 'high');
    expect(readout('pressureState')).toBe(readouts.window.high);
    chips('pressure', 'high').forEach((chip) =>
      expect(chip.getAttribute('aria-pressed')).toBe('true'),
    );
    click('pressure', 'right');
    const sand = readout('pressureFace');
    const water = readout('pressureWater');
    click('soil', 'silt');
    expect(store.getState().soil).toBe('silt');
    expect(readout('pressureFace')).not.toBe(sand);
    expect(readout('pressureWater')).toBe(water);
    chips('soil', 'silt').forEach((chip) => expect(chip.getAttribute('aria-pressed')).toBe('true'));
  });

  it('counts the ring pieces up to the key and times one ring at the push advance', () => {
    mount(BUILD_PHASE);
    expect(readout('ringPieces')).toBe(t('units.segmentsOf', { count: '5', total: '10' }));
    expect(readout('ringCycle')).toBe('87 min');
    click('moment', 'keyIn');
    expect(readout('ringPieces')).toBe(t('units.segmentsOf', { count: '9', total: '10' }));
    click('moment', 'ringClosed');
    expect(readout('ringPieces')).toBe(t('units.segmentsOf', { count: '10', total: '10' }));
    store.getState().setPhase(PUSH_PHASE);
    expect(readout('ringCycle')).toBe('87 min');
  });

  it('keeps the scrubber still when the tail framing chips switch the view', () => {
    mount(CLIMB_PHASE);
    store.getState().applyPreset('tail');
    store.getState().setPhase(CLIMB_PHASE);
    click('framing', 'long');
    expect(store.getState()).toMatchObject({ preset: 'long', phase: CLIMB_PHASE });
    expect(readout('tailPace')).toBe(t('units.metresPerDay', { value: '13.8' }));
  });

  it('stops every breakthrough chip on its moment with the speed of the model', () => {
    mount();
    const values = new Set(chips('moment').map((chip) => chip.dataset.value));
    expect([...values]).toEqual(['keyIn', 'ringClosed', ...BREAKTHROUGH_MOMENTS]);
    BREAKTHROUGH_MOMENTS.forEach((moment) => {
      click('moment', moment);
      expect(store.getState()).toMatchObject({ phase: MOMENTS[moment], playing: false });
      chips('moment', moment).forEach((chip) =>
        expect(chip.getAttribute('aria-pressed')).toBe('true'),
      );
    });
    click('moment', 'firstFall');
    expect(readout('throughSpeed')).toBe(readouts.stopped);
    click('moment', 'headThrough');
    expect(readout('throughSpeed')).toBe('10 mm/min');
    expect(readout('throughDistance')).toBe(formatLength(distanceAt(MOMENTS.headThrough)));
  });
});
