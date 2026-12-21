import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { toDegrees, toRadians } from '@core/math';
import { FIT_IDS, GAIT_IDS, SIDE_IDS } from '../../ids';
import type { FitId, GaitId, Point, Pose, SegmentId, Side, SkeletonTransforms } from '../../ids';
import { CYCLE_SECONDS, FIT_KEYS, HEEL_STRIKES, STEP_SECONDS } from '../phases';
import { robotAt } from '../robot';
import {
  FOOT,
  GRASP_POINT,
  JOINT_SPECS,
  SEGMENT_ENDS,
  forwardKinematics,
  localToWorld,
} from '../skeleton';
import { basePose } from './body';
import { LAST_STRIKE_SECONDS, footPhaseAt } from './feet';
import { poseAt } from '.';

const STEP = 0.02;
const DOWN_M = 0.003;
const PART_KG = 2.2;
const SEGMENT_MASS_KG: Readonly<Record<string, number>> = {
  head: 3.0,
  chest: 19.9,
  pelvis: 6.0,
  UpperArm: 1.8,
  Forearm: 1.6,
  Hand: 0.6,
  Thigh: 5.5,
  Shin: 3.2,
  Foot: 1.0,
  Toe: 0.2,
};
const LIMITS = {
  slipMm: 5,
  floorMm: -2,
  clearanceMm: 15,
  doubleSupport: [0.2, 0.35],
  pelvisJerkMm: 5,
  jointJerkDeg: 6,
  toeJerkDeg: 8,
  speed: [0.52, 0.62],
  leadBehindGen2M: -0.02,
  leadAheadGen2M: 0.1,
  leadFlatM: 0.01,
  loadShare: 0.005,
  liftedShare: 1e-9,
  idleShare: 0.01,
  idleSeconds: 0.07,
};
const MID_SWING = [0.4, 0.6];
const LEG_JOINT = /Hip|Knee|Ankle|Toe|torso/;
const LIMIT_SLACK = 1e-9;
const KNEE_BENDS_DEG = [0, 40, 110];
const STEP_COUNT = HEEL_STRIKES.length;
const TOE_BASE: Point = [0, FOOT.soleY - FOOT.toeHingeY, 0];
const TOE_TIP: Point = [0, FOOT.soleY - FOOT.toeHingeY, FOOT.toeTipZ - FOOT.toeHingeZ];
const HEEL: Point = [0, FOOT.soleY, FOOT.heelZ];

interface Frame {
  readonly at: number;
  readonly pose: Pose;
  readonly skeleton: SkeletonTransforms;
}

function frames(fit: FitId, gait: GaitId, end = CYCLE_SECONDS): Frame[] {
  return Array.from({ length: Math.round(end / STEP) + 1 }, (_, i) => {
    const at = i * STEP;
    const pose = poseAt(at, { fit, gait, kneeBend: null });
    return { at, pose, skeleton: forwardKinematics(pose) };
  });
}

function soles(skeleton: SkeletonTransforms, side: Side): Point[] {
  return [
    localToWorld(skeleton[`${side}Foot`], HEEL),
    localToWorld(skeleton[`${side}Toe`], TOE_BASE),
    localToWorld(skeleton[`${side}Toe`], TOE_TIP),
  ];
}

function segmentMass(id: SegmentId): number {
  return SEGMENT_MASS_KG[id] ?? SEGMENT_MASS_KG[id.replace(/^(right|left)/, '')] ?? 0;
}

function centreOfMass(skeleton: SkeletonTransforms, held: boolean): Point {
  const sum = [0, 0, 0];
  let mass = 0;
  const add = (point: Point, kg: number) => {
    point.forEach((value, i) => (sum[i] += value * kg));
    mass += kg;
  };
  (Object.keys(skeleton) as SegmentId[]).forEach((id) => {
    const kg = segmentMass(id);
    if (!kg) return;
    const [x, y, z] = SEGMENT_ENDS[id];
    add(localToWorld(skeleton[id], [x / 2, y / 2, z / 2]), kg);
  });
  if (held) add(localToWorld(skeleton.rightHand, GRASP_POINT.right), PART_KG);
  return [sum[0] / mass, sum[1] / mass, sum[2] / mass];
}

