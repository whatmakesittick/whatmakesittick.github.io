import { lerp, smoothstep, toRadians } from '@core/math';
import type { AssemblyState, CameraView, LandAt, PartId, Plan, Point } from '../ids';
import { degreeOf } from './damage';
import { funnelAxisAt, funnelRadiusAt, headHeightM, touchesGround, wallDropM } from './funnel';
import { HOUSE, ROOM, farWallStands, roofStands, roomStandsAlone } from './house';
import { HEAD, HOUSE_AT, TOWER, TRUCK_AT, WALL_CLOUD, WIND_ALOFT, stormAxisAt } from './layout';
import { RADAR_BEARING_DEG } from './radar';
import { METRES_PER_KM, towardsBearing } from './scale';
import { LADDER_HEIGHTS_M } from './wind';

export const LADDER_AT: Plan = [-5600, 3200];
const SHOWN = { body: 0.5, split: 0.35, rope: 0.6, tip: 0.5 } as const;
const BESIDE_THREAD = { deg: 230, m: 420 } as const;
const BEAM_MARK_KM = 9;
const TOLD_APART_KM = 80;
const ON_WALL_M = 210;
const SUBVORTEX = { heightM: 90, turnPerM: 0.0022 } as const;
const SUBVORTEX_OUT = { slim: 1.02, giant: 1.16, fromM: 260, toM: 520 } as const;
const NO_DAMAGE = 10;
const TURNING_FORM = 0.5;
const DUST_SEEN = 0.3;

export interface LabelSet {
  readonly wide: readonly PartId[];
  readonly small: readonly PartId[];
}

export const VIEW_LABELS: Readonly<Record<CameraView, LabelSet>> = {
  whole: {
    wide: ['tornado', 'mesocyclone', 'updraft', 'anvil', 'windLadder'],
    small: ['tornado', 'mesocyclone', 'updraft', 'anvil'],
  },
  ring: { wide: ['inflow', 'downdraft', 'updraft'], small: ['inflow', 'downdraft'] },
  funnel: {
    wide: ['funnel', 'rope', 'wallCloud', 'windRing'],
    small: ['funnel', 'rope', 'wallCloud', 'windRing'],
  },
  inside: { wide: ['sinkingCore', 'risingAir'], small: ['sinkingCore', 'risingAir'] },
  beside: {
    wide: ['risingAir', 'sinkingCore', 'subvortex', 'radarTruck'],
    small: ['risingAir', 'sinkingCore', 'subvortex'],
  },
  giant: { wide: ['elReno', 'goshen', 'subvortex'], small: ['elReno', 'goshen'] },
  house: {
    wide: ['windLift', 'windPull', 'weakJoint', 'innerRoom'],
    small: ['windLift', 'weakJoint', 'innerRoom'],
  },
  rope: { wide: ['rope', 'debris', 'coolAir'], small: ['rope', 'debris', 'coolAir'] },
  radar: { wide: ['beam', 'hook', 'couplet'], small: ['beam', 'hook', 'couplet'] },
};

type Marked = Omit<AssemblyState, 'ride' | 'rides' | 'pace' | 'sun'>;
type Place = (state: Marked) => Point;

function onFunnel({ storm, tornado }: Marked, share: number): Point {
  const heightM = Math.max(0, tornado.tipM) * (1 - share) + headHeightM(storm.baseM) * share;
  const [x, z] = funnelAxisAt(tornado, storm.baseM, heightM);
  return [x, heightM, z];
}

function inTower({ storm }: Marked): Point {
  const heightM = storm.topM * 0.5;
  const [x, z] = stormAxisAt(storm.lean, storm.baseM, heightM);
  return [x, heightM, z];
}

function onHouse(x: number, heightM: number, z: number): Point {
  const turn = toRadians(HOUSE.turnDeg);
  return [
    HOUSE_AT[0] + x * Math.cos(turn) + z * Math.sin(turn),
    heightM,
    HOUSE_AT[1] - x * Math.sin(turn) + z * Math.cos(turn),
  ];
}

