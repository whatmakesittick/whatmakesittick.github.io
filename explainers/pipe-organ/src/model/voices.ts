import type { FamilyId, PipeSpeech } from '../ids';
import { MOMENTS } from './note';
import { attackSeconds, speechAt } from './speech';
import type { SpeechInputs } from './speech';
import { STOP_GAIN } from './tone';

export interface VoiceSpec {
  id: string;
  family: FamilyId;
  hz: number;
  gain: number;
  attackSeconds: number;
}

function isBlowing(phase: number): boolean {
  return phase >= MOMENTS.jet && phase < MOMENTS.palletShut;
}

export function soundingPipes(state: SpeechInputs): readonly PipeSpeech[] {
  if (!isBlowing(state.phase)) return [];
  return speechAt(state).pipes.filter((pipe) => pipe.fed > 0);
}

export function voiceSpecs(state: SpeechInputs): VoiceSpec[] {
  return soundingPipes(state).map((pipe) => ({
    id: `${state.note}:${pipe.id}`,
    family: pipe.family,
    hz: pipe.hz,
    gain: STOP_GAIN[pipe.stop],
    attackSeconds: attackSeconds(pipe),
  }));
}
