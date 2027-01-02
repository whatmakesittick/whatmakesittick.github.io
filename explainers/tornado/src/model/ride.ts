import { clamp, lerp, smoothstep, toDegrees, toRadians, wrapAngle } from '@core/math';
import type { LandAt, Plan, Point, Pose, RideStageId, StormReading, TornadoReading } from '../ids';
import { funnelAxisAt, headHeightM } from './funnel';
import { stormAxisAt } from './layout';
import { planDistance, towardsBearing } from './scale';
import { smoothCurve } from './tables';
import { windAround } from './vortex';

export const RIDE_TOTAL_S = 12.5;

const STAGE_FROM_S: readonly (readonly [RideStageId, number])[] = [
  ['grass', 0],
  ['round', 2.6],
  ['inside', 6.3],
  ['storm', 7.9],
  ['above', 9.3],
];

const AWAY_M = smoothCurve([
  [0, 1500],
  [1.4, 830],
  [2.6, 330],
  [3.6, 270],
  [5.6, 235],
  [6.5, 60],
  [7, 6],
  [7.6, 0],
]);

const AROUND_DEG = smoothCurve([
  [0, 160],
  [1.6, 146],
  [2.6, 105],
  [4.4, -75],
  [6.2, -235],
  [7, -262],
]);

const HEIGHT_LOG = smoothCurve(
  (
    [
      [0, 3.2],
      [1.6, 3.6],
      [2.6, 9],
      [4, 90],
      [5.4, 230],
      [6.4, 350],
      [7.2, 560],
      [8, 1900],
      [8.8, 7800],
      [9.5, 14_200],
      [10.4, 15_600],
      [RIDE_TOTAL_S, 15_800],
    ] as const
  ).map(([at, height]) => [at, Math.log(height)]),
);

const LEAD_DEG = smoothCurve([
  [1.4, 0],
  [3.2, 15],
  [5.2, 15],
  [6.4, 0],
]);

const PITCH_DEG = smoothCurve([
  [0, 9],
  [1.6, 12],
  [3, 16],
  [5.2, 18],
  [6.2, 34],
  [7, 80],
  [7.8, 84],
]);

const ZOOM = smoothCurve([
  [0, 0.8],
  [3, 0.68],
  [6.4, 0.6],
  [7.4, 0.52],
  [8.6, 0.56],
]);

const LOOKS_M = smoothCurve([
  [0, 1500],
  [3, 320],
  [7, 500],
  [8.8, 4000],
]);

const TURNS_ROUND = { from: 6.6, to: 9 } as const;
const TILTS = { from: 8.2, to: 11 } as const;
const LEAVES = { from: 8.9, to: RIDE_TOTAL_S } as const;
const SINKS = { from: 10.2, to: RIDE_TOTAL_S } as const;
const SETTLES = { from: 9.4, to: RIDE_TOTAL_S } as const;
const ZOOMS = { from: 9, to: RIDE_TOTAL_S } as const;
const LOOKS_BACK_AT = 0.45;
const LEAST_OVER_LAND_M = 2.4;
const HUGS = { to: 60, from: 400 } as const;
const STEEPEST_DEG = 84;

export interface RideScene {
  readonly storm: StormReading;
  readonly tornado: TornadoReading;
}

export interface RideReading {
  readonly stage: RideStageId;
  readonly heightM: number;
  readonly windMs: number;
}

type Beat = Readonly<Record<'from' | 'to', number>>;

function beat(seconds: number, { from, to }: Beat): number {
  return smoothstep(seconds, from, to);
}

function steadyBeat(seconds: number, { from, to }: Beat): number {
  const share = clamp((seconds - from) / (to - from), 0, 1);
  return share ** 3 * (share * (share * 6 - 15) + 10);
}

function bearingOf([x, z]: Plan): number {
  return toDegrees(Math.atan2(x, -z));
}

function nearest(bearingDeg: number, aroundDeg: number): number {
  return aroundDeg + toDegrees(wrapAngle(toRadians(bearingDeg - aroundDeg)));
}

function axisAt({ storm, tornado }: RideScene, heightM: number): Plan {
  const low = funnelAxisAt(tornado, storm.baseM, heightM);
  const high = stormAxisAt(storm.lean, storm.baseM, heightM);
  const top = headHeightM(storm.baseM);
  const into = smoothstep(heightM, top * 0.6, top * 1.6);
  return [lerp(low[0], high[0], into), lerp(low[1], high[1], into)];
}

export function rideStageAt(seconds: number): RideStageId {
  return STAGE_FROM_S.reduce<RideStageId>(
    (stage, [next, from]) => (seconds >= from ? next : stage),
    'grass',
  );
}

export function ridePose(seconds: number, scene: RideScene, end: Pose, landAt: LandAt): Pose {
  if (seconds >= RIDE_TOTAL_S) return end;
  const climbed = Math.exp(HEIGHT_LOG(seconds));
  const [axisX, axisZ] = axisAt(scene, climbed);
  const around = AROUND_DEG(seconds);
  const [east, south] = towardsBearing(around);
  const away = AWAY_M(seconds);
  const leaves = steadyBeat(seconds, LEAVES);
  const x = lerp(axisX + east * away, end.position[0], leaves);
  const z = lerp(axisZ + south * away, end.position[2], leaves);
  const land = landAt(x, z);
  const overLand = climbed + land * (1 - smoothstep(climbed, HUGS.to, HUGS.from));
  const flown = lerp(overLand, end.position[1], steadyBeat(seconds, SINKS));
  const y = Math.max(flown, land + LEAST_OVER_LAND_M);

  const endAhead: Plan = [end.target[0] - end.position[0], end.target[2] - end.position[2]];
  const first = around - 180 + LEAD_DEG(seconds);
  const last = nearest(bearingOf(endAhead), first);
  const ahead = towardsBearing(lerp(first, last, beat(seconds, TURNS_ROUND)));
  const toEnd = planDistance([x, z], [end.target[0], end.target[2]]);
  const settles = beat(seconds, SETTLES);
  const aimY = lerp(scene.storm.topM * LOOKS_BACK_AT, end.target[1], settles);
  const aimed = toDegrees(Math.atan2(aimY - y, toEnd));
  const pitch = clamp(
    lerp(PITCH_DEG(seconds), aimed, beat(seconds, TILTS)),
    -STEEPEST_DEG,
    STEEPEST_DEG,
  );
  const looks = lerp(LOOKS_M(seconds), Math.hypot(toEnd, aimY - y), settles);
  const flat = Math.cos(toRadians(pitch)) * looks;
  const along: Point = [
    x + ahead[0] * flat,
    y + Math.sin(toRadians(pitch)) * looks,
    z + ahead[1] * flat,
  ];
  return {
    position: [x, y, z],
    target: [
      lerp(along[0], end.target[0], settles),
      lerp(along[1], end.target[1], settles),
      lerp(along[2], end.target[2], settles),
    ],
    zoom: lerp(ZOOM(seconds), end.zoom, beat(seconds, ZOOMS)),
  };
}

export function rideReading(seconds: number, pose: Pose, scene: RideScene): RideReading {
  const stage = rideStageAt(seconds);
  const [x, heightM, z] = pose.position;
  const { storm, tornado } = scene;
  const away = planDistance([x, z], funnelAxisAt(tornado, storm.baseM, heightM));
  return { stage, heightM, windMs: windAround(away, tornado.ringM / 2, tornado.windMs) };
}
