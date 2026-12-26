import type { Object3D } from 'three';
import { clamp, lerp, smoothstep } from '@core/math';
import { anchorAt } from '@core/scene/parts';
import { PART_IDS } from '../ids';
import type { PartId, Point, WaveKind } from '../ids';
import {
  BAY,
  BEHIND_GLASS_Z,
  BUOY_LONS_E,
  SCHOOL,
  THERMOMETER_BOX,
  UPWELLING_X,
} from '../model/layout';
import { EAST_EDGE_E, UNITS_PER_LAYER_METRE, WEST_EDGE_E, lonToX, xToLon } from '../model/scale';
import { FLOAT_HOMES_E } from '../model/waves';
import { borderYAt, surfaceYAt } from './drawnOcean';
import type { DrawnOcean } from './drawnOcean';
import { TOWN } from './geometry/town';
import type { CloudHome } from './parts/cloudHomes';
import { LOOP_TOP_Y, LOOP_Z } from './parts/airLoop';
import type { Parts } from './parts';
import { CALM_MS } from './parts/wind';

const FACE_Z = 0.1;
const LABELS_E = { layer: 162, cold: 180, line: 205, loopSinks: 262 } as const;
const COLD_LABEL_M = 215;
const RISING_LABEL_M = 84;
const WIND_LABEL = { fromE: 200, toE: 250, y: 0.95, z: -2 } as const;
const BURST_LABEL = { ahead: 0.9, y: 1.85, z: -0.6 } as const;
const STEP_PASSED_WITHIN = 1.4;
const SCHOOL_LABEL = { west: 0.62, above: 0.17, leastAmount: 0.12 } as const;
const LEAST_LABELLED_BURST = 0.05;
const LEAD_TOWERS = [3, 2] as const;
const TOWER_LABEL_SHARE = 0.68;
const LOOP_LABEL_SHARE = 0.68;
const LABELLED_BUOY = 1;
const LABELLED_FLOAT = 4;
const FLOAT_LIFT = 0.2;
const BUOY_LIFT = 0.36;
const LANDMARKS = {
  indonesia: [-12.95, 0.86, -1.3],
  southAmerica: [13.35, 0.9, 3.35],
  piura: [TOWN.x, TOWN.y + 0.1, TOWN.z],
} as const satisfies Partial<Record<PartId, Point>>;

const SIDESTEP = { by: 37, from: [148, 168], back: [208, 222] } as const;

function lineSidestep(waveE: number | null): number {
  if (waveE === null) return 0;
  const { by, from, back } = SIDESTEP;
  return by * smoothstep(waveE, from[0], from[1]) * (1 - smoothstep(waveE, back[0], back[1]));
}

const WAVES: readonly (readonly [PartId, WaveKind])[] = [
  ['kelvinWave', 'kelvin'],
  ['rossbyWave', 'rossby'],
];

function faceOf({ x, y, z, foot, height }: CloudHome): Point {
  return [x, y + height * TOWER_LABEL_SHARE, z + foot * 0.6];
}

export function onTheCut(ocean: DrawnOcean, lonE: number): Point {
  const x = lonToX(lonE);
  if (x <= BAY.west) return [x, borderYAt(ocean, lonE), FACE_Z];
  const passed = clamp((x - BAY.west) / STEP_PASSED_WITHIN, 0, 1) * 2;
  if (passed < 1) {
    const z = lerp(BAY.north, BAY.south, passed);
    return [BAY.west - FACE_Z, borderYAt(ocean, xToLon(BAY.west)), z + FACE_Z];
  }
  const caughtUp = lerp(BAY.west, x, passed - 1);
  return [caughtUp, borderYAt(ocean, xToLon(caughtUp)), BAY.south + FACE_Z];
}

export type Leads = Readonly<Record<WaveKind, number | null>>;

export interface Anchors {
  readonly all: ReadonlyMap<PartId, Object3D>;
  place(ocean: DrawnOcean, leads: Leads): void;
}

