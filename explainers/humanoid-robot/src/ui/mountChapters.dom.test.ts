import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { t } from '@core/i18n';
import { toDegrees, toRadians } from '@core/math';
import { mountActions } from '@core/ui/actions';
import { FIT_KEYS, MOMENTS } from '../model';
import { createHumanoidRobotStore, liveReading } from '../state';
import type { HumanoidRobotStore } from '../state';
import { CHAPTER_ACTIONS } from './actions';
import { formatLead } from './format';
import { mountRobotUi } from './mountChapters';
import { SLIPPING_TONE } from './readouts';
import { CHAPTER_MARKUP, TEST_LOCALE, initTestLocale, isFilled } from './testing';

const READOUT_IDS = [
  'kneeTurns',
  'kneeLinkPush',
  'kneeLeverPush',
  'walkFeet',
  'walkLead',
  'fingerClose',
  'fitGrip',
  'fitNeed',
];

const { units } = TEST_LOCALE;
const WALK_S = 4.2;
const BENT_DEG = 90;
const NEARLY_STRAIGHT_DEG = 10;
const SLIPPING_S = 11.4;
const NUMBER = /\d+(?:\.\d+)?/;

function readout(id: string): string | null | undefined {
  return document.querySelector(`[data-readout="${id}"]`)?.textContent;
}

function numberIn(id: string): number {
  return Number(NUMBER.exec(readout(id) ?? '')?.[0]);
}

function chip(action: string, value: string): HTMLElement {
  const element = document.querySelector<HTMLElement>(
    `[data-action="${action}"][data-value="${value}"]`,
  );
  if (!element) throw new Error(`No ${action} chip ${value}`);
  return element;
}

function slider(): HTMLInputElement {
  const element = document.querySelector<HTMLInputElement>('[data-control="kneeBend"]');
  if (!element) throw new Error('No knee bend slider');
  return element;
}

function slide(value: number): void {
  slider().value = String(value);
  slider().dispatchEvent(new Event('input', { bubbles: true }));
}

function output(): string | null | undefined {
  return document.querySelector('output[for="knee-bend"]')?.textContent;
}

describe('humanoid robot chapter widgets', () => {
  let store: HumanoidRobotStore;
  let unmount = () => {};
  beforeAll(() => initTestLocale());
  afterEach(() => {
    unmount();
    document.body.replaceChildren();
  });

  function mount(phase = WALK_S) {
    document.body.innerHTML = CHAPTER_MARKUP;
    store = createHumanoidRobotStore({ phase, playing: false });
    unmount = mountRobotUi(document, store);
    mountActions(document, store, CHAPTER_ACTIONS);
  }

  it('fills every live readout', () => {
    mount();
    READOUT_IDS.forEach((id) => expect(isFilled(readout(id)), id).toBe(true));
  });

  it('shows the live right knee on the slider until the reader bends it', () => {
    mount(MOMENTS.crouched);
    const live = Math.round(toDegrees(liveReading(store.getState()).knee.angle));
    expect(output()).toBe(t('units.degrees', { value: String(live) }));
    expect(Number(slider().value)).toBe(live);
    store.getState().setPhase(MOMENTS.kneeFlex);
    const standing = Math.round(toDegrees(liveReading(store.getState()).knee.angle));
    expect(output()).toBe(t('units.degrees', { value: String(standing) }));
  });

  it('bends both knees in radians from a slider in degrees and parts the two pushes', () => {
    mount();
    store.getState().play();
    slide(BENT_DEG);
    expect(store.getState().kneeBend).toBeCloseTo(toRadians(BENT_DEG), 9);
    expect(store.getState().playing).toBe(false);
    expect(output()).toBe(t('units.degrees', { value: String(BENT_DEG) }));
    const bentLever = numberIn('kneeLeverPush');
    const bentLink = numberIn('kneeLinkPush');
    expect(numberIn('kneeTurns')).toBeGreaterThan(0);
    slide(NEARLY_STRAIGHT_DEG);
    expect(numberIn('kneeLeverPush')).toBeLessThan(bentLever);
    expect(Math.abs(numberIn('kneeLinkPush') - bentLink)).toBeLessThan(bentLink / 2);
    store.getState().play();
    expect(store.getState().kneeBend).toBeNull();
  });

  it('names the feet on the floor and the lead of the centre of mass', () => {
    mount(MOMENTS.kneeFlex);
    expect(readout('walkFeet')).toBe(units.feetBoth);
    const { balance } = liveReading(store.getState());
    expect(readout('walkLead')).toBe(formatLead(balance.lead));
  });

  it('switches the gait and the grip from the chips and colours a slipping squeeze', () => {
    mount(SLIPPING_S);
    const squeeze = document.querySelector<HTMLElement>('[data-readout="fitGrip"]');
    expect(readout('fitGrip')).toBe(t('units.newtons', { value: '27' }));
    expect(squeeze?.style.getPropertyValue('--tone')).not.toBe(SLIPPING_TONE);
    chip('grip', 'light').click();
    expect(store.getState()).toMatchObject({ grip: 'light', playing: true });
    expect(chip('grip', 'light').getAttribute('aria-pressed')).toBe('true');
    store.getState().pause();
    store.getState().setPhase(SLIPPING_S);
    expect(readout('fitGrip')).toBe(t('units.newtons', { value: '20' }));
    expect(readout('fitNeed')).toBe(t('units.newtons', { value: '21' }));
    expect(squeeze?.style.getPropertyValue('--tone')).toBe(SLIPPING_TONE);
    store.getState().setPhase(FIT_KEYS.liftSlip + 1);
    expect(squeeze?.style.getPropertyValue('--tone')).not.toBe(SLIPPING_TONE);
    expect(readout('fitGrip')).toBe(units.emptyHand);
    expect(readout('fitNeed')).toBe(units.emptyHand);
    chip('gait', 'flat').click();
    expect(store.getState().gait).toBe('flat');
  });

  it('shows an empty hand once the part is fitted', () => {
    mount(MOMENTS.kneeFlex);
    expect(readout('fitGrip')).toBe(units.emptyHand);
    expect(readout('fitNeed')).toBe(units.emptyHand);
    store.getState().setPhase(MOMENTS.upperSeated);
    expect(readout('fitNeed')).toBe(t('units.newtons', { value: '18' }));
  });

  it('pauses on every moment chip and presses it', () => {
    mount();
    store.getState().play();
    ['kneeFlex', 'awake'].forEach((moment) => {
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
    store.getState().applyPreset('fit');
    store.getState().setPhase(FIT_KEYS.upperSeated);
    expect(chip('framing', 'bay').getAttribute('aria-pressed')).toBe('true');
    chip('framing', 'eye').click();
    expect(store.getState()).toMatchObject({ preset: 'eyeView', phase: FIT_KEYS.upperSeated });
    expect(chip('framing', 'eye').getAttribute('aria-pressed')).toBe('true');
    expect(chip('framing', 'bay').getAttribute('aria-pressed')).toBe('false');
  });
});
