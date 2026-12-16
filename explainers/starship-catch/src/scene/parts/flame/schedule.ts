import { smoothstep } from '@core/math';
import type { VehicleId } from '../../../ids';
import { ENGINE_BURNS } from '../../../model/engines';
import type { Burn } from '../../../model/engines';
import { AFTERGLOW, DUST, IGNITION } from './constants';

export interface Schedule {
  readonly on: number;
  readonly offs: readonly number[];
  readonly settled: number;
}

const DUST_SECONDS = DUST.lags * DUST.lagStep;

function scheduleOf(burns: readonly (Burn | null)[]): Schedule {
  const offs = burns.map((burn) => burn?.off ?? -Infinity);
  return {
    on: Math.min(...burns.map((burn) => burn?.on ?? Infinity)),
    offs,
    settled: Math.max(...offs) + DUST_SECONDS,
  };
}

export const SCHEDULES: Readonly<Record<VehicleId, Schedule>> = {
  booster: scheduleOf(ENGINE_BURNS.booster),
  ship: scheduleOf(ENGINE_BURNS.ship),
};

export function raisesDust({ on, settled }: Schedule, time: number): boolean {
  return time > on && time < settled;
}

export function flashAt(schedule: Schedule, time: number): number {
  const since = time - schedule.on;
  if (since < 0) return 0;
  return smoothstep(since, 0, IGNITION.rise) * Math.exp(-since / IGNITION.decay);
}

export function afterglowAt(schedule: Schedule, index: number, time: number): number {
  const since = time - schedule.offs[index];
  if (since < 0 || since >= AFTERGLOW.seconds) return 0;
  return (1 - since / AFTERGLOW.seconds) ** AFTERGLOW.power;
}
