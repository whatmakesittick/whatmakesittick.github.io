import { clamp } from '@core/math';

const SLOW_S = 1 / 26;
const PATIENCE = 45;
const RELIEF = 2;
const SETTLING = 30;

export class Pace {
  private readonly stepDown: () => boolean;
  private slow = 0;
  private settled = false;

  constructor(stepDown: () => boolean) {
    this.stepDown = stepDown;
  }

  watch(deltaSeconds: number): void {
    if (this.settled) return;
    this.slow = clamp(
      this.slow + (deltaSeconds > SLOW_S ? 1 : -RELIEF),
      Math.min(this.slow, 0),
      PATIENCE,
    );
    if (this.slow < PATIENCE) return;
    this.slow = -SETTLING;
    this.settled = !this.stepDown();
  }
}
