import { Box3, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { regionFromSpec } from '@core/scene/regions';
import type { RegionId } from '../ids';
import type { ScenePoint } from './frame';
import { REGION_BOXES } from './regions';
import { EXCHANGERS, PUMP_PLACE, PUMP_SLIDE_LENGTH } from './site';
import type { Box } from './site';

const boxOf = ({ centre, size }: Box): Box3 =>
  new Box3().setFromCenterAndSize(new Vector3(...centre), new Vector3(...size));

const [PUMP_X, ...PUMP_REST] = PUMP_PLACE.centre;
const HALF_OUT: ScenePoint = [PUMP_X + PUMP_SLIDE_LENGTH / 2, ...PUMP_REST];

const FRAMED: Readonly<Record<Exclude<RegionId, 'station'>, readonly Box[]>> = {
  wall: [EXCHANGERS.port, EXCHANGERS.starboard],
  box: [PUMP_PLACE],
  site: [PUMP_PLACE, { ...PUMP_PLACE, centre: HALF_OUT }],
};

describe('regions', () => {
  it('hold the whole parts that their views show', () => {
    Object.entries(FRAMED).forEach(([id, parts]) => {
      const region = regionFromSpec(REGION_BOXES[id as RegionId]);
      parts.forEach((part) => expect(region.containsBox(boxOf(part)), id).toBe(true));
    });
  });
});
