import { Vector3 } from 'three';
import type { AssemblyState } from '../ids';
import { LADDER_AT } from '../model/marks';
import { ARROW_M_PER_MS, windLadder } from '../model/wind';
import type { Line } from './labelRoom';

export function arrowLines({ air }: Pick<AssemblyState, 'air'>): readonly Line[] {
  if (!air.ladder) return [];
  const [x, z] = LADDER_AT;
  return windLadder(air.shearMs).map(({ along, heightM }) => [
    new Vector3(x, heightM, z),
    new Vector3(x + along[0] * ARROW_M_PER_MS, heightM, z + along[1] * ARROW_M_PER_MS),
  ]);
}
