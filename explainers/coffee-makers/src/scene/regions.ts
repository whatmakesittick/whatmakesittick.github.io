import { Vector3 } from 'three';
import type { Box3 } from 'three';
import { regionFromSpec } from '@core/scene/regions';
import { MACHINE_IDS } from '../ids';
import type { MachineId, RegionId } from '../ids';
import { REGION_SPECS } from '../model/layout';

export function regionBox(id: RegionId): Box3 {
  return regionFromSpec(REGION_SPECS[id]);
}

const MACHINE_CENTRES = Object.fromEntries(
  MACHINE_IDS.map((machine) => [machine, regionBox(machine).getCenter(new Vector3())]),
) as Readonly<Record<MachineId, Vector3>>;

export function machineCentre(machine: MachineId): Vector3 {
  return MACHINE_CENTRES[machine];
}
