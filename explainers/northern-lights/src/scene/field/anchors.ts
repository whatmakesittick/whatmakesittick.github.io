import { Object3D, Vector3 } from 'three';
import type { Group } from 'three';
import { PROBE_IDS, WORLD_PARTS } from '../../ids';
import type { AssemblyState, PartId, Vec2 } from '../../ids';
import { NOSE_RE, PROBES, bendTail, edgeRe } from '../../model';
import { fieldToStage } from '../stage';

const SHELL_SPOTS = { shock: 0.8, shield: -1.1 } as const;
const WIND_SPOT = new Vector3(-16.5, 8, 0);
const WIND_FIELD_SPOT = { x: -15, y: 9 } as const;
const TAIL_SPOT: Vec2 = [-26, 7];
const LOWER_RIM_RE = { jet: -1.5, plasmoid: -1.2 } as const;

function shellPoint(reach: number, angle: number): Vector3 {
  const away = edgeRe(reach, angle);
  return fieldToStage([away * Math.cos(angle), away * Math.sin(angle)]);
}

export function buildAnchors(root: Group) {
  const map = new Map<PartId, Object3D>(
    WORLD_PARTS.field.map((part) => {
      const anchor = new Object3D();
      root.add(anchor);
      return [part, anchor];
    }),
  );
  const put = (part: PartId, place: Vector3) => map.get(part)?.position.copy(place);
  PROBE_IDS.forEach((id) => {
    const [sunward, dusk, north] = PROBES[id];
    put(id, fieldToStage([sunward, north], dusk));
  });
  put('earth', new Vector3(0, 1, 0));
  put('solarWind', WIND_SPOT);
  return {
    map: map as ReadonlyMap<PartId, Object3D>,
    place({ tail, wind }: AssemblyState): void {
      const { noseRe, shockRe, south } = wind;
      const squeeze = noseRe / NOSE_RE;
      const inTheSheet = (reach: number, north = 0) =>
        fieldToStage(bendTail([-reach * squeeze, north], noseRe));
      put('reconnection', inTheSheet(tail.xLineRe));
      put('jet', inTheSheet(tail.jetRe, LOWER_RIM_RE.jet));
      put('plasmoid', inTheSheet(tail.plasmoidRe, LOWER_RIM_RE.plasmoid));
      put('imf', new Vector3(WIND_FIELD_SPOT.x, WIND_FIELD_SPOT.y * (south ? -1 : 1), 0));
      put('bowShock', shellPoint(shockRe, SHELL_SPOTS.shock));
      put('magnetopause', shellPoint(noseRe, SHELL_SPOTS.shield));
      put('magnetotail', fieldToStage(bendTail(TAIL_SPOT, noseRe)));
    },
  };
}
