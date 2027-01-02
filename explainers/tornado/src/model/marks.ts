import { toRadians } from '@core/math';
import type { AssemblyState, CameraView, LandAt, PartId, Plan, Point } from '../ids';
import { degreeOf } from './damage';
import { funnelAxisAt, headHeightM, touchesGround, wallDropM } from './funnel';
import { HOUSE, ROOM, roofStands, roomStandsAlone } from './house';
import {
  HIGHWAY_AT,
  HOUSE_AT,
  TOWER,
  TRUCK_AT,
  WALL_CLOUD,
  WIND_ALOFT,
  stormAxisAt,
} from './layout';
import { LADDER_HEIGHTS_M } from './wind';

const LADDER_AT: Plan = [-5600, 3200];
const SHOWN = { body: 0.5, split: 0.35, dust: 0.3, rope: 0.6, form: 0.5 } as const;
const NO_DAMAGE = 10;

export interface LabelSet {
  readonly wide: readonly PartId[];
  readonly small: readonly PartId[];
}

export const VIEW_LABELS: Readonly<Record<CameraView, LabelSet>> = {
  whole: {
    wide: ['tornado', 'updraft', 'anvil', 'rain', 'windLadder'],
    small: ['tornado', 'updraft', 'anvil'],
  },
  ring: {
    wide: ['airRing', 'inflow', 'coolAir', 'updraft'],
    small: ['airRing', 'inflow', 'coolAir'],
  },
  funnel: {
    wide: ['funnel', 'rope', 'wallCloud', 'windRing'],
    small: ['funnel', 'rope', 'wallCloud', 'windRing'],
  },
  inside: { wide: ['sinkingCore', 'funnel'], small: ['sinkingCore'] },
  beside: {
    wide: ['funnel', 'rope', 'sinkingCore', 'subvortex', 'radarTruck', 'highway'],
    small: ['funnel', 'rope', 'sinkingCore', 'subvortex'],
  },
  giant: { wide: ['elReno', 'goshen', 'subvortex'], small: ['elReno', 'goshen'] },
  house: { wide: ['roof', 'innerRoom'], small: ['roof', 'innerRoom'] },
  rope: {
    wide: ['funnel', 'rope', 'coolAir'],
    small: ['funnel', 'rope', 'coolAir'],
  },
  radar: { wide: ['beam', 'hook', 'couplet'], small: ['beam', 'hook', 'couplet'] },
};

type Marked = Omit<AssemblyState, 'ride' | 'rides' | 'pace' | 'sun'>;
type Place = (state: Marked) => Point;

function onFunnel({ storm, tornado }: Marked, share: number): Point {
  const heightM = Math.max(0, tornado.tipM) * (1 - share) + headHeightM(storm.baseM) * share;
  const [x, z] = funnelAxisAt(tornado, storm.baseM, heightM);
  return [x, heightM, z];
}

function aboveHouse(heightM: number): Point {
  return [HOUSE_AT[0], heightM, HOUSE_AT[1]];
}

