import { clamp, lerp, smoothstep } from '@core/math';
import { SIDE_IDS } from '../ids';
import type { BalanceReading, GaitId, Point, SegmentId, Side, SkeletonTransforms } from '../ids';
import { FOOTFALLS } from './layout';
import type { Footfall } from './layout';
import { CLOSING_STEP, FIT_KEYS, STEP_SECONDS } from './phases';
import { BODY_MASS_KG, GRAVITY } from './scale';
import { FOOT, SEGMENT_ENDS, localToWorld } from './skeleton';

type SidedSegment = 'UpperArm' | 'Forearm' | 'Hand' | 'Thigh' | 'Shin' | 'Foot' | 'Toe';

interface MassShare {
  readonly kg: number;
  readonly along: number;
}

export interface Load {
  readonly kg: number;
  readonly point: Point;
}

export interface Landing {
  readonly side: Side;
  readonly done: number;
  readonly takesAll: boolean;
}

export interface Unloading {
  readonly side: Side;
  readonly done: number;
}

export interface Contacts {
  readonly gait: GaitId;
  readonly progress: Readonly<Record<Side, number>>;
  readonly landing: Landing | null;
  readonly unloading: Unloading | null;
}

export interface TransferWindow {
  readonly start: number;
  readonly end: number;
}

const CENTRAL_MASSES: Readonly<Record<'head' | 'chest' | 'pelvis', MassShare>> = {
  head: { kg: 3.0, along: 0.5 },
  chest: { kg: 19.9, along: 0.5 },
  pelvis: { kg: 6.0, along: 0.5 },
};

const SIDED_MASSES: Readonly<Record<SidedSegment, MassShare>> = {
  UpperArm: { kg: 1.8, along: 0.436 },
  Forearm: { kg: 1.6, along: 0.43 },
  Hand: { kg: 0.6, along: 0.75 },
  Thigh: { kg: 5.5, along: 0.433 },
  Shin: { kg: 3.2, along: 0.433 },
  Foot: { kg: 1.0, along: 0.5 },
  Toe: { kg: 0.2, along: 0.5 },
};

const MASS_SHARES: ReadonlyArray<readonly [SegmentId, MassShare]> = [
  ...Object.entries(CENTRAL_MASSES).map(([id, share]) => [id as SegmentId, share] as const),
  ...SIDE_IDS.flatMap((side) =>
    Object.entries(SIDED_MASSES).map(
      ([name, share]) => [`${side}${name}` as SegmentId, share] as const,
    ),
  ),
];

export const SEGMENT_MASS_KG: Readonly<Partial<Record<SegmentId, number>>> = Object.fromEntries(
  MASS_SHARES.map(([id, { kg }]) => [id, kg]),
);

export const FOOT_DOWN_M = 0.003;
export const MID_FOOT = 0.5;
export const MIN_DOUBLE_SUPPORT_SHARE = 0.2;
export const TRANSFER_SECONDS = MIN_DOUBLE_SUPPORT_SHARE * STEP_SECONDS;

function transferFrom(start: number): TransferWindow {
  return { start, end: start + TRANSFER_SECONDS };
}

export const STEP_BACK_TRANSFERS = {
  offRight: transferFrom(FIT_KEYS.risen - TRANSFER_SECONDS),
  ontoRight: transferFrom(FIT_KEYS.backStepRight),
  ontoBoth: transferFrom(FIT_KEYS.backStepLeft),
} as const;

const SHARED_LANDINGS: readonly number[] = [CLOSING_STEP.lands, FIT_KEYS.backStepLeft];

const MASS_POINTS = MASS_SHARES.map(([id, { kg, along }]) => {
  const [x, y, z] = SEGMENT_ENDS[id];
  return { id, kg, local: [x * along, y * along, z * along] as Point };
});
const HEEL: Point = [0, FOOT.soleY, FOOT.heelZ];
const BALL: Point = [0, FOOT.soleY, FOOT.toeHingeZ];
const FOOT_SEGMENTS: Readonly<Record<Side, SegmentId>> = { right: 'rightFoot', left: 'leftFoot' };
const TOE_SEGMENTS: Readonly<Record<Side, SegmentId>> = { right: 'rightToe', left: 'leftToe' };
const MIN_SPAN_SQ = 1e-9;
const EVEN_SHARE = 0.5;

function lowestSole(skeleton: SkeletonTransforms, side: Side): number {
  const foot = skeleton[FOOT_SEGMENTS[side]];
  const toe = TOE_SEGMENTS[side];
  return Math.min(
    localToWorld(foot, HEEL)[1],
    localToWorld(foot, BALL)[1],
    localToWorld(skeleton[toe], SEGMENT_ENDS[toe])[1],
  );
}

function feetDown(skeleton: SkeletonTransforms): Record<Side, boolean> {
  const right = lowestSole(skeleton, 'right');
  const left = lowestSole(skeleton, 'left');
  if (right > FOOT_DOWN_M && left > FOOT_DOWN_M)
    return { right: right <= left, left: left < right };
  return { right: right <= FOOT_DOWN_M, left: left <= FOOT_DOWN_M };
}

