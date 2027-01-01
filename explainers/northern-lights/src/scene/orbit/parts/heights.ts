import { Color, Group } from 'three';
import type { Vector3 } from 'three';
import { smoothstep, toRadians } from '@core/math';
import { AIRLINER_KM, FLARE, HEIGHT_MARKS_KM, KM_PER_DEGREE, STATION_KM } from '../../../model';
import { NIGHT_EARTH } from '../../../theme';
import { drawn, instancedOf, level, quad, shaded } from '../../field/context';
import { radiiAt, siteOn } from '../../stage';
import { AIRLINER_EAST_KM, LAYERS, SCALE, STATION_EAST_KM } from '../constants';
import type { OrbitContext } from '../context';
import { CRAFT_FRAGMENT, CRAFT_VERTEX } from '../shaders/craft';
import { Strokes } from './strokes';
import type { Stroke } from './strokes';

const KM_PER_DEGREE_EAST = KM_PER_DEGREE * Math.cos(toRadians(FLARE.latitude));
const STEPS = 24;
const TRAIL = { fromKm: SCALE.eastKm, power: 0.75 } as const;
const PATH = { halfKm: 260, power: 0.34 } as const;
const POWER = { upright: 0.8, tick: 0.95, smallTick: 0.55 } as const;

export function besideTheArc(eastKm: number, heightKm: number): Vector3 {
  const longitude = FLARE.longitude + eastKm / KM_PER_DEGREE_EAST;
  return siteOn({ latitude: FLARE.latitude, longitude }, radiiAt(heightKm));
}

const AIRLINER = besideTheArc(AIRLINER_EAST_KM, AIRLINER_KM);
const STATION = besideTheArc(STATION_EAST_KM, STATION_KM);

export const HEIGHT_SPOTS = {
  airliner: AIRLINER,
  station: STATION,
  mark: (km: number) => besideTheArc(SCALE.eastKm - SCALE.tickKm, km),
} as const;

function level_(fromKm: number, toKm: number, heightKm: number, power: Stroke['power']): Stroke {
  const places = Array.from({ length: STEPS + 1 }, (_, step) =>
    besideTheArc(fromKm + ((toKm - fromKm) * step) / STEPS, heightKm),
  );
  return { places, power };
}

function ticks(): Stroke[] {
  const { eastKm, topKm, everyKm, tickKm, smallTickKm } = SCALE;
  return Array.from({ length: topKm / everyKm + 1 }, (_, index) => {
    const km = index * everyKm;
    const isNamed = (HEIGHT_MARKS_KM as readonly number[]).includes(km);
    const half = isNamed ? tickKm : smallTickKm;
    return level_(eastKm - half, eastKm + half, km, () => (isNamed ? POWER.tick : POWER.smallTick));
  });
}

export interface Heights {
  readonly group: Group;
}

export function buildHeights(context: OrbitContext): Heights {
  const group = new Group();
  group.name = 'heights';
  const scale = new Strokes(context, 'scale', NIGHT_EARTH.scale, 0.7);
  const middle = STATION_EAST_KM;
  scale.lay([
    {
      places: [besideTheArc(SCALE.eastKm, 0), besideTheArc(SCALE.eastKm, SCALE.topKm)],
      power: () => POWER.upright,
    },
    ...ticks(),
    level_(TRAIL.fromKm, AIRLINER_EAST_KM, AIRLINER_KM, (share) => TRAIL.power * share),
    level_(
      middle - PATH.halfKm,
      middle + PATH.halfKm,
      STATION_KM,
      (share) => PATH.power * smoothstep(1 - Math.abs(share * 2 - 1)),
    ),
  ]);
  const craft = instancedOf(quad(), { aAt: [4, [...AIRLINER, 0, ...STATION, 1]] });
  const material = shaded(
    context,
    { uShown: level(1), uTint: { value: new Color(NIGHT_EARTH.scale) } },
    {
      vertexShader: CRAFT_VERTEX,
      fragmentShader: CRAFT_FRAGMENT,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    },
  );
  group.add(scale.mesh, drawn(context, craft, material, 'craft', LAYERS.craft));
  return { group };
}
