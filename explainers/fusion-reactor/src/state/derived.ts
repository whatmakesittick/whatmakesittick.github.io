import { clamp } from '@core/math';
import type { AssemblyState, ShotReading } from '../ids';
import { pairAt } from '../model/pair';
import { TEMPERATURE_SLIDER } from '../model/fusionPower';
import { reactionAt } from '../model/reaction';
import { shotAt } from '../model/shot';
import { TWIST_SLIDER, sliderForTwist } from '../model/twist';
import type { FusionState } from './store';

export type ShotSource = Pick<FusionState, 'phase' | 'twist' | 'ending'> &
  Partial<Pick<FusionState, 'temperature'>>;

export type AssemblySource = ShotSource & Pick<FusionState, 'machine' | 'openingRun' | 'view'>;

export type ShotReader = (source: ShotSource) => ShotReading;

export function createShotReader(): ShotReader {
  let last: (ShotSource & { shot: ShotReading }) | null = null;
  return ({ phase, twist, ending, temperature = null }) => {
    if (
      last?.phase !== phase ||
      last.twist !== twist ||
      last.ending !== ending ||
      last.temperature !== temperature
    ) {
      const shot = shotAt(phase, { twist, ending, temperature });
      last = { phase, twist, ending, temperature, shot };
    }
    return last.shot;
  };
}

export const liveShot: ShotReader = createShotReader();

export function hasPlasma({ fill, edge }: ShotReading): boolean {
  return fill > 0 || edge > 0;
}

export function plasmaCurrent(shot: ShotReading): number {
  return hasPlasma(shot) ? shot.current : 0;
}

export function neverForms({ twist }: Pick<ShotSource, 'twist'>, shot: ShotReading): boolean {
  return twist !== null && shot.outcome !== 'held';
}

export function sliderPosition(source: ShotSource): number {
  if (source.twist !== null) return source.twist;
  const { step } = TWIST_SLIDER;
  return Math.round(sliderForTwist(liveShot(source).twist) / step) * step;
}

export function sliderTemperature(source: ShotSource): number {
  const { min, max, step } = TEMPERATURE_SLIDER;
  return clamp(Math.round(liveShot(source).temperature / step) * step, min, max);
}

function readings(source: AssemblySource): Omit<AssemblyState, 'view'> {
  const { phase, machine, openingRun, twist, ending, temperature = null } = source;
  const shot = liveShot(source);
  return {
    phase,
    temperature,
    machine,
    openingRun,
    shot,
    pair: pairAt(phase, { twist, ending }),
    reaction: reactionAt(phase, shot.fusionPower),
  };
}

export function writeAssemblyState(target: AssemblyState, source: AssemblySource): AssemblyState {
  Object.assign(target.view, source.view);
  return Object.assign(target, readings(source));
}

export function createAssemblyState(source: AssemblySource): AssemblyState {
  return { ...readings(source), view: { ...source.view } };
}