export function createAnchors({ groups, air, gear }: Parts): Anchors {
  const all = new Map<PartId, Object3D>();
  PART_IDS.forEach((id) => {
    const group = groups.get(id);
    if (group) all.set(id, anchorAt(group, 0, 0, 0));
  });
  const move = (id: PartId, [x, y, z]: Point) => all.get(id)?.position.set(x, y, z);
  const show = (id: PartId, visible: boolean) => {
    const anchor = all.get(id);
    if (anchor) anchor.visible = visible;
  };
  Object.entries(LANDMARKS).forEach(([id, at]) => move(id as PartId, at));

  const placeWater = (ocean: DrawnOcean, { kelvin }: Leads) => {
    const surface = surfaceYAt(ocean, LABELS_E.layer);
    const border = borderYAt(ocean, LABELS_E.layer);
    move('warmLayer', [lonToX(LABELS_E.layer), (surface + border) / 2, FACE_Z]);
    const lineE = LABELS_E.line + lineSidestep(kelvin);
    move('thermocline', [lonToX(lineE), borderYAt(ocean, lineE), FACE_Z]);
    move('coldWater', [lonToX(LABELS_E.cold), -COLD_LABEL_M * UNITS_PER_LAYER_METRE, FACE_Z]);
    move('seaSurface', [0, surfaceYAt(ocean, xToLon(0)), -3]);
    move('wholeOcean', [0, 0, FACE_Z]);
    const rising = surfaceYAt(ocean, EAST_EDGE_E) - RISING_LABEL_M * UNITS_PER_LAYER_METRE;
    move('upwelling', [UPWELLING_X + 0.06, rising, SCHOOL.z + FACE_Z]);
    const { west, east, north } = THERMOMETER_BOX;
    const middle = (west + east) / 2;
    move('thermometer', [middle, surfaceYAt(ocean, xToLon(middle)) + 0.05, north / 2]);
  };

  const placeAir = (ocean: DrawnOcean) => {
    const moved = clamp(ocean.stormsShift, 0, 1);
    const [first, last] = LEAD_TOWERS.map((index) => faceOf(air.clouds.homes[index]));
    move('stormClouds', [
      lerp(first[0], last[0], moved),
      lerp(first[1], last[1], moved),
      lerp(first[2], last[2], moved),
    ]);
    const windE = lerp(WIND_LABEL.fromE, WIND_LABEL.toE, moved);
    move('tradeWind', [lonToX(windE), WIND_LABEL.y, WIND_LABEL.z]);
    show('tradeWind', Math.min(...ocean.windMs) < -CALM_MS);
    move('windBurst', [lonToX(ocean.burstE) + BURST_LABEL.ahead, BURST_LABEL.y, BURST_LABEL.z]);
    show('windBurst', ocean.burstStrength > LEAST_LABELLED_BURST);
    const loopX = lerp(lonToX(ocean.stormsE), lonToX(LABELS_E.loopSinks), LOOP_LABEL_SHARE);
    move('airLoop', [loopX, LOOP_TOP_Y, LOOP_Z]);
  };

  const placeGear = (ocean: DrawnOcean) => {
    const floatE = ocean.floatsE[LABELLED_FLOAT] ?? FLOAT_HOMES_E[LABELLED_FLOAT];
    move('floats', [lonToX(floatE), surfaceYAt(ocean, floatE) + FLOAT_LIFT, BEHIND_GLASS_Z]);
    const buoyE = BUOY_LONS_E[LABELLED_BUOY];
    move('buoys', [lonToX(buoyE), surfaceYAt(ocean, buoyE) + BUOY_LIFT, BEHIND_GLASS_Z]);
    const { x, y, z } = gear.school.middle;
    const reach =
      SCHOOL.halfWidth * Math.sqrt(Math.max(ocean.fishAmount, SCHOOL_LABEL.leastAmount));
    move('anchoveta', [x - reach * SCHOOL_LABEL.west, y + SCHOOL_LABEL.above, z]);
    move('argo', gear.argo.body.position.toArray());
    move('satellite', gear.satellite.body.position.toArray());
  };

  const placeWaves = (ocean: DrawnOcean, leads: Leads) =>
    WAVES.forEach(([id, kind]) => {
      const leadE = leads[kind];
      show(id, leadE !== null);
      if (leadE === null) return;
      const lonE = clamp(leadE, WEST_EDGE_E, EAST_EDGE_E);
      move(id, onTheCut(ocean, lonE));
    });

  return {
    all,
    place(ocean, leads) {
      placeWater(ocean, leads);
      placeAir(ocean);
      placeGear(ocean);
      placeWaves(ocean, leads);
    },
  };
}
