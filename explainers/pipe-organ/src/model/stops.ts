import { PIPE_STOP_IDS, REGISTRATION_IDS, STOP_IDS } from '../ids';
import type { FamilyId, KeyPipe, RegistrationId, StopId } from '../ids';
import { noteHz } from './scale';

export const STOP_FAMILY: Readonly<Record<StopId, FamilyId>> = {
  principal8: 'principal',
  octave4: 'principal',
  fifteenth2: 'principal',
  mixture: 'principal',
  gedackt8: 'flute',
  trumpet8: 'reed',
};

interface MixtureBreak {
  from: number;
  ratios: readonly number[];
}

const MIXTURE_BREAKS: readonly MixtureBreak[] = [
  { from: 72, ratios: [2, 3, 4] },
  { from: 60, ratios: [3, 4, 6] },
  { from: 48, ratios: [4, 6, 8] },
  { from: 36, ratios: [6, 8, 12] },
];

export function mixtureRatios(note: number): readonly number[] {
  const found = MIXTURE_BREAKS.find(({ from }) => note >= from);
  return (found ?? MIXTURE_BREAKS[MIXTURE_BREAKS.length - 1]).ratios;
}

const FIXED_RATIOS: Readonly<Record<Exclude<StopId, 'mixture'>, number>> = {
  principal8: 1,
  octave4: 2,
  fifteenth2: 4,
  gedackt8: 1,
  trumpet8: 1,
};

function stopRatios(stop: StopId, note: number): readonly number[] {
  return stop === 'mixture' ? mixtureRatios(note) : [FIXED_RATIOS[stop]];
}

export function pipesOfKey(note: number): readonly KeyPipe[] {
  const written = noteHz(note);
  return STOP_IDS.flatMap((stop) =>
    stopRatios(stop, note).map((ratio, rank) => ({
      id: `${stop}:${rank}`,
      stop,
      rank,
      family: STOP_FAMILY[stop],
      ratio,
      hz: written * ratio,
    })),
  );
}

export const REGISTRATIONS: Readonly<Record<RegistrationId, readonly StopId[]>> = {
  principal8: [PIPE_STOP_IDS[0]],
  gedackt8: [PIPE_STOP_IDS[1]],
  trumpet8: [PIPE_STOP_IDS[2]],
  full: STOP_IDS,
};

function sameStops(a: readonly StopId[], b: readonly StopId[]): boolean {
  return a.length === b.length && a.every((stop) => b.includes(stop));
}

export function registrationOf(stops: readonly StopId[]): RegistrationId | null {
  return REGISTRATION_IDS.find((id) => sameStops(REGISTRATIONS[id], stops)) ?? null;
}

export function orderedStops(stops: readonly StopId[]): readonly StopId[] {
  return STOP_IDS.filter((stop) => stops.includes(stop));
}

export function toggledStops(stops: readonly StopId[], toggled: StopId): readonly StopId[] {
  if (stops.includes(toggled)) return stops.filter((stop) => stop !== toggled);
  return orderedStops([...stops, toggled]);
}
