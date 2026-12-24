import { Matrix4, Vector3 } from 'three';
import { CROSS_X, CUTS, ROW_Y } from '../cut';
import type { CabinId, Cut } from '../cut';

export const CABIN_IDS: readonly CabinId[] = ['harmony', 'destiny', 'columbus', 'kibo'];

export const ROOM_HALF_WIDTH = 1.07;
export const RACK_WIDTH = 1.05;
export const RACK_DEPTH = 0.7;

export interface Cabin {
  readonly id: CabinId;
  readonly cut: Cut;
  readonly across: boolean;
  readonly frame: Matrix4;
  readonly from: number;
  readonly to: number;
  readonly nearStep: number;
}

export function cabinOf(id: CabinId): Cabin {
  const cut = CUTS[id];
  const across = cut.axis === 'z';
  const frame = across
    ? new Matrix4()
        .makeBasis(new Vector3(0, 0, -1), new Vector3(0, 1, 0), new Vector3(1, 0, 0))
        .setPosition(CROSS_X, ROW_Y, 0)
    : new Matrix4().makeTranslation(0, ROW_Y, 0);
  return {
    id,
    cut,
    across,
    frame,
    from: across ? -cut.to : cut.from,
    to: across ? -cut.from : cut.to,
    nearStep: id === 'harmony' ? 0.25 : 1,
  };
}
