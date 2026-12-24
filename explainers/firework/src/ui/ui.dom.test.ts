import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { t } from '@core/i18n';
import { mountActions } from '@core/ui/actions';
import { click, isFilled, pressed, readout, slide } from '@core/ui/page.testkit';
import { AIR_IDS, PACKING_IDS } from '../ids';
import type { PresetId } from '../ids';
import { MOMENTS, STILLS } from '../model/phases';
import { createFireworkStore } from '../state';
import type { FireworkStore } from '../state';
import { CHAPTER_ACTIONS } from './actions';
import { FIREWORK_CHOICES } from './dock';
import { mountFireworkUi } from './mountChapters';
import { FIREWORK_READOUTS } from './readouts';
import { CHAPTER_MARKUP, initTestLocale } from './testing';

const LIVE_ROWS = [
  'launchSpeed',
  'launchHeight',
  'launchPace',
  'fuseHeight',
  'fuseSpeed',
  'fuseOutcome',
  'roundWidth',
  'roundStarSpeed',
  'starLeft',
  'starColour',
];
const [PACKING, AIR] = FIREWORK_CHOICES;

describe('firework controls', () => {
  let store: FireworkStore;
  let unmount = () => {};
  beforeAll(() => initTestLocale());
  afterEach(() => {
    unmount();
    document.body.replaceChildren();
  });

  function mount(preset: PresetId = 'box'): void {
    document.body.innerHTML = CHAPTER_MARKUP;
    store = createFireworkStore();
    store.getState().applyPreset(preset);
    unmount = mountFireworkUi(document, store);
    mountActions(document, store, CHAPTER_ACTIONS);
  }

  function gauge(id: string): string {
    return FIREWORK_READOUTS.find((row) => row.id === id)?.value(store.getState()) ?? '';
  }

  it('fills every live row and gauge row through the show', () => {
    mount();
    PACKING_IDS.forEach((packing) => {
      store.getState().setPacking(packing);
      [0, 6, 9, 15, 19.5, 25, 28, 35].forEach((phase) => {
        store.getState().setPhase(phase);
        LIVE_ROWS.forEach((id) => expect(isFilled(readout(id)), id).toBe(true));
        FIREWORK_READOUTS.forEach(({ id }) => expect(isFilled(gauge(id)), id).toBe(true));
      });
    });
  });

  it('moves the gauge with the scrubber', () => {
    mount();
    const clocks = [6, 9, 15, 19.5, 25, 28, 35].map((phase) => {
      store.getState().setPhase(phase);
      return gauge('clock');
    });
    expect(new Set(clocks).size).toBe(clocks.length);
    expect(gauge('height')).toBe(t('units.metres', { value: '181' }));
    expect(FIREWORK_READOUTS.at(-1)?.meter?.share(store.getState())).toBe(1);
  });

  it('keeps the fuse slider, its rows and the gauge in step', () => {
    mount('fuse');
    const outcomes = [2, 3, 5.5, 8, 9].map((seconds) => {
      slide('fuse', seconds);
      expect(store.getState()).toMatchObject({
        fuse: seconds,
        phase: MOMENTS.ballOpen,
        playing: false,
      });
      return [readout('fuseHeight'), readout('fuseSpeed'), readout('fuseOutcome')];
    });
    expect(outcomes).toEqual([
      ['122 m', '150 km/h, going up', t('units.outcome.early')],
      ['156 m', '100 km/h, going up', t('units.outcome.early')],
      ['190 m', t('units.still'), t('units.outcome.near')],
      ['162 m', '80 km/h, going down', t('units.outcome.late')],
      ['136 m', '110 km/h, going down', t('units.outcome.late')],
    ]);
    expect(document.querySelector('output')?.textContent).toBe('9.0 s');
    expect(gauge('height')).toBe('124 m');
  });

  it('burns the star down through its two colours', () => {
    mount('star');
    const at = (phase: number) => {
      store.getState().setPhase(phase);
      return [readout('starLeft'), readout('starColour')];
    };
    expect(at(15)).toEqual(['15.5 mm across', t('units.notYet')]);
    expect(at(MOMENTS.starsLit)[1]).toBe(t('units.starColour.first'));
    expect(at(28)[1]).toBe(t('units.starColour.second'));
    expect(at(35)).toEqual([t('units.burntOut'), t('units.starColour.out')]);
  });

  it('drives the packing and the air from the dock and the chips alike', () => {
    mount('pattern');
    expect(PACKING.options.map(({ value }) => value)).toEqual([...PACKING_IDS]);
    expect(AIR.options.map(({ value }) => value)).toEqual([...AIR_IDS]);
    expect(pressed('packing', 'heart')).toBe('true');
    PACKING.apply(store.getState(), 'ring');
    expect(pressed('packing', 'ring')).toBe('true');
    click('packing', 'double');
    expect(PACKING.select(store.getState())).toBe('double');
    click('air', 'off');
    expect(AIR.select(store.getState())).toBe('off');
    click('angle', 'side');
    expect(store.getState().angle).toBe('side');
    expect(pressed('angle', 'side')).toBe('true');
  });

  it('brings the shell back for a pressed chip, and leaves it alone while it is there', () => {
    mount('box');
    store.getState().setPhase(4);
    click('cut', 'inside');
    click('tint', 'plain');
    expect(store.getState().phase).toBe(4);
    store.getState().setPhase(25);
    click('cut', 'inside');
    expect(store.getState().phase).toBe(STILLS.box);
    store.getState().setPhase(25);
    click('tint', 'coloured');
    expect(store.getState()).toMatchObject({ phase: STILLS.box, view: { tint: true } });
    expect(pressed('tint', 'coloured')).toBe('true');
  });

  it('tells how to stop the finale only while it runs', () => {
    mount('pattern');
    const button = document.querySelector<HTMLElement>('[data-action="finale"]');
    expect(pressed('finale', 'running')).toBe('false');
    expect(button?.title).toBe('');
    click('finale', 'running');
    expect(pressed('finale', 'running')).toBe('true');
    expect(button?.title).toBe(t('controls.finale.stop'));
    click('finale', 'running');
    expect(pressed('finale', 'running')).toBe('false');
    expect(button?.hasAttribute('title')).toBe(false);
  });

  it('jumps to a moment again and again', () => {
    mount('round');
    click('moment', 'caseBreaks');
    store.getState().tick(1);
    expect(pressed('moment', 'caseBreaks')).toBe('false');
    click('moment', 'caseBreaks');
    expect(store.getState()).toMatchObject({ phase: MOMENTS.caseBreaks, playing: true });
    expect(pressed('moment', 'caseBreaks')).toBe('true');
  });
});
