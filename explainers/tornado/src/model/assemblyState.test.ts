import { describe, expect, it } from 'vitest';
import type { AssemblyState, TornadoInputs } from '../ids';
import { OPENING, assemblyStateOf, shownOf } from './assemblyState';
import { REST_UNITS, unitOf } from './clock';
import { RIDE_TOTAL_S } from './ride';
import { CHEYENNE_KM } from './radar';

function stateOf(change: Partial<TornadoInputs>, unit?: number): AssemblyState {
  const inputs = { ...OPENING, ...change };
  return assemblyStateOf(inputs, unit ?? REST_UNITS[inputs.preset]);
}

function shown(change: Partial<TornadoInputs>) {
  return shownOf({ ...OPENING, ...change });
}

describe('assemblyStateOf', () => {
  it('opens with the whole storm and the thin tornado under it', () => {
    const state = stateOf({});
    expect(state).toMatchObject({ view: 'whole', shown: 'clock', phase: 'funnel', glass: 0 });
    expect(state.storm.form).toBe(1);
    expect(state.tornado.reach).toBe(1);
    expect([state.ring, state.house, state.ride]).toEqual([null, null, null]);
    expect(state.air).toMatchObject({ shown: 0, ladder: true });
  });

  it('sends every slider to the thing it changes', () => {
    expect(stateOf({ shearMs: 8 }).storm.form).toBe(0);
    expect(stateOf({ preset: 'spin', ringM: 230 }).ring?.highM).toBe(1000);
    expect(stateOf({ preset: 'funnel', spreadC: 12 }).storm.baseM).toBe(1500);
    expect(stateOf({ preset: 'inside', swirl: 90 }).tornado.split).toBeGreaterThan(0.5);
    expect(stateOf({ preset: 'house', gustKmh: 250 }).house).toEqual({ gustKmh: 250, degree: 8 });
    expect(stateOf({ preset: 'radar', radarKm: 200 }).radar.centreM).toBeGreaterThan(4000);
  });

  it('keeps what a slider does in its own chapter', () => {
    const everything = { shearMs: 8, ringM: 300, spreadC: 14, swirl: 90, gustKmh: 300 } as const;
    const elsewhere = stateOf({ ...everything, preset: 'end' });
    expect(elsewhere.storm).toEqual(stateOf({ preset: 'end' }).storm);
    expect(elsewhere.tornado).toEqual(stateOf({ preset: 'end' }).tornado);
    expect(stateOf({ preset: 'end', radarKm: 200 }).radar.distanceKm).toBe(CHEYENNE_KM);
  });

  it('carries the switches in every chapter', () => {
    (['storm', 'house', 'end'] as const).forEach((preset) => {
      const on = stateOf({ preset, view: { clouds: false, air: true, radar: true, labels: true } });
      expect([on.glass, on.air.shown, on.radar.ground]).toEqual([1, 1, true]);
      const off = stateOf({ preset, view: { ...OPENING.view, clouds: true } });
      expect([off.glass, off.air.shown, off.radar.ground]).toEqual([0, 0, false]);
      expect(off.radar.slab).toBe(false);
    });
    const { slab, ground } = stateOf({
      preset: 'radar',
      view: { ...OPENING.view, radar: true },
    }).radar;
    expect([slab, ground]).toEqual([true, false]);
  });
});

describe('the state on the opening ride', () => {
  const ride = (seconds: number | null) =>
    assemblyStateOf(
      { ...OPENING, view: { clouds: false, air: true, radar: true, labels: true } },
      unitOf('cone'),
      seconds,
    );

  it('shows the storm as a camera would see it', () => {
    const state = ride(4);
    expect([state.ride, state.glass, state.air.shown, state.radar.ground]).toEqual([
      4,
      0,
      0,
      false,
    ]);
    expect([ride(null).glass, ride(null).air.shown]).toEqual([1, 1]);
  });

  it('turns the storm at its real speed near the tornado and quickens it on the way out', () => {
    expect(ride(4).pace).toEqual({ storm: 1, tornado: 1 });
    expect(ride(11).pace.storm).toBeGreaterThan(5);
    expect(ride(RIDE_TOTAL_S).pace).toEqual(ride(null).pace);
  });
});

describe('what the gauge speaks of', () => {
  it('is the day while nothing is changed, and while the clock runs', () => {
    (['storm', 'funnel', 'inside', 'end', 'radar'] as const).forEach((preset) =>
      expect(shown({ preset })).toBe('clock'),
    );
    expect(shown({ held: false, shearMs: 8 })).toBe('clock');
    expect(stateOf({ held: false, shearMs: 8 }, unitOf('cone')).storm.form).toBe(1);
  });

  it('is the thought experiment as soon as a slider leaves the day', () => {
    expect(shown({ shearMs: 8 })).toBe('otherStorm');
    expect(shown({ preset: 'spin' })).toBe('ring');
    expect(shown({ preset: 'funnel', spreadC: 12 })).toBe('drierAir');
    expect(shown({ preset: 'funnel', spreadC: 6 })).toBe('damperAir');
    expect(shown({ preset: 'inside', swirl: 10 })).toBe('ownVortex');
    expect(shown({ preset: 'inside', stand: 'compare', record: 'elReno' })).toBe('elReno');
    expect(shown({ preset: 'house' })).toBe('house');
  });
});