const PLACES: Readonly<Record<PartId, Place>> = {
  updraft: ({ storm, view }) => {
    const heightM = view === 'ring' ? storm.baseM + 300 : storm.topM * 0.5;
    const [x, z] = stormAxisAt(storm.lean, storm.baseM, heightM);
    return [x, heightM, z];
  },
  anvil: ({ storm }) => {
    const away = storm.anvilM * 0.2;
    const drift = storm.lean * (storm.topM - storm.baseM) + away;
    return [
      TOWER.at[0] + WIND_ALOFT[0] * drift,
      storm.topM - 700,
      TOWER.at[1] + WIND_ALOFT[1] * drift,
    ];
  },
  flankingLine: () => [-3800, 3300, 4600],
  rain: ({ storm }) => [7600, storm.baseM * 1.4, -4200],
  windLadder: () => [LADDER_AT[0], LADDER_HEIGHTS_M[3], LADDER_AT[1]],
  tornado: (state) => onFunnel(state, 0.3),
  inflow: () => [1050, 130, 900],
  coolAir: ({ view }) => (view === 'rope' ? [-640, 80, 600] : [-1150, 160, 260]),
  airRing: ({ ring, tornado }) => {
    const [x, z] = tornado.foot;
    return [
      x + (ring?.radiusM ?? 0) * 0.5,
      (ring?.highM ?? 0) * 0.5,
      z + (ring?.radiusM ?? 0) * 0.86,
    ];
  },
  windRing: ({ tornado }) => [tornado.foot[0], 25, tornado.foot[1] + tornado.ringM / 2],
  wallCloud: ({ storm }) => [
    0,
    storm.baseM - wallDropM(storm.baseM) * 0.8,
    -WALL_CLOUD.radiusM * 0.45,
  ],
  cloudBase: ({ storm }) => [0, storm.baseM, -WALL_CLOUD.radiusM * 1.1],
  funnel: (state) => onFunnel(state, 0.45),
  rope: (state) => onFunnel(state, 0.4),
  radarTruck: () => [TRUCK_AT[0], 4, TRUCK_AT[1]],
  highway: () => [HIGHWAY_AT[0], 0.2, HIGHWAY_AT[1]],
  sinkingCore: (state) => onFunnel(state, 0.72),
  subvortex: ({ tornado }) => [
    tornado.foot[0] - tornado.footM * 0.32,
    90,
    tornado.foot[1] + tornado.footM * 0.2,
  ],
  dust: ({ tornado }) => [tornado.foot[0] + tornado.dustM * 0.4, 45, tornado.foot[1]],
  elReno: ({ tornado, storm }) => [tornado.foot[0] + tornado.footM * 0.4, storm.baseM * 0.45, 0],
  goshen: (state) => onFunnel(state, 0.35),
  roof: () => aboveHouse(HOUSE.ridgeM - 0.4),
  innerRoom: () => {
    const turn = toRadians(HOUSE.turnDeg);
    const [x, heightM, z] = aboveHouse(HOUSE.slabM + HOUSE.wallM);
    return [
      x + ROOM.x * Math.cos(turn) + ROOM.z * Math.sin(turn),
      heightM,
      z - ROOM.x * Math.sin(turn) + ROOM.z * Math.cos(turn),
    ];
  },
  beam: ({ radar }) => [9000, radar.centreM, 6500],
  hook: ({ radar }) => [-2100, radar.centreM, 300],
  couplet: ({ radar }) => [0, radar.centreM, 0],
};

const GROUNDED: ReadonlySet<PartId> = new Set([
  'inflow',
  'coolAir',
  'windRing',
  'radarTruck',
  'highway',
  'subvortex',
  'dust',
  'roof',
  'innerRoom',
]);

const PRESENT: Partial<Readonly<Record<PartId, (state: Marked) => boolean>>> = {
  tornado: ({ tornado }) => tornado.body > SHOWN.body,
  flankingLine: ({ storm }) => storm.form > SHOWN.form,
  airRing: ({ ring }) => ring !== null,
  windLadder: ({ air }) => air.ladder,
  windRing: ({ air, tornado }) => air.shown > 0 && tornado.ringM > 0 && tornado.ringM < 1500,
  funnel: ({ tornado }) => tornado.body > SHOWN.body && tornado.rope < SHOWN.rope,
  rope: ({ tornado }) => tornado.body > SHOWN.body && tornado.rope >= SHOWN.rope,
  sinkingCore: ({ tornado }) => tornado.sinking > SHOWN.body && touchesGround(tornado),
  subvortex: ({ tornado }) => tornado.split > SHOWN.split,
  dust: ({ tornado }) => tornado.dust > SHOWN.dust,
  elReno: ({ shown }) => shown === 'elReno',
  goshen: ({ shown, tornado }) => shown !== 'elReno' && tornado.body > SHOWN.body,
  roof: ({ house }) => house !== null && roofStands(house.gustKmh),
  innerRoom: ({ house }) =>
    house !== null && roomStandsAlone(house.gustKmh) && degreeOf(house.gustKmh) < NO_DAMAGE,
  hook: ({ radar }) => radar.signal === 'rain' && radar.sight !== 'high',
  couplet: ({ radar }) => radar.signal === 'wind' && radar.sight !== 'high',
};

export function markPlace(part: PartId, state: Marked, landAt: LandAt): Point {
  const [x, heightM, z] = PLACES[part](state);
  return [x, GROUNDED.has(part) ? heightM + landAt(x, z) : heightM, z];
}

export function isPresent(part: PartId, state: Marked): boolean {
  return PRESENT[part]?.(state) ?? true;
}

export function labelsOf(state: Marked, small: boolean): readonly PartId[] {
  const { wide, small: few } = VIEW_LABELS[state.view];
  return (small ? few : wide).filter((part) => isPresent(part, state));
}
