import { smoothstep } from '@core/math';
import type { CaptureReading, EyeId, Inputs, MotionId, PictureId } from '../ids';

export const EXPOSURE_STEPS = [0.5, 1, 2, 4, 8, 15, 25] as const;
export const DEFAULT_EXPOSURE_STEP = 4;
export const EXPOSURE_RANGE = {
  min: 0,
  max: EXPOSURE_STEPS.length - 1,
  step: 1,
  default: DEFAULT_EXPOSURE_STEP,
} as const;

const COLOUR_LOG_KR = { start: 0.3, end: 1.7 } as const;

export function colourShare(kilorayleigh: number): number {
  return smoothstep(Math.log10(kilorayleigh), COLOUR_LOG_KR.start, COLOUR_LOG_KR.end);
}

const EYE_KR = { hint: 3.2, green: 32 } as const;

export function eyeSees(kilorayleigh: number): EyeId {
  if (kilorayleigh < EYE_KR.hint) return 'grey';
  return kilorayleigh < EYE_KR.green ? 'hint' : 'green';
}

const COLLECTED = { rich: 30, tooBright: 1200 } as const;

export function pictureShows(kilorayleigh: number, seconds: number): PictureId {
  const collected = kilorayleigh * seconds;
  if (collected < COLLECTED.rich) return 'faint';
  return collected > COLLECTED.tooBright ? 'tooBright' : 'rich';
}

const MOTION_S = { sharp: 2, soft: 8 } as const;

export function motionShows(seconds: number): MotionId {
  if (seconds <= MOTION_S.sharp) return 'sharp';
  return seconds <= MOTION_S.soft ? 'soft' : 'smeared';
}

const FULL_PICTURE = 300;
const EYE = { at: 5, light: 0.28, power: 0.4 } as const;
const FITTED = { at: 5, light: 0.35, power: 0.45 } as const;
const EYE_S = 0.1;

function adapted(kilorayleigh: number, { at, light, power }: Record<keyof typeof EYE, number>) {
  return (light * (kilorayleigh / at) ** power) / kilorayleigh;
}

export function smearOf(seconds: number): number {
  const [shortest, longest] = [EXPOSURE_STEPS[0], EXPOSURE_STEPS[EXPOSURE_STEPS.length - 1]];
  return smoothstep(Math.log(seconds), Math.log(shortest), Math.log(longest));
}

export type CaptureInputs = Pick<Inputs, 'sight' | 'preset' | 'capture' | 'exposureStep'>;

export function captureAt(inputs: CaptureInputs, kilorayleigh: number): CaptureReading {
  const { sight, preset, capture, exposureStep } = inputs;
  const seconds = EXPOSURE_STEPS[exposureStep ?? DEFAULT_EXPOSURE_STEP];
  if (sight === 'ground' && capture === 'eye') {
    return { mode: 'eye', seconds: EYE_S, gain: adapted(kilorayleigh, EYE), smear: 0 };
  }
  if (sight === 'ground' && (preset === 'watch' || exposureStep !== null)) {
    return { mode: 'camera', seconds, gain: seconds / FULL_PICTURE, smear: smearOf(seconds) };
  }
  return { mode: 'fitted', seconds, gain: adapted(kilorayleigh, FITTED), smear: 0 };
}
