import { describe, expect, it } from 'vitest';
import { runNow } from '@core/scene/pacing';
import { ANCHOR_IDS, PART_IDS, REGION_IDS } from '../ids';
import type { AssemblyState, MotorsChoice } from '../ids';
import { batteryAt, flightAt } from '../model';
import { createAssembly } from './assembly';
import type { AssemblyResources } from './assembly';

function stateAt(phase: number, motors: MotorsChoice = 'all'): AssemblyState {
  return {
    phase,
    playing: true,
    flight: flightAt(phase, 75, motors),
    battery: batteryAt(phase, 75, motors),
    riderKg: 75,
    motors,
    view: { airflow: true, forces: true, centreOfMass: true, labels: true },
  };
}

describe('placeholder assembly', () => {
  const assembly = runNow(createAssembly({} as AssemblyResources, stateAt(6)));

  it('anchors every part, anchor and region', () => {
    PART_IDS.forEach((id) => expect(assembly.labelAnchors().has(id)).toBe(true));
    ANCHOR_IDS.forEach((id) => expect(assembly.anchor(id)).toBeDefined());
    REGION_IDS.forEach((id) => expect(assembly.region(id).isEmpty()).toBe(false));
  });

  it('follows the board down the gorge', () => {
    [0, 13, 37, 53.5, 68].forEach((phase) => {
      assembly.setState(stateAt(phase, 'oneOut'));
      const board = assembly.region('board');
      expect(board.containsPoint(assembly.anchor('board').position)).toBe(true);
      expect(assembly.chaseTarget().position).toEqual(flightAt(phase, 75, 'oneOut').position);
    });
  });

  it('keeps moving while the propellers turn and rests after spin-down', () => {
    assembly.setState(stateAt(30));
    expect(assembly.update(0.016, 10)).toBe(true);
    assembly.setState(stateAt(68));
    expect(assembly.update(0.016, 10)).toBe(false);
    assembly.dispose();
  });
});
