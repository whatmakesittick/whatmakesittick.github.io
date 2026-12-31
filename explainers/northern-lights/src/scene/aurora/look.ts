import { clamp, lerp, smoothstep } from '@core/math';
import type { AssemblyState } from '../../ids';
import { FILTER_WEIGHTS, TABLE, columnOfKeV } from '../../model';
import type { ChannelValues } from '../../model';
import { EASE_S } from './constants';

export interface Look {
  readonly purity: number;
  readonly column: number;
  readonly weights: ChannelValues;
  readonly capture: number;
}

export const columnAt = (keV: number): number =>
  columnOfKeV(clamp(keV, TABLE.leastKeV, TABLE.mostKeV));

const mapped = (
  weights: ChannelValues,
  change: (weight: number, index: number) => number,
): ChannelValues => weights.map(change) as unknown as ChannelValues;

export const scaled = (weights: ChannelValues, by: number): ChannelValues =>
  mapped(weights, (weight) => weight * by);

function wantedOf({ light, burst, capture }: AssemblyState): Look {
  return {
    purity: light.energyKeV === null ? 0 : 1,
    column: columnAt(light.energyKeV ?? burst.energyKeV),
    weights: scaled(FILTER_WEIGHTS[light.filter], light.gain),
    capture: Math.log(capture.gain),
  };
}

const mixOf = (from: Look, to: Look, light: number, capture: number): Look => ({
  purity: lerp(from.purity, to.purity, light),
  column: lerp(from.column, to.column, light),
  weights: mapped(to.weights, (weight, index) => lerp(from.weights[index], weight, light)),
  capture: lerp(from.capture, to.capture, capture),
});

const lightKeyOf = ({ light }: AssemblyState) => `${light.energyKeV} ${light.filter}`;
const captureKeyOf = ({ capture }: AssemblyState) => `${capture.mode} ${capture.seconds}`;

export interface EasedLook {
  now(): Look;
  aim(state: AssemblyState): void;
  advance(deltaSeconds: number): boolean;
}

export function easedLook(first: AssemblyState, jumps: boolean): EasedLook {
  let wanted = wantedOf(first);
  let from = wanted;
  let [light, capture] = [1, 1];
  let [lightKey, captureKey] = [lightKeyOf(first), captureKeyOf(first)];
  const now = () => mixOf(from, wanted, smoothstep(light), smoothstep(capture));
  return {
    now,
    aim(state) {
      const relit = lightKey !== lightKeyOf(state);
      const taken = captureKey !== captureKeyOf(state);
      if (!jumps && (relit || taken)) {
        from = now();
        light = relit || light < 1 ? 0 : 1;
        capture = taken || capture < 1 ? 0 : 1;
      }
      [lightKey, captureKey] = [lightKeyOf(state), captureKeyOf(state)];
      wanted = wantedOf(state);
    },
    advance(deltaSeconds) {
      if (light === 1 && capture === 1) return false;
      light = Math.min(1, light + deltaSeconds / EASE_S.light);
      capture = Math.min(1, capture + deltaSeconds / EASE_S.capture);
      return true;
    },
  };
}