function onInnerWall({ storm, tornado }: Marked): Point {
  const [footX, footZ] = tornado.foot;
  const [headX, headZ] = funnelAxisAt(tornado, storm.baseM, headHeightM(storm.baseM));
  const [x, z] = funnelAxisAt(tornado, storm.baseM, ON_WALL_M);
  const away = Math.hypot(headX - footX, headZ - footZ) || 1;
  const wallM = funnelRadiusAt(tornado, storm.baseM, ON_WALL_M) * tornado.hollow;
  return [x + ((headZ - footZ) / away) * wallM, ON_WALL_M, z - ((headX - footX) / away) * wallM];
}

export function subvortexAt({ storm, tornado }: Marked, turned: number): Point {
  const { heightM, turnPerM } = SUBVORTEX;
  const { slim, giant, fromM, toM } = SUBVORTEX_OUT;
  const [x, z] = funnelAxisAt(tornado, storm.baseM, heightM);
  const wideM = Math.max(tornado.footM / 2, funnelRadiusAt(tornado, storm.baseM, heightM));
  const turn = -turned - heightM * turnPerM;
  const out = lerp(slim, giant, smoothstep(tornado.footM / 2, fromM, toM));
  const awayM = wideM * out * tornado.split;
  return [x + Math.cos(turn) * awayM, heightM, z + Math.sin(turn) * awayM];
}

const PLACES: Readonly<Record<PartId, Place>> = {
  updraft: (state) => {
    if (state.view !== 'ring') return inTower(state);
    const { lean, baseM } = state.storm;
    const [x, z] = stormAxisAt(lean, baseM, baseM * 0.9);
    return [x, baseM * 0.9, z];
  },
  mesocyclone: inTower,
  anvil: ({ storm }) => {
    const away = storm.anvilM * 0.2;
    const drift = storm.lean * (storm.topM - storm.baseM) + away;
    return [
      TOWER.at[0] + WIND_ALOFT[0] * drift,
      storm.topM - 700,
      TOWER.at[1] + WIND_ALOFT[1] * drift,
    ];
  },
  windLadder: () => [LADDER_AT[0], LADDER_HEIGHTS_M[3], LADDER_AT[1]],
  tornado: (state) => {
    const [x, heightM, z] = onFunnel(state, 0.3);
    const [east, south] = towardsBearing(BESIDE_THREAD.deg);
    return [x + east * BESIDE_THREAD.m, heightM, z + south * BESIDE_THREAD.m];
  },
  inflow: () => [1650, 130, 500],
  downdraft: () => [300, 500, -1900],
  coolAir: () => [-640, 80, 600],
  windRing: ({ tornado }) => [tornado.foot[0], 25, tornado.foot[1] + tornado.ringM / 2],
  wallCloud: ({ storm }) => [
    0,
    storm.baseM - wallDropM(storm.baseM) * 0.8,
    WALL_CLOUD.radiusM * 0.15,
  ],
  funnel: (state) => onFunnel(state, lerp(0.45, 0.72, state.tornado.split)),
  rope: (state) => onFunnel(state, 0.4),
  debris: ({ tornado }) => [tornado.foot[0], tornado.dustM * 0.2, tornado.foot[1]],
  radarTruck: () => [TRUCK_AT[0], 4, TRUCK_AT[1]],
  sinkingCore: (state) => onFunnel(state, 0.72),
  risingAir: (state) => (state.view === 'inside' ? onInnerWall(state) : onFunnel(state, 0.72)),
  subvortex: (state) => subvortexAt(state, 0),
  elReno: ({ tornado, storm }) => [tornado.foot[0] + tornado.footM * 0.4, storm.baseM * 0.45, 0],
  goshen: (state) => onFunnel(state, 0.35),
  windLift: () => onHouse(0, HOUSE.ridgeM - 0.4, 0),
  windPull: () => onHouse(HOUSE.lengthM / 2, HOUSE.slabM + HOUSE.wallM * 0.7, 0),
  weakJoint: () =>
    onHouse(1 - HOUSE.lengthM / 2, HOUSE.slabM + HOUSE.wallM, HOUSE.depthM / 2 + HOUSE.eavesM),
  innerRoom: () => onHouse(ROOM.x, HOUSE.slabM + HOUSE.wallM, ROOM.z),
  beam: ({ radar }) => {
    const [east, south] = towardsBearing(RADAR_BEARING_DEG);
    const away = METRES_PER_KM * BEAM_MARK_KM;
    const heightM = radar.centreM * (1 - BEAM_MARK_KM / radar.distanceKm);
    return [HEAD[0] - east * away, heightM, HEAD[1] - south * away];
  },
  hook: ({ radar }) => [-2700, radar.topM, 400],
  couplet: ({ radar }) => [0, radar.centreM, 0],
};

