import { smoothstep } from '@core/math';
import type { GaitId, Side } from '../../ids';
import { FOOTFALLS } from '../layout';
import type { Footfall } from '../layout';
import { STEP_BACK_TRANSFERS } from '../balance';
import { CLOSING_STEP, HEEL_STRIKES } from '../phases';
import { STANCE_SHARE, STRIDE_SECONDS, strideShare } from './gaitCurve';
import { stanceFootPitch } from './gait';
import type { FootPose } from './legs';
import { rolledFoot } from './roll';

export const LAST_STRIKE_SECONDS = HEEL_STRIKES[HEEL_STRIKES.length - 1].lands;

const TOE_RELAX_SHARE = 0.5;
const BACK_STEP_LIFTS: Readonly<Record<Side, number>> = {
  right: STEP_BACK_TRANSFERS.offRight.end,
  left: STEP_BACK_TRANSFERS.ontoRight.end,
};

interface Step extends Footfall {
  readonly lifts: number;
  readonly rolls: boolean;
  readonly walking: boolean;
}

export interface Planted {
  readonly kind: 'stance';
  readonly step: Step;
  readonly legShare: number;
}

export interface Swinging {
  readonly kind: 'swing';
  readonly from: Step;
  readonly to: Step;
  readonly progress: number;
}

export type FootPhase = Planted | Swinging;

function isWalkingStrike({ lands }: Footfall): boolean {
  return lands >= 0 && lands <= LAST_STRIKE_SECONDS;
}

function liftsInStride(footfall: Footfall | undefined): boolean {
  return !!footfall && (isWalkingStrike(footfall) || footfall.lands === CLOSING_STEP.lands);
}

function stepsOf(side: Side): readonly Step[] {
  const footfalls = FOOTFALLS.filter((footfall) => footfall.side === side);
  return footfalls.map((footfall, i) => {
    const rolls = liftsInStride(footfalls[i + 1]);
    return {
      ...footfall,
      rolls,
      walking: footfall.lands <= LAST_STRIKE_SECONDS,
      lifts: rolls
        ? footfall.lands + STANCE_SHARE * STRIDE_SECONDS
        : footfalls[i + 1]
          ? BACK_STEP_LIFTS[side]
          : Infinity,
    };
  });
}

const STEPS: Readonly<Record<Side, readonly Step[]>> = {
  right: stepsOf('right'),
  left: stepsOf('left'),
};

export function footPhaseAt(side: Side, seconds: number): FootPhase {
  const steps = STEPS[side];
  const next = steps.findIndex(({ lands }) => lands > seconds);
  const index = next === -1 ? steps.length - 1 : Math.max(next - 1, 0);
  const step = steps[index];
  const following = steps[index + 1];
  if (!following || seconds < step.lifts) {
    return { kind: 'stance', step, legShare: (seconds - step.lands) / STRIDE_SECONDS };
  }
  const progress = (seconds - step.lifts) / (following.lands - step.lifts);
  return { kind: 'swing', from: step, to: following, progress };
}

export function rollsOnData(step: Step, gait: GaitId): boolean {
  return gait === 'gen2' && step.walking;
}

export function stanceFoot(step: Step, seconds: number, gait: GaitId): FootPose {
  if (!rollsOnData(step, gait)) return { ankle: step.ankle, pitch: 0, toe: 0 };
  const legShare = (seconds - step.lands) / STRIDE_SECONDS;
  return rolledFoot(step.ankle, stanceFootPitch(legShare, strideShare(seconds), step.rolls));
}

export function relaxedToe(lift: FootPose, progress: number): number {
  return lift.toe * (1 - smoothstep(progress, 0, TOE_RELAX_SHARE));
}
