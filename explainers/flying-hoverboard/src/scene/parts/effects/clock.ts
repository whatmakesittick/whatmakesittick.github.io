import { clamp, lerp } from '@core/math';
import type { AssemblyState } from '../../../ids';

const RATE_RANGE = [0.05, 8] as const;
const SMOOTHING = 0.3;

export class PlaybackClock {
  rate = 1;
  private phase: number | null = null;
  private elapsed = 0;

  observe({ phase, playing }: Pick<AssemblyState, 'phase' | 'playing'>): void {
    const moved = this.phase === null ? 0 : phase - this.phase;
    if (!playing) this.rate = 1;
    else if (moved > 0 && this.elapsed > 0) {
      this.rate = lerp(this.rate, clamp(moved / this.elapsed, ...RATE_RANGE), SMOOTHING);
    }
    if (moved !== 0 || !playing) this.elapsed = 0;
    this.phase = phase;
  }

  tick(deltaSeconds: number): number {
    this.elapsed += deltaSeconds;
    return deltaSeconds * this.rate;
  }
}
