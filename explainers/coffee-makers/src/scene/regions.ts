import { Vector3 } from 'three';
import type { Box3 } from 'three';
import { regionFromSpec } from '@core/scene/regions';
import type { MachineId, RegionId } from '../ids';
import { REGION_SPECS } from '../model/layout';

export function regionBox(id: RegionId): Box3 {
  return regionFromSpec(REGION_SPECS[id]);
}

export function machineCentre(machine: MachineId): Vector3 {
  return regionBox(machine).getCenter(new Vector3());
}
