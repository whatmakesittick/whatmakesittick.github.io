import { smoothstep } from '@core/math';

export type Ease = (share: number) => number;

const softBothWays: Ease = (share) => smoothstep(share);
export const quickToAnswer: Ease = (share) => 1 - (1 - share) ** 3;

export class Fade {
  private share: number;
  private goal: number;
  private readonly seconds: number;
  private readonly jumps: boolean;
  private readonly ease: Ease;

  constructor(seconds: number, jumps: boolean, value = 1, ease = softBothWays) {
    this.seconds = seconds;
    this.jumps = jumps;
    this.share = value;
    this.goal = value;
    this.ease = ease;
  }

  get value(): number {
    return this.ease(this.share);
  }

  get rests(): boolean {
    return this.share === this.goal;
  }

  aim(goal: number): void {
    this.goal = goal;
    if (this.jumps) this.share = goal;
  }

  restart(): void {
    if (!this.jumps) this.share = 0;
    this.goal = 1;
  }

  finish(): void {
    this.share = this.goal;
  }

  advance(deltaSeconds: number): boolean {
    if (this.rests) return false;
    const gap = this.goal - this.share;
    const step = deltaSeconds / this.seconds;
    this.share = Math.abs(gap) <= step ? this.goal : this.share + Math.sign(gap) * step;
    return true;
  }
}
