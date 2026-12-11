import type { PipeSpeech, PipeStageId } from '../ids';
import { MOMENTS, footWind, phaseAt } from '../model/note';
import { speechAt } from '../model/speech';
import type { SpeechInputs } from '../model/speech';

const NOISY_LEVEL = 0.2;

function singingStage(phase: number, mouth: PipeSpeech): PipeStageId {
  if (mouth.level >= 1) return 'steady';
  if (phaseAt(phase) === 'speak' && mouth.level < NOISY_LEVEL) return 'noisy';
  return 'building';
}

export function pipeStage(state: SpeechInputs): PipeStageId {
  const { phase, blower } = state;
  const { mouth } = speechAt(state);
  if (!mouth) return 'noFlue';
  if (!blower) return 'noWind';
  if (phase >= MOMENTS.silent) return 'waiting';
  if (phase >= MOMENTS.palletShut) return 'ending';
  if (phase < MOMENTS.jet) return footWind(phase) > 0 ? 'filling' : 'waiting';
  return singingStage(phase, mouth);
}
