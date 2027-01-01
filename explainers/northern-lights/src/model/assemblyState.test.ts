import { describe, expect, it } from 'vitest';
import type { Inputs } from '../ids';
import { OPENING, assemblyStateOf, siderealAt } from './assemblyState';
import { REST_UNITS } from './clock';
import { CHURCHILL } from './scale';
import { viewOf } from './views';

const state = (change: Partial<Inputs> = {}, unit = 54) =>
  assemblyStateOf({ ...OPENING, ...change }, unit, true);

describe('the state of the scene', () => {
  it('opens in Churchill under the breakup', () => {
    const { view, sight, place, burst, light } = state({}, REST_UNITS.curtains);
    expect([sight, view]).toEqual(['ground', 'sky']);
    expect(place.site.latitude).toBeCloseTo(CHURCHILL.latitude, 1);
    expect(burst.kilorayleigh).toBeGreaterThan(200);
    expect(light).toEqual({ energyKeV: null, filter: 'all', gain: 1 });
  });

  it('shows the same moment in all three worlds', () => {
    const [ground, orbit, field] = (['ground', 'orbit', 'field'] as const).map((sight) =>
      state({ sight }, 44),
    );
    [orbit, field].forEach((other) => {
      expect(other.seconds).toBe(ground.seconds);
      expect(other.burst).toEqual(ground.burst);
      expect(other.arcs).toEqual(ground.arcs);
      expect(other.tail).toEqual(ground.tail);
    });
  });

  it('carries a northward field through to the sky', () => {
    const north = state({ imf: 'north' }, 60);
    expect(north.wind.south).toBe(false);
    expect(north.tail.cut).toBe(0);
    expect(north.burst).toEqual(state({}, 0).burst);
  });

  it('hands the choices of the reader on', () => {
    expect(state({ energyStep: 0 }).light.energyKeV).toBe(0.3);
    expect(state({ standKm: 300 }).place.standKm).toBe(300);
    expect(state({ windKms: 900 }).wind.noseRe).toBeLessThan(9);
    expect(state({ kp: 9 }).ring).toMatchObject({ kp: 9, night: false });
    expect(state({ view: { lines: true, labels: true } }).lines).toBe(true);
  });

  it('turns the stars once in a day of the stars', () => {
    expect(siderealAt(86_164) - siderealAt(0)).toBeCloseTo(360, 1);
  });
});

describe('the camera view', () => {
  const orbit: Inputs = { ...OPENING, sight: 'orbit' };

  it.each<[string, Inputs, string]>([
    ['the ground', OPENING, 'sky'],
    ['orbit in chapter one', orbit, 'bay'],
    ['orbit in the chapter of colours', { ...orbit, preset: 'colours' }, 'curtain'],
    ['a filter in any chapter', { ...orbit, preset: 'watch', filter: 'red' }, 'curtain'],
    ['an energy in any chapter', { ...orbit, energyStep: 4 }, 'curtain'],
    ['orbit in the chapter of the ring', { ...orbit, preset: 'ring' }, 'ring'],
    ['a storm in any chapter', { ...orbit, preset: 'colours', kp: 9 }, 'ring'],
    ['a city in any chapter', { ...orbit, turned: true }, 'ring'],
    [
      'the field in the chapter of the tail',
      { ...OPENING, sight: 'field', preset: 'tail' },
      'tail',
    ],
    ['the field elsewhere', { ...OPENING, sight: 'field' }, 'whole'],
  ])('for %s', (_name, inputs, view) => {
    expect(viewOf(inputs)).toBe(view);
  });
});
