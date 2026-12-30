import { describe, expect, it } from 'vitest';
import type { CameraView, Inputs } from '../ids';
import { OPENING, assemblyStateOf } from './assemblyState';
import { EVENTS } from './months';

type Change = Partial<Inputs>;

const TRACK = { ...OPENING.view, track: true };

function viewAt(change: Change, unit: number): CameraView {
  return assemblyStateOf({ ...OPENING, ...change }, unit).view;
}

describe('assemblyStateOf', () => {
  it('builds only the reading of the sight', () => {
    const built = (change: Change) => {
      const { space, ground, sun } = assemblyStateOf({ ...OPENING, ...change }, 50);
      return [space, ground, sun].map((reading) => reading !== null);
    };
    expect(built({})).toEqual([true, false, false]);
    expect(built({ sight: 'ground' })).toEqual([false, true, false]);
    expect(built({ sight: 'sun' })).toEqual([false, false, true]);
  });

  it('opens with the spot over the Strait and the Moon at its true distance', () => {
    const { space, view } = assemblyStateOf(OPENING, 26);
    expect(view).toBe('shadow');
    expect(space?.spot?.latitude).toBeCloseTo(35.7, 1);
    expect(space?.moon.distance).toBeCloseTo(56.03, 1);
    expect([space?.pin, space?.probe, space?.months]).toEqual([null, null, null]);
  });

  it('carries the pin, the marker and the month', () => {
    const pinned = assemblyStateOf({ ...OPENING, pinned: true, place: 'kyiv' }, 40.3);
    expect(pinned.space?.pin?.place).toBe('kyiv');
    const probe = assemblyStateOf({ ...OPENING, probeKm: 1000 }, 50);
    expect(probe.space?.probe?.covered).toBeCloseTo(0.67, 2);
    const month = assemblyStateOf({ ...OPENING, preset: 'months', event: 'may6' }, 50);
    expect(month.space?.months).toMatchObject({ chosen: 'may6', ring: 1 });
    expect(month.ut).toBe(EVENTS.may6.nearestUt);
    const later = assemblyStateOf({ ...OPENING, preset: 'months', event: 'may6' }, 100);
    expect(later.space?.months?.ring).toBe(0);
  });
});

describe('views', () => {
  it.each<[CameraView, Change, number]>([
    ['shadow', {}, 26],
    ['far', { distance: 'true' }, 26],
    ['months', { preset: 'months' }, 50],
    ['months', { event: 'oct29' }, 50],
    ['probe', { probeKm: 500 }, 50],
    ['place', { pinned: true, place: 'paris', preset: 'track' }, 30],
    ['spot', { preset: 'track' }, 11.6],
    ['spot', { view: TRACK }, 60],
    ['globe', { preset: 'track' }, 5],
    ['globe', { preset: 'track' }, 95],
    ['horizon', { sight: 'ground' }, 22],
    ['floor', { sight: 'ground', gaze: 'floor' }, 22],
    ['disc', { sight: 'sun', preset: 'corona' }, 20],
    ['edge', { sight: 'sun', preset: 'corona' }, 37],
    ['crown', { sight: 'sun', preset: 'corona' }, 39.5],
    ['crown', { sight: 'sun', preset: 'corona' }, 59.5],
    ['edge', { sight: 'sun', preset: 'corona' }, 65],
    ['disc', { sight: 'sun', preset: 'corona' }, 90],
    ['disc', { sight: 'sun', preset: 'discs', place: 'luxor' }, 50],
    ['disc', { sight: 'sun', place: 'kyiv' }, 50],
    ['disc', { sight: 'sun', moonKm: 380_000 }, 50],
  ])('is %s for %o at %d', (view, change, unit) => {
    expect(viewAt(change, unit)).toBe(view);
  });
});
