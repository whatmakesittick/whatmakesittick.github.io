import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { t } from '@core/i18n';
import { mountActions } from '@core/ui/actions';
import { isFilled } from '@core/ui/page.testkit';
import { MOMENTS } from '../model/phases';
import { createFusionStore } from '../state';
import type { FusionStore } from '../state';
import { CHAPTER_ACTIONS } from './actions';
import { FUSION_CHOICES } from './dock';
import { mountFusionUi } from './mountChapters';
import { FUSION_READOUTS, NEUTRAL_TONE, WARNING_TONE } from './readouts';
import { CHAPTER_MARKUP, initTestLocale } from './testing';

const LIVE_ROWS = [
  'leakOutcome',
  'leakLaps',
  'currentNow',
  'currentTwist',
  'fusionAtTemperature',
  'fusionNow',
  'slipPace',
];
const [TWIST, ENDING] = FUSION_CHOICES;

function find<E extends HTMLElement>(selector: string): E {
  const element = document.querySelector<E>(selector);
  if (!element) throw new Error(`Missing ${selector}`);
  return element;
}

function live(id: string): string | null {
  return find(`[data-readout="${id}"]`).textContent;
}

function chip(action: string, value: string): HTMLElement {
  return find(`[data-action="${action}"][data-value="${value}"]`);
}

function slide(value: number, control = 'twist'): void {
  const slider = find<HTMLInputElement>(`[data-control="${control}"]`);
  slider.value = String(value);
  slider.dispatchEvent(new Event('input', { bubbles: true }));
}

