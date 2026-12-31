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

function mapped(
  [green, red, violet, pink]: ChannelValues,
  change: (weight: number, index: number) => number,
): ChannelValues {
  return [change(green, 0), change(red, 1), change(violet, 2), change(pink, 3)];
}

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

export class EasedLook {
  private readonly jumps: boolean;
  private wanted: Look;
  private from: Look;
  private light = 1;
  private capture = 1;
  private lightKey: string;
  private captureKey: string;

  constructor(state: AssemblyState, jumps: boolean) {
    this.jumps = jumps;
    this.wanted = wantedOf(state);
    this.from = this.wanted;
    this.lightKey = lightKeyOf(state);
    this.captureKey = captureKeyOf(state);
  }

  get now(): Look {
    return mixOf(this.from, this.wanted, smoothstep(this.light), smoothstep(this.capture));
  }

  aim(state: AssemblyState): void {
    const [lightKey, captureKey] = [lightKeyOf(state), captureKeyOf(state)];
    const relit = lightKey !== this.lightKey;
    const taken = captureKey !== this.captureKey;
    if (!this.jumps && (relit || taken)) {
      this.from = this.now;
      this.light = relit || this.light < 1 ? 0 : 1;
      this.capture = taken || this.capture < 1 ? 0 : 1;
    }
    this.lightKey = lightKey;
    this.captureKey = captureKey;
    this.wanted = wantedOf(state);
  }

  advance(deltaSeconds: number): boolean {
    if (this.light === 1 && this.capture === 1) return false;
    this.light = Math.min(1, this.light + deltaSeconds / EASE_S.light);
    this.capture = Math.min(1, this.capture + deltaSeconds / EASE_S.capture);
    return true;
  }
}
