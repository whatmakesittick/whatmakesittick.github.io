import { ADULT_SKIN, CALF_SKIN } from './skin/skinMaterial';
import { ADULT_STROKE } from './strokePose';
import type { StrokeShape } from './strokePose';
import type { WhaleVariant } from './whale';

const CALF_STROKE: StrokeShape = { ...ADULT_STROKE, heaveAmplitudeM: 0.06, surgeAmplitudeM: 0.025 };

export const MOTHER: WhaleVariant = {
  id: 'mother',
  lengthM: 12,
  headShare: 0.274,
  skin: ADULT_SKIN,
  stroke: ADULT_STROKE,
};

export const CALF: WhaleVariant = {
  id: 'calf',
  lengthM: 4,
  headShare: 0.255,
  skin: CALF_SKIN,
  stroke: CALF_STROKE,
};
