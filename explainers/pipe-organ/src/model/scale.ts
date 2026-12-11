import { clamp } from '@core/math';
import { PITCH_NAMES } from '../ids';
import type { FamilyId, PitchName } from '../ids';

export const SOUND_SPEED = 343;
export const NOTE_RANGE = { min: 36, max: 96 } as const;

const A4_MIDI = 69;
const A4_HZ = 440;
const SEMITONES_PER_OCTAVE = 12;
const MIDI_OCTAVE_OFFSET = 1;

export function noteHz(midi: number): number {
  return A4_HZ * 2 ** ((midi - A4_MIDI) / SEMITONES_PER_OCTAVE);
}

export interface NoteName {
  name: PitchName;
  octave: number;
}

export function noteName(midi: number): NoteName {
  return {
    name: PITCH_NAMES[midi % SEMITONES_PER_OCTAVE],
    octave: Math.floor(midi / SEMITONES_PER_OCTAVE) - MIDI_OCTAVE_OFFSET,
  };
}

const LOW_C_HZ = noteHz(NOTE_RANGE.min);
const LOW_C_DIAMETER_M = 0.15;
const DIAMETER_HALVING_SEMITONES = 16;

export function principalDiameter(hz: number): number {
  const semitones = SEMITONES_PER_OCTAVE * Math.log2(hz / LOW_C_HZ);
  return LOW_C_DIAMETER_M * 2 ** (-semitones / DIAMETER_HALVING_SEMITONES);
}

export type PipeKind = 'open' | 'stopped';

const WAVE_SHARE: Readonly<Record<PipeKind, number>> = { open: 2, stopped: 4 };

export function idealLength(hz: number, kind: PipeKind): number {
  return SOUND_SPEED / (WAVE_SHARE[kind] * hz);
}

const OPEN_END_DIAMETERS = 0.3;
const MOUTH_DIAMETERS = 0.6;
const FOOT_DIAMETERS = 3;
const FOOT_RANGE_M = { min: 0.06, max: 0.45 } as const;

export const DIAMETER_SHARE: Readonly<Record<FamilyId, number>> = {
  principal: 1,
  flute: 1.15,
  reed: 1.2,
};

export const REED_THROAT_SHARE = 0.3;

export interface PipeSize {
  diameterM: number;
  footM: number;
  lengthM: number;
}

function speakingLength(family: FamilyId, hz: number, base: number): number {
  if (family === 'flute') {
    return idealLength(hz, 'stopped') - MOUTH_DIAMETERS * base * DIAMETER_SHARE.flute;
  }
  return idealLength(hz, 'open') - (OPEN_END_DIAMETERS + MOUTH_DIAMETERS) * base;
}

export function pipeSize(family: FamilyId, hz: number): PipeSize {
  const base = principalDiameter(hz);
  return {
    diameterM: base * DIAMETER_SHARE[family],
    footM: clamp(FOOT_DIAMETERS * base, FOOT_RANGE_M.min, FOOT_RANGE_M.max),
    lengthM: speakingLength(family, hz, base),
  };
}
