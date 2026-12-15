import { smoothstep } from '@core/math';
import type { VehicleId } from '../../../ids';
import { BOOSTER_RUN } from '../../../model/booster';
import { boosterThrottlesAt, shipThrottlesAt } from '../../../model/engines';
import { SHIP_RUN } from '../../../model/ship';
import { AFTERGLOW, IGNITION } from './constants';

export interface Schedule {
  on: number;
  offs: readonly number[];
}

interface Run {
  start: number;
  end: number;
}

function scan(throttlesAt: (time: number) => number[], run: Run): Schedule {
  let on = Infinity;
  const offs: number[] = [];
  let last = throttlesAt(run.start);
  for (let time = run.start; time <= run.end; time += AFTERGLOW.scan) {
    const now = throttlesAt(time);
    now.forEach((value, index) => {
      if (value > 0) on = Math.min(on, time);
      if (value < 1 && last[index] >= 1) offs[index] = time;
    });
    last = now;
  }
  return { on, offs };
}

export function schedules(): Readonly<Record<VehicleId, Schedule>> {
  return { booster: scan(boosterThrottlesAt, BOOSTER_RUN), ship: scan(shipThrottlesAt, SHIP_RUN) };
}

export function flashAt(schedule: Schedule, time: number): number {
  const since = time - schedule.on;
  if (since < 0) return 0;
  return smoothstep(since, 0, IGNITION.rise) * Math.exp(-since / IGNITION.decay);
}

export function afterglowAt(schedule: Schedule, index: number, time: number): number {
  const since = time - (schedule.offs[index] ?? Infinity);
  if (since < 0 || since >= AFTERGLOW.seconds) return 0;
  return (1 - since / AFTERGLOW.seconds) ** AFTERGLOW.power;
}
