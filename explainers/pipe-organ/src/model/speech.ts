import { smoothstep } from '@core/math';
import type { FamilyId, KeyPipe, PipeSpeech, SpeechReading, StopId } from '../ids';
import { MOMENTS, channelWind, footWind, keyDip, palletOpen, speakSeconds } from './note';
import { pipesOfKey } from './stops';

export const ATTACK_CYCLES: Readonly<Record<FamilyId, number>> = {
  principal: 50,
  flute: 28,
  reed: 20,
};

export const BREATH_NOISE = 0.08;
const RESERVOIR_SAG = 0.15;
const MOUTH_ORDER: readonly StopId[] = [
  'principal8',
  'gedackt8',
  'octave4',
  'fifteenth2',
  'mixture',
];

export function attackSeconds(pipe: Pick<KeyPipe, 'family' | 'hz'>): number {
  return ATTACK_CYCLES[pipe.family] / pipe.hz;
}

function attackShare(units: number, attack: number): number {
  return smoothstep(speakSeconds(units) / attack);
}

function releaseShare(units: number): number {
  return 1 - smoothstep(units, MOMENTS.palletShut, MOMENTS.silent);
}

function isSilent(units: number): boolean {
  return units < MOMENTS.jet || units >= MOMENTS.silent;
}

export function pipeLevel(units: number, attack: number): number {
  if (isSilent(units)) return 0;
  return attackShare(units, attack) * releaseShare(units);
}

export function pipeNoise(units: number, attack: number): number {
  if (isSilent(units)) return 0;
  return Math.max(BREATH_NOISE, 1 - attackShare(units, attack)) * releaseShare(units);
}

export interface SpeechInputs {
  phase: number;
  note: number;
  stops: readonly StopId[];
  blower: boolean;
}

function speakingPipe(pipe: KeyPipe, { phase, stops, blower }: SpeechInputs): PipeSpeech {
  if (!blower || !stops.includes(pipe.stop)) return { ...pipe, fed: 0, level: 0, noise: 0 };
  const attack = attackSeconds(pipe);
  return {
    ...pipe,
    fed: footWind(phase),
    level: pipeLevel(phase, attack),
    noise: pipeNoise(phase, attack),
  };
}

export function mouthPipe(
  pipes: readonly PipeSpeech[],
  stops: readonly StopId[],
): PipeSpeech | null {
  const stop = MOUTH_ORDER.find((candidate) => stops.includes(candidate));
  return pipes.find((pipe) => pipe.stop === stop) ?? null;
}

function windSupply({ phase, stops, blower }: SpeechInputs) {
  if (!blower) return { channelWind: 0, reservoirLift: 0, regulatorOpen: 0 };
  const channel = channelWind(phase);
  const draw = stops.length > 0 ? channel : 0;
  return {
    channelWind: channel,
    reservoirLift: 1 - RESERVOIR_SAG * draw,
    regulatorOpen: draw,
  };
}

export function speechAt(inputs: SpeechInputs): SpeechReading {
  const pipes = pipesOfKey(inputs.note).map((pipe) => speakingPipe(pipe, inputs));
  return {
    keyDip: keyDip(inputs.phase),
    palletOpen: palletOpen(inputs.phase),
    ...windSupply(inputs),
    pipes,
    mouth: mouthPipe(pipes, inputs.stops),
  };
}
