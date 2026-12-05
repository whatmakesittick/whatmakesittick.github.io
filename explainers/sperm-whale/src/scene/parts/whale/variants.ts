import { toRadians } from '@core/math';
import { BABYSITTER_LENGTH_M, BODY_LENGTH_M, CALF_LENGTH_M } from '../../../model/scale';
import { ADULT_SKIN, CALF_SKIN } from './skin/skinMaterial';
import { ADULT_STROKE } from './strokePose';
import type { StrokeShape } from './strokePose';
import type { WhaleVariant } from './whale';

const ADULT_HEAD_SHARE = 0.274;
const CALF_HEAD_SHARE = 0.255;
const CALF_STROKE_PERIOD_SCALE = 0.7;

const CALF_STROKE: StrokeShape = {
  ...ADULT_STROKE,
  tipPeakToPeakShare: 0.17,
  flukePitchRad: toRadians(20),
};

export const MOTHER: WhaleVariant = {
  id: 'mother',
  lengthM: BODY_LENGTH_M,
  headShare: ADULT_HEAD_SHARE,
  jawHingeShare: ADULT_SKIN.mouthEndShare,
  strokePeriodScale: 1,
  skin: ADULT_SKIN,
  stroke: ADULT_STROKE,
};

export const BABYSITTER: WhaleVariant = {
  ...MOTHER,
  id: 'babysitter',
  lengthM: BABYSITTER_LENGTH_M,
};

export const CALF: WhaleVariant = {
  id: 'calf',
  lengthM: CALF_LENGTH_M,
  headShare: CALF_HEAD_SHARE,
  jawHingeShare: CALF_SKIN.mouthEndShare,
  strokePeriodScale: CALF_STROKE_PERIOD_SCALE,
  skin: CALF_SKIN,
  stroke: CALF_STROKE,
};
