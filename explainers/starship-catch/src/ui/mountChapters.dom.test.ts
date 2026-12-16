import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { t } from '@core/i18n';
import { mountActions } from '@core/ui/actions';
import type { MomentId, PhaseId } from '../ids';
import { MOMENTS, phaseAt } from '../model';
import { createStarshipCatchStore, liveReading } from '../state';
import type { StarshipCatchStore } from '../state';
import { CHAPTER_ACTIONS } from './actions';
import { fallBraking } from './mountChapters';
import { CHAPTER_MARKUP, initTestLocale, isFilled } from './testing';
import { mountStarshipCatchUi } from '.';

const READOUT_IDS = [
  'fallHeight',
  'fallSpeed',
  'fallBraking',
  'burnThrust',
  'burnRatio',
  'loadEach',
  'loadForce',
  'loadWhales',
];

interface MomentScene {
  phase: PhaseId;
  enginesLit: number;
  loadShare: number;
}

const EMPTY = 0;
const FULL = 1;

const MOMENT_SCENES: Readonly<Partial<Record<MomentId, MomentScene>>> = {
  relight: { phase: 'brake', enginesLit: 13, loadShare: EMPTY },
  fiveEngines: { phase: 'trim', enginesLit: 5, loadShare: EMPTY },
  threeEngines: { phase: 'steer', enginesLit: 3, loadShare: EMPTY },
  armsClose: { phase: 'close', enginesLit: 3, loadShare: EMPTY },
  caught: { phase: 'hang', enginesLit: 0, loadShare: FULL },
  flipStart: { phase: 'flip', enginesLit: 3, loadShare: EMPTY },
  upright: { phase: 'flip', enginesLit: 3, loadShare: EMPTY },
  twoEngines: { phase: 'approach', enginesLit: 2, loadShare: EMPTY },
  shipCaught: { phase: 'shipHang', enginesLit: 0, loadShare: FULL },
};

function momentChips(value?: string): HTMLElement[] {
  const valued = value ? `[data-value="${value}"]` : '';
  return [...document.querySelectorAll<HTMLElement>(`[data-action="moment"]${valued}`)];
}

function readout(id: string): string | null | undefined {
  return document.querySelector(`[data-readout="${id}"]`)?.textContent;
}

function click(action: string, value: string): void {
  document.querySelector<HTMLElement>(`[data-action="${action}"][data-value="${value}"]`)?.click();
}

describe('starship catch chapter widgets', () => {
  let store: StarshipCatchStore;
  let unmount = () => {};
  beforeAll(() => initTestLocale());
  afterEach(() => {
    unmount();
    document.body.replaceChildren();
  });

  function mount(phase = 10) {
    document.body.innerHTML = CHAPTER_MARKUP;
    store = createStarshipCatchStore({ phase });
    unmount = mountStarshipCatchUi(document, store);
    mountActions(document, store, CHAPTER_ACTIONS);
  }

  it('fills every live readout', () => {
    mount();
    READOUT_IDS.forEach((id) => expect(isFilled(readout(id))).toBe(true));
  });

  it('follows the fall and brakes only on the air', () => {
    mount(0);
    const start = readout('fallHeight');
    store.getState().setPhase(20);
    expect(readout('fallHeight')).not.toBe(start);
    expect(fallBraking(20)).toBeGreaterThan(1);
    expect(fallBraking(MOMENTS.relight + 1)).toBe(0);
  });

  it('updates the burn readouts from the engine chips', () => {
    mount();
    expect(readout('burnThrust')).toBe('31.9 MN');
    click('engines', '3');
    expect(readout('burnThrust')).toBe('7.4 MN');
    expect(readout('burnRatio')).toBe(t('units.timesWeight', { low: '2.2', high: '3.8' }));
  });

  it('stops every moment chip where the engines, the load and the phase text agree', () => {
    mount();
    const chipValues = new Set(momentChips().map((chip) => chip.dataset.value));
    expect([...chipValues].sort()).toEqual(Object.keys(MOMENT_SCENES).sort());
    Object.entries(MOMENT_SCENES).forEach(([moment, scene]) => {
      click('moment', moment);
      const { phase } = store.getState();
      const { vehicle, load } = liveReading(store.getState());
      expect(
        { phase: phaseAt(phase), enginesLit: vehicle.enginesLit, loadShare: load.share },
        moment,
      ).toEqual(scene);
      momentChips(moment).forEach((chip) => expect(chip.getAttribute('aria-pressed')).toBe('true'));
    });
  });

  it('turns the catch mass into the load on each point', () => {
    mount();
    expect(readout('loadEach')).toBe('135 t');
    const slider = document.querySelector<HTMLInputElement>('[data-control="catchMass"]');
    if (!slider) throw new Error('No catch mass slider');
    slider.value = '200';
    slider.dispatchEvent(new Event('input', { bubbles: true }));
    expect(store.getState().catchMassT).toBe(200);
    expect(readout('loadEach')).toBe('100 t');
    expect(readout('loadForce')).toBe('0.98 MN');
    expect(readout('loadWhales')).toBe('0.7 blue whales');
  });

  it('keeps the scrubber still when the framing chip switches the view', () => {
    mount();
    store.getState().applyPreset('burn');
    store.getState().setPhase(36);
    click('framing', 'bay');
    expect(store.getState()).toMatchObject({ preset: 'burnBay', phase: 36 });
    click('framing', 'plume');
    expect(store.getState()).toMatchObject({ preset: 'burn', phase: 36 });
  });
});
