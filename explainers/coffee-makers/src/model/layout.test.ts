import { Vector3 } from 'three';
import type { Box3 } from 'three';
import { describe, expect, it } from 'vitest';
import { regionFromSpec } from '@core/scene/regions';
import { BED_REGIONS, CUP_REGIONS, MACHINE_IDS, MACHINE_PARTS } from '../ids';
import type { MachineId, PartId, RegionId } from '../ids';
import {
  BED_PARTS,
  COUNTER,
  CUP_PARTS,
  PART_POSITIONS,
  REGION_SPECS,
  worldFootprint,
  worldPoint,
} from './layout';

const ROUNDING_M = 1e-9;

function region(id: RegionId): Box3 {
  return regionFromSpec(REGION_SPECS[id]).expandByScalar(ROUNDING_M);
}

function partPoint(machine: MachineId, part: PartId): Vector3 {
  return new Vector3(...worldPoint(machine, PART_POSITIONS[part]));
}

describe('layout', () => {
  it('encloses each machine and all its parts in its region', () => {
    MACHINE_IDS.forEach((machine) => {
      const box = region(machine);
      expect(box.containsBox(regionFromSpec(worldFootprint(machine)))).toBe(true);
      MACHINE_PARTS[machine].forEach((part) =>
        expect(box.containsPoint(partPoint(machine, part))).toBe(true),
      );
      expect(region('counter').containsBox(box)).toBe(true);
    });
  });

  it('encloses the bed parts in the bed regions and the vessels in the cup regions', () => {
    MACHINE_IDS.forEach((machine) => {
      BED_PARTS[machine].forEach((part) =>
        expect(region(BED_REGIONS[machine]).containsPoint(partPoint(machine, part))).toBe(true),
      );
      CUP_PARTS[machine].forEach((part) =>
        expect(region(CUP_REGIONS[machine]).containsPoint(partPoint(machine, part))).toBe(true),
      );
    });
  });

  it('keeps the machines apart on the counter', () => {
    const boxes = MACHINE_IDS.map((machine) => regionFromSpec(worldFootprint(machine)));
    boxes.forEach((box, index) =>
      boxes.slice(index + 1).forEach((other) => expect(box.intersectsBox(other)).toBe(false)),
    );
    boxes.forEach((box) => {
      expect(box.min.x).toBeGreaterThan(COUNTER.x[0]);
      expect(box.max.x).toBeLessThan(COUNTER.x[1]);
      expect(box.min.y).toBe(COUNTER.topY);
    });
  });

  it('places every part anchor on the visible half of the section', () => {
    Object.values(PART_POSITIONS).forEach(([, , z]) => expect(z).toBeLessThanOrEqual(0));
  });
});