const GROUNDED: ReadonlySet<PartId> = new Set([
  'inflow',
  'coolAir',
  'windRing',
  'radarTruck',
  'subvortex',
  'debris',
  'windLift',
  'windPull',
  'weakJoint',
  'innerRoom',
]);

function hasFunnel({ storm, tornado }: Marked): boolean {
  return tornado.body > SHOWN.body && tornado.tipM < headHeightM(storm.baseM) * SHOWN.tip;
}

function sinksInside(tornado: Marked['tornado']): boolean {
  return tornado.sinking > SHOWN.body && touchesGround(tornado);
}

function showsTurning({ signal, distanceKm }: Marked['radar']): boolean {
  return signal === 'wind' && distanceKm <= TOLD_APART_KM;
}

const PRESENT: Partial<Readonly<Record<PartId, (state: Marked) => boolean>>> = {
  tornado: ({ tornado }) => tornado.body > SHOWN.body,
  updraft: ({ view, air, storm }) => (view === 'ring' ? air.shown > 0 : storm.form < TURNING_FORM),
  mesocyclone: ({ storm }) => storm.form >= TURNING_FORM,
  inflow: ({ air }) => air.shown > 0,
  downdraft: ({ air }) => air.shown > 0,
  coolAir: ({ air }) => air.shown > 0,
  windLadder: ({ air }) => air.ladder,
  windRing: ({ air, tornado }) => air.shown > 0 && tornado.ringM > 0 && tornado.ringM < 1500,
  funnel: (state) => hasFunnel(state) && state.tornado.rope < SHOWN.rope,
  rope: (state) => hasFunnel(state) && state.tornado.rope >= SHOWN.rope,
  debris: ({ tornado }) => tornado.dust > DUST_SEEN,
  sinkingCore: ({ tornado }) => sinksInside(tornado),
  risingAir: (state) =>
    hasFunnel(state) && (state.view === 'inside' || !sinksInside(state.tornado)),
  subvortex: ({ tornado }) => tornado.split > SHOWN.split,
  elReno: ({ shown }) => shown === 'elReno',
  goshen: ({ shown, tornado }) => shown !== 'elReno' && tornado.body > SHOWN.body,
  windLift: ({ house }) => house !== null && roofStands(house.gustKmh),
  windPull: ({ house }) => house !== null && farWallStands(house.gustKmh),
  weakJoint: ({ house }) => house !== null && roofStands(house.gustKmh),
  innerRoom: ({ house }) =>
    house !== null && roomStandsAlone(house.gustKmh) && degreeOf(house.gustKmh) < NO_DAMAGE,
  beam: ({ radar }) => !showsTurning(radar),
  hook: ({ radar }) => radar.signal === 'rain' && radar.distanceKm <= TOLD_APART_KM,
  couplet: ({ radar }) => showsTurning(radar),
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
