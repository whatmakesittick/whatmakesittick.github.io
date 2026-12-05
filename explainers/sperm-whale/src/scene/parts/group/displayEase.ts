export interface EaseSpec {
  readonly ratePerS: number;
  readonly holdS: number;
  readonly softenS: number;
}

const PEAK_SLACK = 1e-6;

function stepToward(value: number, target: number, step: number): number {
  return value + Math.max(-step, Math.min(step, target - value));
}

export class HeldEase {
  private readonly spec: EaseSpec;
  private held: number;
  private holdLeftS = 0;
  private moving: number;
  private shown: number;

  constructor(spec: EaseSpec, value: number) {
    this.spec = spec;
    this.held = value;
    this.moving = value;
    this.shown = value;
  }

  get value(): number {
    return this.shown;
  }

  snap(target: number): void {
    this.held = target;
    this.moving = target;
    this.shown = target;
    this.holdLeftS = 0;
  }

  step(target: number, deltaSeconds: number): number {
    const { ratePerS, holdS, softenS } = this.spec;
    const opposite = target * this.held < 0;
    if (opposite || Math.abs(target) >= Math.abs(this.held) - PEAK_SLACK) {
      this.held = target;
      this.holdLeftS = holdS;
    } else {
      this.holdLeftS -= deltaSeconds;
      if (this.holdLeftS <= 0) this.held = target;
    }
    this.moving = stepToward(this.moving, this.held, ratePerS * deltaSeconds);
    const blend = softenS > 0 ? 1 - Math.exp(-deltaSeconds / softenS) : 1;
    this.shown += (this.moving - this.shown) * blend;
    return this.shown;
  }
}
