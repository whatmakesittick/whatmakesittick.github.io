import { clamp, easeInOutCubic, smoothstep } from '@core/math';
import { TRUE_OCEAN_SCALE, TRUE_SKY_SCALE, flattenedScale } from '../model/scale';

export const FLATTEN_SECONDS = 2.2;
const SMALL_THINGS_GONE = 0.33;
const EDGE_SHOWS_FROM = 0.55;

export interface Shape {
  readonly ocean: number;
  readonly sky: number;
  readonly share: number;
  readonly small: number;
  readonly edge: number;
}

export class Flattening {
  private progress: number;
  private goal: number;

  constructor(isFlat: boolean) {
    this.goal = Number(isFlat);
    this.progress = this.goal;
  }

  get isMoving(): boolean {
    return this.progress !== this.goal;
  }

  get isFlat(): boolean {
    return this.progress === 1 && this.goal === 1;
  }

  aim(isFlat: boolean, atOnce: boolean): void {
    this.goal = Number(isFlat);
    if (atOnce) this.progress = this.goal;
  }

  advance(deltaSeconds: number): boolean {
    if (!this.isMoving) return false;
    const step = deltaSeconds / FLATTEN_SECONDS;
    this.progress += clamp(this.goal - this.progress, -step, step);
    return true;
  }

  get shape(): Shape {
    const share = easeInOutCubic(this.progress);
    return {
      share,
      ocean: flattenedScale(TRUE_OCEAN_SCALE, share),
      sky: flattenedScale(TRUE_SKY_SCALE, share),
      small: 1 - smoothstep(this.progress, 0, SMALL_THINGS_GONE),
      edge: smoothstep(this.progress, EDGE_SHOWS_FROM, 1),
    };
  }
}
