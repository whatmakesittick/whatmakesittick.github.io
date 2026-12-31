import { afterAll, describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import type { AssemblyState, PartId } from '../../ids';
import { COLUMNS, toUnits, windDirection } from '../../model';
import { buildPlume } from './plume';
import { createPartContext } from './testing';

const context = createPartContext();
const REST = { fountainM: 0, domeM: 0, spill: 0, flame: 0, glow: 0 };
const NOON = [0, 1, 0] as const;

afterAll(() => context.tracker.dispose());

function stateOf(changes: Partial<AssemblyState>): AssemblyState {
  return {
    look: 'whole',
    view: 'downwindSw',
    wind: 'trade',
    column: null,
    plume: { strength: 1, topM: 3000 },
    vents: { south: REST, north: REST },
    sun: { direction: NOON, elevationDeg: 90 },
    show: { cloud: true, ground: false },
    tilt: 0,
    ...changes,
  } as unknown as AssemblyState;
}

describe('plume', () => {
  const plume = buildPlume(context);

  function labelAt(id: PartId, changes: Partial<AssemblyState>): Vector3 {
    const state = stateOf(changes);
    context.air.setState(state);
    plume.setState(state);
    return context.anchors.get(id)!.getWorldPosition(new Vector3());
  }

  it('carries its label along the wind in the views from above', () => {
    (['trade', 'southwest'] as const).forEach((wind) => {
      const way = new Vector3(...windDirection(wind));
      expect(labelAt('plume', { wind }).dot(way)).toBeGreaterThan(10);
    });
    expect(labelAt('plume', { view: 'summit' as AssemblyState['view'] }).x).toBe(-1);
  });

  it('keeps the name of a column on its stem', () => {
    (['helens', 'pinatubo'] as const).forEach((column) => {
      const top = toUnits(COLUMNS[column].topM);
      const { y } = labelAt(column, { column });
      expect(y).toBeGreaterThan(top / 2);
      expect(y).toBeLessThan(top);
    });
  });

  it('is hidden when the cloud is switched off', () => {
    const state = stateOf({ show: { cloud: false, ground: false } as AssemblyState['show'] });
    plume.setState(state);
    expect(plume.mesh.visible).toBe(false);
  });
});