function centreOfPressure(side: Side, at: number, gait: GaitId): Point {
  const phase = footPhaseAt(side, at);
  if (phase.kind !== 'stance') throw new Error('foot not down');
  const { ankle, lands, lifts } = phase.step;
  const progress = gait === 'gen2' ? Math.min((at - lands) / (lifts - lands), 1) : 0.5;
  const z = ankle[2] + FOOT.heelZ + progress * (FOOT.toeHingeZ - FOOT.heelZ);
  return [ankle[0], 0, z];
}

function rightShare(com: Point, right: Point, left: Point): number {
  const dx = right[0] - left[0];
  const dz = right[2] - left[2];
  const along = ((com[0] - left[0]) * dx + (com[2] - left[2]) * dz) / (dx * dx + dz * dz);
  return Math.min(Math.max(along, 0), 1);
}

interface PageLead {
  readonly flat: Worst;
  readonly behind: Worst;
  readonly ahead: Worst;
  readonly lifted: Worst;
  readonly idle: Worst;
}

function pageReadings(fit: FitId, gait: GaitId): PageLead {
  const flat = worst(0);
  const behind = worst(-Infinity);
  const ahead = worst(Infinity);
  const lifted = worst(0);
  const idle = worst(0);
  const idleSince: Record<Side, number | null> = { right: null, left: null };
  const steps = new Map<number, { low: number; high: number }>();
  Array.from({ length: Math.round(CYCLE_SECONDS / STEP) + 1 }, (_, i) => i * STEP).forEach((at) => {
    const { balance } = robotAt(at, { fit, gait, kneeBend: null, grip: 'right' });
    const where = `${at.toFixed(2)} s`;
    if (!balance.rightDown) above(lifted, 1 - balance.leftShare, `right ${where}`);
    if (!balance.leftDown) above(lifted, balance.leftShare, `left ${where}`);
    SIDE_IDS.forEach((side) => {
      const down = side === 'right' ? balance.rightDown : balance.leftDown;
      const share = side === 'right' ? 1 - balance.leftShare : balance.leftShare;
      if (!down || share >= LIMITS.idleShare) idleSince[side] = null;
      else idleSince[side] ??= at;
      const since = idleSince[side];
      if (since !== null) above(idle, at - since, `${side} ${where}`);
    });
    if (at > FIT_KEYS.settleStart) return;
    above(flat, Math.abs(balance.lead), where);
    const step = Math.min(Math.floor(at / STEP_SECONDS), STEP_COUNT - 1);
    const range = steps.get(step) ?? { low: Infinity, high: -Infinity };
    steps.set(step, {
      low: Math.min(range.low, balance.lead),
      high: Math.max(range.high, balance.lead),
    });
  });
  steps.forEach(({ low, high }, step) => {
    above(behind, low, `step ${step}`);
    below(ahead, high, `step ${step}`);
  });
  return { flat, behind, ahead, lifted, idle };
}

function walking(frame: Frame): boolean {
  return frame.at <= LAST_STRIKE_SECONDS;
}

function planted(at: number): Side[] {
  return SIDE_IDS.filter((side) => footPhaseAt(side, at).kind === 'stance');
}

interface Worst {
  value: number;
  where: string;
}

function worst(initial: number): Worst {
  return { value: initial, where: '' };
}

function above(record: Worst, value: number, where: string): void {
  if (value > record.value) Object.assign(record, { value, where });
}

function below(record: Worst, value: number, where: string): void {
  if (value < record.value) Object.assign(record, { value, where });
}