function isWalking({ lands }: Footfall): boolean {
  return lands < CLOSING_STEP.lands;
}

function lastFootfall(seconds: number, side?: Side): Footfall | null {
  return FOOTFALLS.reduce<Footfall | null>(
    (latest, fall) => ((!side || fall.side === side) && fall.lands <= seconds ? fall : latest),
    null,
  );
}

function stanceProgress(seconds: number, side: Side): number {
  const fall = lastFootfall(seconds, side);
  if (!fall || !isWalking(fall)) return MID_FOOT;
  const rolling = clamp((seconds - fall.lands) / STEP_SECONDS, 0, 1);
  return lerp(rolling, MID_FOOT, smoothstep(seconds, CLOSING_STEP.lands, FIT_KEYS.settleStart));
}

function landingAt(seconds: number): Landing | null {
  const fall = lastFootfall(seconds);
  if (!fall) return null;
  const { start, end } = transferFrom(fall.lands);
  return {
    side: fall.side,
    done: smoothstep(seconds, start, end),
    takesAll: !SHARED_LANDINGS.includes(fall.lands),
  };
}

function unloadingAt(seconds: number): Unloading | null {
  const { start, end } = STEP_BACK_TRANSFERS.offRight;
  if (seconds < start || seconds >= FIT_KEYS.backStepRight) return null;
  return { side: 'right', done: smoothstep(seconds, start, end) };
}

export function contactsAt(seconds: number, gait: GaitId, standing: boolean): Contacts {
  const progress = (side: Side) => (standing ? MID_FOOT : stanceProgress(seconds, side));
  return {
    gait,
    progress: { right: progress('right'), left: progress('left') },
    landing: standing ? null : landingAt(seconds),
    unloading: standing ? null : unloadingAt(seconds),
  };
}

function copOf(skeleton: SkeletonTransforms, side: Side, contacts: Contacts): Point {
  const progress = contacts.gait === 'flat' ? MID_FOOT : contacts.progress[side];
  const along = lerp(FOOT.heelZ, FOOT.toeHingeZ, progress);
  const [x, , z] = localToWorld(skeleton[FOOT_SEGMENTS[side]], [0, FOOT.soleY, along]);
  return [x, 0, z];
}

function centreOfMass(skeleton: SkeletonTransforms, load: Load | null): Point {
  const sum = [0, 0, 0];
  let total = 0;
  const add = (kg: number, [x, y, z]: Point) => {
    sum[0] += kg * x;
    sum[1] += kg * y;
    sum[2] += kg * z;
    total += kg;
  };
  MASS_POINTS.forEach(({ id, kg, local }) => add(kg, localToWorld(skeleton[id], local)));
  if (load) add(load.kg, load.point);
  return [sum[0] / total, sum[1] / total, sum[2] / total];
}

function leftShareBetween(com: Point, right: Point, left: Point): number {
  const spanX = left[0] - right[0];
  const spanZ = left[2] - right[2];
  const spanSq = spanX * spanX + spanZ * spanZ;
  if (spanSq < MIN_SPAN_SQ) return EVEN_SHARE;
  return clamp(((com[0] - right[0]) * spanX + (com[2] - right[2]) * spanZ) / spanSq, 0, 1);
}

function leftShareOn(side: Side): number {
  return side === 'left' ? 1 : 0;
}

function doubleSupportShare(com: Point, right: Point, left: Point, contacts: Contacts): number {
  const still = leftShareBetween(com, right, left);
  const { landing, unloading } = contacts;
  if (unloading) return lerp(still, 1 - leftShareOn(unloading.side), unloading.done);
  if (!landing) return still;
  const settled = landing.takesAll ? leftShareOn(landing.side) : still;
  return lerp(1 - leftShareOn(landing.side), settled, landing.done);
}

function between(right: Point, left: Point, leftShare: number): Point {
  return [lerp(right[0], left[0], leftShare), 0, lerp(right[2], left[2], leftShare)];
}

export function balanceAt(
  skeleton: SkeletonTransforms,
  contacts: Contacts,
  load: Load | null,
): BalanceReading {
  const com = centreOfMass(skeleton, load);
  const down = feetDown(skeleton);
  const copRight = down.right ? copOf(skeleton, 'right', contacts) : null;
  const copLeft = down.left ? copOf(skeleton, 'left', contacts) : null;
  const leftShare =
    copRight && copLeft
      ? doubleSupportShare(com, copRight, copLeft, contacts)
      : leftShareOn(copLeft ? 'left' : 'right');
  const cop =
    copRight && copLeft ? between(copRight, copLeft, leftShare) : (copLeft ?? copRight ?? com);
  const weight = (BODY_MASS_KG + (load?.kg ?? 0)) * GRAVITY;
  return {
    com,
    cop,
    copLeft,
    copRight,
    leftDown: down.left,
    rightDown: down.right,
    leftShare,
    groundLeft: leftShare * weight,
    groundRight: (1 - leftShare) * weight,
    lead: com[2] - cop[2],
  };
}
