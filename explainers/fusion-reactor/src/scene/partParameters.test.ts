import { DirectionalLight, Scene } from 'three';
import { describe, expect, it } from 'vitest';
import { machineAt, openingFromClosed, settledAt, shotAt } from '../model';
import { fusionReactorLight } from './lighting';
import {
  hasVisibleLegs,
  hasVisiblePlasma,
  isInChamber,
  plasmaLight,
  plasmaParameters,
  shownMachine,
  wallContact,
} from './partParameters';

const VIEW = { magnets: false, plasma: true, fieldLines: false, particles: false, labels: true };
const EYE = { x: 2.28, y: 0.25, z: 0.75 };
const shot = (phase: number, ending: 'clean' | 'disruption' = 'disruption') =>
  shotAt(phase, { twist: null, ending });

describe('part parameters', () => {
  it('collapses only when the plasma slips', () => {
    expect(plasmaParameters(shot(26), 1).collapse).toBe(0);
    expect(plasmaParameters(shot(32), 1).collapse).toBeCloseTo(0.4);
    expect(plasmaParameters(shot(34), 1).collapse).toBe(1);
    expect(plasmaParameters(shot(32, 'clean'), 1).collapse).toBe(0);
  });

  it('follows the first light and ends as a thin ring', () => {
    const formed = plasmaParameters(shot(20), 1);
    expect(formed).toMatchObject({ startUp: 0, clearness: 1, edge: 1, size: 1, lean: 0, legs: 1 });
    expect(plasmaParameters(shot(5), 1).startUp).toBeGreaterThan(1);
    expect(plasmaParameters(shot(11), 1).bands).toBeCloseTo(1);
    expect(plasmaParameters(shot(34, 'clean'), 1).size).toBeLessThan(0.5);
    expect(plasmaLight(shot(36, 'clean')).dim).toBe(0);
  });

  it('names the plasma and its legs only while they shine', () => {
    expect([20, 27].every((phase) => hasVisiblePlasma(shot(phase)))).toBe(true);
    expect([3, 34, 36].some((phase) => hasVisiblePlasma(shot(phase)))).toBe(false);
    expect([3, 35.5, 36].some((phase) => hasVisiblePlasma(shot(phase, 'clean')))).toBe(false);
    expect(hasVisibleLegs(shot(20))).toBe(true);
    expect([30, 34].some((phase) => hasVisibleLegs(shot(phase)))).toBe(false);
    expect(hasVisibleLegs(shot(35, 'clean'))).toBe(false);
  });

  it('leans a plasma that never forms outward', () => {
    const lost = shotAt(20, { twist: 0, ending: 'clean' });
    expect(plasmaParameters(lost, 1)).toMatchObject({ lean: 1, edge: 0 });
  });

  it('puts the heat where the plasma touches the wall', () => {
    expect(wallContact(shot(32)).height).toBeGreaterThan(0);
    expect(wallContact(shot(32)).level).toBeGreaterThan(wallContact(shot(36)).level);
    expect(wallContact(shot(36)).level).toBeGreaterThan(0);
  });

  it('warms the upper wall only when the plasma arrives there', () => {
    const before = wallContact(shot(26.95));
    const after = wallContact(shot(27.05));
    expect(after.height).toBe(before.height);
    expect(after.level).toBeCloseTo(before.level);
    expect(wallContact(shot(29.6)).level).toBeCloseTo(0);
    expect(wallContact(shot(30.5)).height).toBeGreaterThan(0);
    expect(wallContact(shot(30.5)).level).toBeGreaterThan(before.level);
  });

  it('shows the ring whole while the magnets are hidden', () => {
    const moving = machineAt({ ...openingFromClosed('parted'), elapsed: 1.3 });
    expect(shownMachine(moving, true).ringMask).toBe(0);
    expect(shownMachine(moving, false).ringMask).toBe(1);
    expect(shownMachine(machineAt(settledAt('parted')), true).gap).toBeCloseTo(1);
  });

  it('knows the chamber from the hall', () => {
    const machine = 'closed';
    const covered = { ...VIEW, magnets: true };
    expect(isInChamber(EYE, { view: VIEW, machine })).toBe(true);
    expect(isInChamber(EYE, { view: covered, machine })).toBe(true);
    expect(isInChamber(EYE, { view: covered, machine: 'parted' })).toBe(false);
    expect(isInChamber({ x: 0, y: 3, z: 9 }, { view: VIEW, machine })).toBe(false);
  });
});

describe('reactor light', () => {
  it('turns the hall lights off inside the chamber and gives them back', () => {
    const light = () => new DirectionalLight('#ffffff', 1);
    const lighting = { key: light(), fill: light(), rim: light() };
    const scene = new Scene();
    const reactor = fusionReactorLight(lighting, scene);
    const state = { shot: shot(20), view: VIEW, machine: 'closed' } as const;
    reactor.follow(EYE, state, 1);
    expect(lighting.key.intensity).toBe(0);
    reactor.follow({ x: 0, y: 3, z: 9 }, state, 0);
    expect(lighting.key.intensity).toBeGreaterThan(1);
    reactor.restore();
    expect(lighting.key.intensity).toBe(1);
    expect(scene.environmentIntensity).toBe(1);
  });
});
