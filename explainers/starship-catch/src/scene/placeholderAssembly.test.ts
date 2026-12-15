import { describe, expect, it } from 'vitest';
import { runNow } from '@core/scene/pacing';
import { ANCHOR_IDS, PART_IDS, REGION_IDS } from '../ids';
import type { AssemblyState } from '../ids';
import { BOOSTER } from '../model/layout';
import { runAt } from '../model/run';
import { createAssembly } from './assembly';
import type { AssemblyResources } from './assembly';

function stateAt(phase: number): AssemblyState {
  return {
    phase,
    playing: true,
    run: runAt(phase),
    view: { forces: true, path: true, arms: false, labels: true },
  };
}

describe('placeholder assembly', () => {
  const assembly = runNow(createAssembly({} as AssemblyResources, stateAt(48)));

  it('anchors every part, anchor and region', () => {
    PART_IDS.forEach((id) => expect(assembly.labelAnchors().has(id)).toBe(true));
    ANCHOR_IDS.forEach((id) => expect(assembly.anchor(id)).toBeDefined());
    REGION_IDS.forEach((id) => expect(assembly.region(id).isEmpty()).toBe(false));
  });

  it('follows the run through both vehicles', () => {
    [0, 36, 58, 69.5, 86, 105].forEach((phase) => {
      assembly.setState(stateAt(phase));
      expect(assembly.chaseTarget().span).toBeGreaterThan(0);
    });
  });

  it('puts the beam anchor at the hanging booster catch points', () => {
    assembly.setState(stateAt(60));
    expect(assembly.anchor('beam').position.y).toBeCloseTo(
      assembly.anchor('catchPoint').position.y,
      6,
    );
    expect(assembly.chaseTarget().span).toBe(BOOSTER.height);
  });

  it('keeps drawing while engines burn', () => {
    assembly.setState(stateAt(36));
    expect(assembly.update(0.016, 200)).toBe(true);
    assembly.setState(stateAt(63));
    expect(assembly.update(0.016, 200)).toBe(false);
    assembly.dispose();
  });
});
