import { describe, expect, it } from 'vitest';
import type { AssemblyState, VolcanoInputs } from '../ids';
import { OPENING, assemblyStateOf } from './assemblyState';
import { speedOf } from './launch';

function stateAt(change: Partial<VolcanoInputs>, unit: number): AssemblyState {
  return assemblyStateOf({ ...OPENING, ...change }, unit);
}

describe('assemblyStateOf', () => {
  it('opens at dusk with both fountains over the open block', () => {
    const state = stateAt({}, 72);
    expect(state).toMatchObject({ view: 'depths', look: 'cut', phase: 'fountain', rising: 1 });
    expect(state.sun.elevationDeg).toBeLessThan(0);
    expect(state.vents.south.fountainM).toBeGreaterThan(200);
    expect(state.vents.north.fountainM).toBeGreaterThan(150);
    expect([state.froth, state.piece, state.column, state.tower]).toEqual([
      null,
      null,
      null,
      false,
    ]);
  });

  it('sends the south fountain to the height of the chosen speed', () => {
    const { vents } = stateAt({ preset: 'height', launchMs: speedOf(538) }, 59);
    expect(vents.south.fountainM).toBeCloseTo(538, 6);
    expect(vents.north.fountainM).toBeLessThan(335);
  });

  it('shows the tower only in its own chapter', () => {
    expect(stateAt({ preset: 'height' }, 59).tower).toBe(true);
    expect(stateAt({ preset: 'height', tower: 'hide' }, 59).tower).toBe(false);
    expect(stateAt({ preset: 'others' }, 59).tower).toBe(false);
  });

  it('opens the close-up only on the ride up the pipe', () => {
    expect(stateAt({ preset: 'gas', depthM: 200 }, 55).froth).toMatchObject({
      depthM: 200,
      torn: true,
    });
    expect(stateAt({ preset: 'gas', depthM: 200 }, 20).froth).toBeNull();
  });

  it('drops a piece only while something falls', () => {
    expect(stateAt({ preset: 'fallout', piece: 90 }, 55).piece).toMatchObject({
      kind: 'hair',
      onBlock: false,
    });
    expect(stateAt({ preset: 'fallout' }, 20).piece).toBeNull();
  });

  it('swaps the cloud for the ash column of another volcano', () => {
    expect(stateAt({ preset: 'others', volcano: 'helens' }, 72)).toMatchObject({
      column: 'helens',
      show: { cloud: false },
    });
    expect(stateAt({ preset: 'others' }, 72)).toMatchObject({
      column: null,
      show: { cloud: true },
    });
  });
});