function measure(fit: FitId, gait: GaitId) {
  const all = frames(fit, gait);
  const slip = worst(0);
  const floor = worst(0);
  const clearance = worst(Infinity);
  const pelvisJerk = worst(0);
  const jointJerk = worst(0);
  const toeJerk = worst(0);
  const anchors = new Map<string, Point>();
  all.forEach(({ at, skeleton }) =>
    SIDE_IDS.forEach((side) => {
      const phase = footPhaseAt(side, at);
      soles(skeleton, side).forEach((point, i) => {
        below(floor, point[1] * 1000, `${side} ${at.toFixed(2)} s`);
        const key = `${side}${i}`;
        if (phase.kind !== 'stance' || point[1] > DOWN_M) {
          if (phase.kind !== 'stance') anchors.delete(key);
          return;
        }
        const anchor = anchors.get(key) ?? point;
        anchors.set(key, anchor);
        const drift = Math.hypot(point[0] - anchor[0], point[2] - anchor[2]) * 1000;
        above(slip, drift, `${side} sole ${i} ${at.toFixed(2)} s`);
      });
      const inMiddle =
        phase.kind === 'swing' && phase.progress >= MID_SWING[0] && phase.progress <= MID_SWING[1];
      if (inMiddle)
        below(clearance, soles(skeleton, side)[2][1] * 1000, `${side} ${at.toFixed(2)} s`);
    }),
  );
  all.slice(2).forEach(({ at, pose }, i) => {
    const [before, now] = [all[i].pose, all[i + 1].pose];
    const jerk = pose.root.position.map(
      (value, k) => value - 2 * now.root.position[k] + before.root.position[k],
    );
    above(pelvisJerk, Math.hypot(...jerk) * 1000, `${at.toFixed(2)} s`);
    (Object.keys(pose.joints) as (keyof typeof pose.joints)[]).forEach((id) => {
      if (!/Hip|Knee|Ankle|Toe|torso/.test(id)) return;
      const change = pose.joints[id] - 2 * now.joints[id] + before.joints[id];
      above(
        id.includes('Toe') ? toeJerk : jointJerk,
        toDegrees(Math.abs(change)),
        `${id} ${at.toFixed(2)} s`,
      );
    });
  });
  const walk = all.filter(walking);
  const doubleShare = walk.filter(({ at }) => planted(at).length === 2).length / walk.length;
  const first = walk[0].pose.root.position[2];
  const last = walk[walk.length - 1].pose.root.position[2];
  const speed = (last - first) / LAST_STRIKE_SECONDS;
  const load = worst(Infinity);
  walk.forEach(({ at, skeleton }) => {
    const down = planted(at);
    const com = centreOfMass(skeleton, true);
    if (down.length === 2) {
      const right = centreOfPressure('right', at, gait);
      const left = centreOfPressure('left', at, gait);
      const withPart = rightShare(com, right, left);
      const without = rightShare(centreOfMass(skeleton, false), right, left);
      below(load, withPart - without, `${at.toFixed(2)} s`);
    }
  });
  return {
    slip,
    floor,
    clearance,
    pelvisJerk,
    jointJerk,
    toeJerk,
    doubleShare,
    speed,
    load,
    ...pageReadings(fit, gait),
  };
}

const RESULTS = FIT_IDS.flatMap((fit) =>
  GAIT_IDS.map((gait) => ({ fit, gait, ...measure(fit, gait) })),
);

function table(): string {
  const rows = RESULTS.flatMap(({ fit, gait, ...r }) => [
    `| stance slip, ${fit} ${gait} | ${LIMITS.slipMm} mm | ${r.slip.value.toFixed(1)} mm | ${r.slip.where} |`,
    `| sole below floor, ${fit} ${gait} | ${LIMITS.floorMm} mm | ${r.floor.value.toFixed(1)} mm | ${r.floor.where} |`,
    `| mid-swing toe clearance, ${fit} ${gait} | ${LIMITS.clearanceMm} mm | ${r.clearance.value.toFixed(1)} mm | ${r.clearance.where} |`,
    `| double support, ${fit} ${gait} | 20 to 35 % | ${(r.doubleShare * 100).toFixed(1)} % | walk |`,
    `| pelvis jerk (second difference), ${fit} ${gait} | ${LIMITS.pelvisJerkMm} mm | ${r.pelvisJerk.value.toFixed(2)} mm | ${r.pelvisJerk.where} |`,
    `| leg and torso joint jerk, ${fit} ${gait} | ${LIMITS.jointJerkDeg} deg | ${r.jointJerk.value.toFixed(2)} deg | ${r.jointJerk.where} |`,
    `| toe hinge jerk, ${fit} ${gait} | ${LIMITS.toeJerkDeg} deg | ${r.toeJerk.value.toFixed(2)} deg | ${r.toeJerk.where} |`,
    `| walk speed, ${fit} ${gait} | 0.57 +- 0.05 m/s | ${r.speed.toFixed(3)} m/s | 0 to 9.1 s |`,
    ...(gait === 'gen2'
      ? [
          `| page lead, least behind in a step, ${fit} | <= ${LIMITS.leadBehindGen2M * 100} cm | ${(r.behind.value * 100).toFixed(1)} cm | ${r.behind.where} |`,
          `| page lead, least ahead in a step, ${fit} | >= ${LIMITS.leadAheadGen2M * 100} cm | ${(r.ahead.value * 100).toFixed(1)} cm | ${r.ahead.where} |`,
        ]
      : [
          `| page lead off the pressure point, 0 to 9.8 s, ${fit} | ${LIMITS.leadFlatM * 100} cm | ${(r.flat.value * 100).toFixed(1)} cm | ${r.flat.where} |`,
        ]),
    `| weight share on a lifted foot, ${fit} ${gait} | 0 | ${r.lifted.value.toFixed(3)} | ${r.lifted.where || 'none'} |`,
    `| foot down with under 1 % of the weight, ${fit} ${gait} | ${LIMITS.idleSeconds} s | ${r.idle.value.toFixed(2)} s | ${r.idle.where || 'none'} |`,
    `| right share rise with the part, ${fit} ${gait} | ${LIMITS.loadShare * 100} pp | ${(r.load.value * 100).toFixed(2)} pp | ${r.load.where} |`,
  ]);
  return ['| probe | limit | worst | where |', '| --- | --- | --- | --- |', ...rows].join('\n');
}

