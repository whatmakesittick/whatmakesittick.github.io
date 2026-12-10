import { describe, expect, it } from 'vitest';
import { CAMERA_VIEW_IDS, MACHINE_IDS } from '../ids';
import { CAMERA_VIEWS } from './cameraViews';
import type { ViewRegion } from './cameraViews';

const REGIONS: readonly ViewRegion[] = ['counter', 'cups', 'machine', 'bed'];
const MARGINS = { counter: 1.05, machine: 1.1, bed: 1.25, cups: 1.08 } as const;

describe('camera views', () => {
  it('frames a known region in every view', () => {
    CAMERA_VIEW_IDS.forEach((id) => {
      expect(REGIONS).toContain(CAMERA_VIEWS[id].region);
    });
  });

  it('carries a direction for each machine on the machine and bed views', () => {
    for (const id of ['machine', 'bed'] as const) {
      const { direction } = CAMERA_VIEWS[id];
      MACHINE_IDS.forEach((machine) => {
        expect(direction).toHaveProperty(machine);
      });
    }
  });

  it('limits the bed distance between 0.08 and 0.8 metres', () => {
    expect(CAMERA_VIEWS.bed.distance).toEqual({ min: 0.08, max: 0.8 });
  });

  it('uses the margins of the spec table', () => {
    CAMERA_VIEW_IDS.forEach((id) => {
      expect(CAMERA_VIEWS[id].margin).toBe(MARGINS[id]);
    });
  });
});
