import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { mountActions } from '@core/ui/actions';
import { CYCLE_SECONDS, MOMENTS } from '../model';
import { createHoverboardStore } from '../state';
import type { HoverboardStore } from '../state';
import { CHAPTER_ACTIONS, MOTORS_REPLAY_S, MOTOR_STOP_WINDOW } from './actions';
import { mountHoverboardUi } from './mountChapters';
import { TEST_LOCALE, initTestLocale, isFilled } from './testing';
import PAGE from '../../chapters.html?raw';

const HOVER_S = 13;
const ON_PAD_S = 2;
const SHIFTED_S = 9.875;
const MID_BRAKE_S = 53.5;
const LIVE_READOUT_COUNT = 14;
const HEAVIEST_BATTERY_KG = 150;
const NO_GROUND_EFFECT = TEST_LOCALE.units.percentMore.replace('{{value}}', '0');

function text(selector: string): string | undefined {
  return document.querySelector(selector)?.textContent?.trim();
}

function readout(id: string): string | undefined {
  return text(`[data-readout="${id}"]`);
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
  let store: HoverboardStore;
  let dispose: () => void;

  beforeAll(() => initTestLocale());

  beforeEach(() => {
    document.body.innerHTML = PAGE;
    store = createHoverboardStore({ playing: false, phase: HOVER_S });
    dispose = mountHoverboardUi(document, store);
    mountActions(document, store, CHAPTER_ACTIONS);
  });

  afterEach(() => dispose());

  it('fills every live readout with a finished text', () => {
    const nodes = [...document.querySelectorAll('[data-readout]')];
    expect(nodes).toHaveLength(LIVE_READOUT_COUNT);
    nodes.forEach((node) => expect(isFilled(node.textContent), node.outerHTML).toBe(true));
  });

  it('reads lift per working motor, the air below and the ground effect', () => {
    expect([readout('liftEach'), readout('liftWake'), readout('liftGround')]).toEqual([
      '13 kgf',
      '27 m/s',
      NO_GROUND_EFFECT,
    ]);
    store.getState().setPhase(ON_PAD_S);
    expect(readout('liftGround')).not.toBe(NO_GROUND_EFFECT);
    expect(readout('liftEach')).not.toBe('13 kgf');
    click('moment', 'liftOff');
    expect(store.getState()).toMatchObject({ phase: MOMENTS.liftOff, playing: false });
  });

  it('reads no ground effect while the propellers give no thrust', () => {
    store.getState().setPhase(0);
    expect(readout('liftGround')).toBe(NO_GROUND_EFFECT);
    store.getState().setPhase(CYCLE_SECONDS);
    expect(readout('liftGround')).toBe(NO_GROUND_EFFECT);
  });

  it('follows the rider shift and the spread of the motors', () => {
    store.getState().setPhase(MOMENTS.liftOff - 1);
    expect([readout('balanceShift'), readout('balanceSpread')]).toEqual(['0 cm', '0.0 kgf']);
    store.getState().setPhase(SHIFTED_S);
    expect(readout('balanceShift')).toBe('4 cm');
    const spread = readout('balanceSpread');
    expect(spread).not.toBe('0.0 kgf');
    store.getState().setRiderKg(100);
    expect(readout('balanceSpread')).not.toBe(spread);
  });

  it('reads the tilt, the speed and the drag at the moments', () => {
    click('moment', 'cruising');
    expect([readout('movingTilt'), readout('movingSpeed'), readout('movingDrag')]).toEqual([
      '1.8° nose down',
      '29 km/h',
      '39 N',
    ]);
    click('moment', 'brakeStart');
    expect(readout('movingTilt')).toBe('1.8° nose down');
    store.getState().setPhase(MID_BRAKE_S);
    expect(readout('movingTilt')).toBe('13.3° nose up');
    click('moment', 'leanStart');
    expect(readout('movingSpeed')).toBe('0 km/h');
  });

  it('follows the battery slider, the rider and the motors', () => {
    expect(text('output[for="battery-mass"]')).toBe('30 kg');
    expect([
      readout('energyMass'),
      readout('energyPower'),
      readout('energyMinutes'),
      readout('energyRatio'),
    ]).toEqual(['130 kg', '28 kW', '9.3 min', '2.3 times the weight']);
    slide('battery-mass', 60);
    expect(store.getState().batteryKg).toBe(60);
    expect(text('output[for="battery-mass"]')).toBe('60 kg');
    expect([readout('energyMass'), readout('energyMinutes')]).toEqual(['160 kg', '13.7 min']);
    store.getState().setRiderKg(100);
    expect(readout('energyMass')).toBe('185 kg');
    const minutes = readout('energyMinutes');
    store.getState().setMotors('oneOut');
    expect(readout('energyMinutes')).not.toBe(minutes);
    expect(readout('energyRatio')).toBe('1.5 times the weight');
  });

  it('calls a board too heavy when its busiest motor would need more than full thrust', () => {
    slide('battery-mass', HEAVIEST_BATTERY_KG);
    expect(readout('energyMinutes')).not.toBe(TEST_LOCALE.units.tooHeavy);
    store.getState().setMotors('oneOut');
    expect([readout('energyPower'), readout('energyMinutes')]).toEqual([
      TEST_LOCALE.units.tooHeavy,
      TEST_LOCALE.units.tooHeavy,
    ]);
    expect(readout('energyRatio')).toBe('1.1 times the weight');
    slide('battery-mass', 60);
    expect(readout('energyMinutes')).not.toBe(TEST_LOCALE.units.tooHeavy);
  });

  it('replays the hover with one motor out', () => {
    const all = [readout('failureBusiest'), readout('failurePower')];
    click('motors', 'oneOut');
    expect(store.getState()).toMatchObject({
      motors: 'oneOut',
      phase: MOTORS_REPLAY_S,
      playing: true,
    });
    store.getState().pause();
    store.getState().setPhase(HOVER_S);
    expect([readout('failureBusiest'), readout('failurePower')]).not.toEqual(all);
    click('moment', 'motorStops');
    expect(store.getState()).toMatchObject({ phase: MOTOR_STOP_WINDOW.start, playing: true });
    expect(document.querySelector('[data-value="motorStops"]')?.getAttribute('aria-pressed')).toBe(
      'true',
    );
  });

  it('marks the pressed chips', () => {
    click('moment', 'cruising');
    const pressed = [...document.querySelectorAll('[data-action][aria-pressed="true"]')].map(
      (node) => `${node.getAttribute('data-action')}:${node.getAttribute('data-value')}`,
    );
    expect(pressed).toEqual(expect.arrayContaining(['moment:cruising', 'motors:all']));
    expect(pressed).not.toContain('moment:liftOff');
  });
});
