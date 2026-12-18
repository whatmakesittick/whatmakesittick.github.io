import { lerp, smoothstep } from '@core/math';
import type { Side } from '../../../ids';
import { FEATHERED_PITCH_DEG } from '../../../model/thrust';
import { LOOK } from './constants';
import { radiansPerSecond } from './spin';

export interface SpinInput {
  readonly pure: number;
  readonly stopped: boolean;
  readonly rpm: number;
  readonly runningRpm: number;
  readonly pitch: number;
  readonly runningPitch: number;
  readonly deltaSeconds: number;
}

function toward(value: number, target: number, step: number): number {
  return target > value ? Math.min(target, value + step) : Math.max(target, value - step);
}

export class SpinState {
  rpm = 0;
  pitch = 0;
  angle = 0;
  stop = -1;
  private free: number | null = null;
  private offset = 0;
  private readonly hand: Side;

  constructor(hand: Side) {
    this.hand = hand;
  }

  advance(input: SpinInput): boolean {
    const target = input.stopped ? 1 : 0;
    if (this.stop < 0) this.stop = target;
    const moving = this.stop !== target;
    if (moving) this.stop = toward(this.stop, target, input.deltaSeconds / LOOK.stopSeconds);
    const eased = smoothstep(this.stop);
    const working = input.stopped ? input.runningPitch : input.pitch;
    this.rpm = (input.stopped ? input.runningRpm : input.rpm) * (1 - eased);
    const turning = input.stopped ? input.runningRpm : input.rpm;
    const flying = lerp(LOOK.parkedPitch, working, smoothstep(turning, 0, LOOK.parkedRpm));
    this.pitch = lerp(flying, FEATHERED_PITCH_DEG, eased);
    const pure = this.hand * input.pure + this.offset;
    if (this.stop > 0) {
      this.free = (this.free ?? pure) + this.hand * radiansPerSecond(this.rpm) * input.deltaSeconds;
      this.angle = this.free;
    } else {
      if (this.free !== null) this.offset += this.free - pure;
      this.free = null;
      this.angle = this.hand * input.pure + this.offset;
    }
    return moving;
  }
}
