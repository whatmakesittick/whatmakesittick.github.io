import { describe, expect, it } from 'vitest';
import type { AssemblyState } from '../ids';
import { OPENING, assemblyStateOf } from '../model/assemblyState';
import { unitOf } from '../model/clock';
import { headHeightM } from '../model/funnel';
import { edgeAt, outlineOf } from './outline';

function stateIn(preset: 'funnel' | 'end' | 'house', unit = unitOf('cone')): AssemblyState {
  return assemblyStateOf({ ...OPENING, preset }, unit);
}

describe('the outline of the funnel', () => {
  it('runs from the ground to the wall cloud and gets wider on the way', () => {
    const state = stateIn('funnel');
    const rings = outlineOf(state);
    expect(rings[0].at[1]).toBe(0);
    expect(rings[0].radiusM).toBeCloseTo(state.tornado.footM / 2);
    expect(rings.at(-1)?.at[1]).toBeCloseTo(headHeightM(state.storm.baseM));
    rings
      .slice(1)
      .forEach(({ radiusM }, below) => expect(radiusM).toBeGreaterThan(rings[below].radiusM));
  });

  it('is not there without a funnel, nor where the funnel is not the subject', () => {
    expect(outlineOf(stateIn('funnel', 0))).toEqual([]);
    expect(outlineOf(stateIn('house'))).toEqual([]);
  });

  it('is that of the ring of air and of the speed written below it', () => {
    const state = assemblyStateOf({ ...OPENING, preset: 'spin', ringM: 600 }, unitOf('cone'));
    const rings = outlineOf(state);
    expect(rings.map(({ radiusM }) => radiusM)).toEqual([600, 600, 600]);
    expect(rings[0].at[1]).toBeLessThan(0);
    expect(rings.slice(1).map(({ at }) => at[1])).toEqual([0, state.ring?.highM]);
  });

  it('moves only the names of the funnel to the edge', () => {
    const state = stateIn('funnel');
    expect(edgeAt('funnel', state, 300)).toBeGreaterThan(state.tornado.footM / 2);
    expect(edgeAt('wallCloud', state, 300)).toBe(0);
    expect(edgeAt('funnel', stateIn('house'), 300)).toBe(0);
  });
});