describe('fusion reactor controls', () => {
  let store: FusionStore;
  let unmount = () => {};
  beforeAll(() => initTestLocale());
  afterEach(() => {
    unmount();
    document.body.replaceChildren();
  });

  function mount(preset: 'trap' | 'leak' | 'hot' | 'slip' = 'trap'): void {
    document.body.innerHTML = CHAPTER_MARKUP;
    store = createFusionStore();
    store.getState().applyPreset(preset);
    unmount = mountFusionUi(document, store);
    mountActions(document, store, CHAPTER_ACTIONS);
  }

  function gauge(id: string): string {
    return FUSION_READOUTS.find((row) => row.id === id)?.value(store.getState()) ?? '';
  }

  it('fills every live row and gauge row through the shot', () => {
    mount();
    [0, 4, 5, 12, 22, 33.5, 38].forEach((phase) => {
      store.getState().setPhase(phase);
      LIVE_ROWS.forEach((id) => expect(isFilled(live(id)), id).toBe(true));
      FUSION_READOUTS.forEach(({ id }) => expect(isFilled(gauge(id)), id).toBe(true));
    });
  });

  it('keeps the slider, the dock and the readouts of the leak in step', () => {
    mount('leak');
    const outcomes = [0, 0.3, 0.5, 0.9].map((position) => {
      slide(position);
      const state = store.getState();
      expect(state.twist).toBe(position);
      return [TWIST.select(state), live('leakOutcome'), gauge('twistLaps')];
    });
    expect(outcomes.map(([dock]) => dock)).toEqual(['off', 'off', 'on', 'on']);
    expect(outcomes.map(([, outcome]) => outcome)).toEqual(
      ['lost', 'lost', 'held', 'kink'].map((id) => t(`units.outcome.${id}`)),
    );
    expect(outcomes[0][2]).toBe(t('units.noTwist'));
    expect(outcomes[2][2]).toBe(t('units.laps', { value: '3.4' }));
  });

  it('closes the leak at once when the dock winds the lines', () => {
    mount('leak');
    TWIST.apply(store.getState(), 'on');
    expect(live('leakOutcome')).toBe(t('units.outcome.held'));
    expect(live('leakLaps')).toBe(t('units.keepsGoing'));
    expect(find('output').textContent).toBe(t('units.laps', { value: '3.4' }));
    TWIST.apply(store.getState(), 'off');
    expect(live('leakOutcome')).toBe(t('units.outcome.lost'));
    expect(find<HTMLInputElement>('[data-control="twist"]').value).toBe('0');
  });

  it('lets the shot wind the lines in every other chapter', () => {
    mount('hot');
    TWIST.apply(store.getState(), 'off');
    expect(store.getState().twist).toBe(0);
    TWIST.apply(store.getState(), 'on');
    expect(store.getState().twist).toBeNull();
  });

  it('warns about the twist only when the plasma cannot form', () => {
    mount('trap');
    const tone = () =>
      FUSION_READOUTS.find(({ id }) => id === 'twistLaps')?.tone?.(store.getState());
    expect(tone()).toBe(NEUTRAL_TONE);
    store.getState().setTwist(0);
    expect(tone()).toBe(WARNING_TONE);
  });

  it('reads no plasma and no fusion when the picture shows none', () => {
    mount('slip');
    store.getState().setPhase(21);
    expect(gauge('power')).toBe(t('units.powerValue', { out: '140', in: '11' }));
    store.getState().setPhase(36);
    expect(gauge('temperature')).toBe(t('units.noPlasma'));
    expect(gauge('power')).toBe(t('units.noFusion'));
    expect(gauge('clock')).toBe(t('units.seconds', { value: '19.025' }));
  });

  it('agrees with the gauge at every temperature of the slider', () => {
    mount('hot');
    const slider = find<HTMLInputElement>('[data-control="temperature"]');
    const shown: [number, string][] = [
      [15, t('units.kilowatts', { value: '6' })],
      [30, t('units.kilowatts', { value: '200' })],
      [50, t('units.megawatts', { value: '2' })],
      [100, t('units.megawatts', { value: '23' })],
      [200, t('units.megawatts', { value: '140' })],
    ];
    shown.forEach(([temperature, power]) => {
      slide(temperature, 'temperature');
      expect(live('fusionAtTemperature')).toBe(power);
      expect(gauge('power')).toBe(power);
      expect(slider.getAttribute('aria-valuetext')).toBe(gauge('temperature'));
    });
    expect(chip('moment', 'fullPower').getAttribute('aria-pressed')).toBe('false');
    store.getState().showMoment('clearing');
    expect(slider.value).toBe('15');
  });

  it('slows the collapse down to milliseconds', () => {
    mount('slip');
    expect(live('slipPace')).toBe(t('units.pace', { value: '500' }));
    store.getState().setPhase(30);
    expect(live('slipPace')).toBe(t('units.pace', { value: '2.5' }));
    store.getState().setEnding('clean');
    store.getState().setSpeed(1);
    store.getState().setPhase(32);
    expect(live('slipPace')).toBe(t('units.paceSeconds', { value: '1.3' }));
  });

  it('presses the chips that match the picture', () => {
    mount('slip');
    expect(ENDING.select(store.getState())).toBe('disruption');
    chip('moment', 'wallTouch').click();
    expect(store.getState().phase).toBe(MOMENTS.wallTouch);
    expect(chip('moment', 'wallTouch').getAttribute('aria-pressed')).toBe('true');
    chip('ending', 'clean').click();
    expect(store.getState()).toMatchObject({ phase: 28, playing: true, ending: 'clean' });
    expect(chip('moment', 'wallTouch').getAttribute('aria-pressed')).toBe('false');
    expect(chip('framing', 'section').getAttribute('aria-pressed')).toBe('false');
    chip('framing', 'section').click();
    expect(store.getState()).toMatchObject({ preset: 'sectionView', machine: 'half', phase: 28 });
    expect(chip('framing', 'section').getAttribute('aria-pressed')).toBe('true');
    chip('framing', 'closed').click();
    expect(store.getState()).toMatchObject({ preset: 'closedView', machine: 'closed' });
    expect(chip('framing', 'closed').getAttribute('aria-pressed')).toBe('true');
    expect(chip('framing', 'parted').getAttribute('aria-pressed')).toBe('false');
  });
});
