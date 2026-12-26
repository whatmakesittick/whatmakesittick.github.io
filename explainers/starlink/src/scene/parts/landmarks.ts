import type { Group, IUniform } from 'three';
import { smoothstep } from '@core/math';
import { anchorAt, namedGroup } from '@core/scene/parts';
import type { PlaceId } from '../../ids';
import { BEACON, PLACES, STATION_HEIGHT } from '../../model/layout';
import type { RouteId } from '../../ids';
import { LAYERS } from '../constants';
import type { PartContext } from './context';
import { BEACON_GLSL, Glow } from './glow';
import { standOn } from './places';
import { buildStation } from './station';

const COLORS: Readonly<Record<PlaceId, string>> = {
  station: '#cfe3ff',
  london: '#ffd08a',
  newYork: '#ffd08a',
};
const BEACON_LIFT = 0.12;
const STATION_TOP = 0.95;
const LEVELS: Readonly<Record<PlaceId, number>> = { station: 0.6, london: 1, newYork: 1 };

export interface Landmarks {
  readonly group: Group;
  size(route: RouteId, level: number): void;
}

export function buildLandmarks(context: PartContext, presence: IUniform<number>): Landmarks {
  const group = namedGroup('landmarks');
  const station = buildStation(context);
  standOn(station, PLACES.station);
  group.add(station);
  const stands = (['station', 'london', 'newYork'] as const).map((id) => {
    const stand = namedGroup(id, group);
    standOn(stand, PLACES[id]);
    const beacon = new Glow(
      context,
      id,
      {
        color: COLORS[id],
        leastPx: BEACON.haloPx,
        order: LAYERS.glow,
        nearer: 1,
        fragment: BEACON_GLSL,
      },
      presence,
    );
    beacon.brightness = LEVELS[id];
    stand.add(beacon.mesh);
    beacon.mesh.position.y = BEACON_LIFT;
    const anchor = anchorAt(stand, 0, 0, 0);
    context.anchors.set(id, anchor);
    return { id, stand, beacon, anchor };
  });
  return {
    group,
    size(route, level) {
      const height = STATION_HEIGHT[route];
      station.scale.setScalar(Math.max(height * smoothstep(level), 1e-5));
      station.visible = level > 0;
      stands.forEach(({ stand }) => {
        stand.visible = level > 0;
      });
      stands
        .filter(({ id }) => id === 'station')
        .forEach(({ beacon, anchor }) => {
          beacon.mesh.position.y = height * STATION_TOP;
          anchor.position.y = height * STATION_TOP;
        });
    },
  };
}