describe('walk probes', () => {
  if (process.env.PROBE_TABLE) writeFileSync(process.env.PROBE_TABLE, `${table()}\n`);

  RESULTS.forEach(({ fit, gait, ...r }) =>
    describe(`${fit} fit, ${gait} gait`, () => {
      it('keeps every stance sole point within 5 mm of where it touched down', () => {
        expect(r.slip.value).toBeLessThanOrEqual(LIMITS.slipMm);
      });
      it('keeps the soles above the floor and the swing toe clear', () => {
        expect(r.floor.value).toBeGreaterThanOrEqual(LIMITS.floorMm);
        expect(r.clearance.value).toBeGreaterThanOrEqual(LIMITS.clearanceMm);
      });
      it('spends 20 to 35 percent of the walk in double support', () => {
        expect(r.doubleShare).toBeGreaterThanOrEqual(LIMITS.doubleSupport[0]);
        expect(r.doubleShare).toBeLessThanOrEqual(LIMITS.doubleSupport[1]);
      });
      it('moves the pelvis and the leg joints without jumps', () => {
        expect(r.pelvisJerk.value).toBeLessThanOrEqual(LIMITS.pelvisJerkMm);
        expect(r.jointJerk.value).toBeLessThanOrEqual(LIMITS.jointJerkDeg);
        expect(r.toeJerk.value).toBeLessThanOrEqual(LIMITS.toeJerkDeg);
      });
      it('walks at 0.57 m/s over the 13 full steps', () => {
        expect(r.speed).toBeGreaterThanOrEqual(LIMITS.speed[0]);
        expect(r.speed).toBeLessThanOrEqual(LIMITS.speed[1]);
      });
      it('reads the centre of mass behind then far ahead in every gen2 step', () => {
        if (gait !== 'gen2') return;
        expect(r.behind.value).toBeLessThanOrEqual(LIMITS.leadBehindGen2M);
        expect(r.ahead.value).toBeGreaterThanOrEqual(LIMITS.leadAheadGen2M);
      });
      it('keeps the flat pressure point under the centre of mass through the walk', () => {
        if (gait !== 'flat') return;
        expect(r.flat.value).toBeLessThanOrEqual(LIMITS.leadFlatM);
      });
      it('lifts a foot only once its weight has moved to the other, and not long after', () => {
        expect(r.lifted.value).toBeLessThanOrEqual(LIMITS.liftedShare);
        expect(r.idle.value).toBeLessThanOrEqual(LIMITS.idleSeconds);
      });
      it('puts more weight on the right foot with the part held', () => {
        expect(r.load.value).toBeGreaterThanOrEqual(LIMITS.loadShare);
      });
    }),
  );

  it('keeps the leg and torso joints inside their limits before clamping', () => {
    const outside = (pose: Pose) =>
      (Object.keys(pose.joints) as (keyof typeof pose.joints)[]).filter((id) => {
        if (!LEG_JOINT.test(id)) return false;
        const { min, max } = JOINT_SPECS[id];
        return pose.joints[id] < min - LIMIT_SLACK || pose.joints[id] > max + LIMIT_SLACK;
      });
    GAIT_IDS.forEach((gait) => {
      const at = (i: number) => i * STEP;
      Array.from({ length: Math.round(CYCLE_SECONDS / STEP) + 1 }, (_, i) => {
        expect(outside(basePose(at(i), gait, null))).toEqual([]);
        KNEE_BENDS_DEG.forEach((knee) =>
          expect(outside(basePose(at(i), gait, toRadians(knee)))).toEqual([]),
        );
      });
    });
  });

  it('ends the walk before the settle', () => {
    expect(LAST_STRIKE_SECONDS).toBeLessThan(FIT_KEYS.settleStart);
  });
});
