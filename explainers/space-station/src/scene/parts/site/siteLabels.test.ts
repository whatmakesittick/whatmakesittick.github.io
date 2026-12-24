import { Group, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { repairAt } from '../../../model/repair';
import { oldModuleAt, spareModuleAt } from './modules';
import { placeSiteAnchors } from './siteLabels';

function pumpLabelAt(phase: number): Vector3 {
  const marks = placeSiteAnchors(new Group());
  const repair = repairAt(phase);
  marks.update({ phase, repair }, { old: oldModuleAt(repair), spare: spareModuleAt(repair) });
  return marks.labels.get('pumpModule')?.position.clone() ?? new Vector3();
}

describe('the label of the pump module', () => {
  it('names the module at work, the new one after the swap', () => {
    expect(pumpLabelAt(120).distanceTo(pumpLabelAt(20))).toBeLessThan(0.01);
  });

  it('goes along with the old one on its way out', () => {
    expect(pumpLabelAt(84).distanceTo(pumpLabelAt(20))).toBeGreaterThan(1);
  });
});
