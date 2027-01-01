import { clamp, smoothstep } from '@core/math';

export class Easing {
  private readonly rate: number;
  private readonly jumps: boolean;
  private along = 0;
  private goal = 0;
  private aimed = false;

  constructor(seconds: number, jumps: boolean) {
    this.rate = 1 / seconds;
    this.jumps = jumps;
  }

  get value(): number {
    return smoothstep(this.along);
  }

  part(from: number, to: number): number {
    return smoothstep(clamp(this.along, 0, 1), from, to);
  }

  after(seconds: number): number {
    const gap = this.goal - this.along;
    return this.along + Math.sign(gap) * Math.min(Math.abs(gap), this.rate * seconds);
  }

  aim(goal: number): void {
    this.goal = goal;
    if (this.jumps || !this.aimed) this.along = goal;
    this.aimed = true;
  }

  restart(): void {
    this.along = this.jumps ? 1 : 0;
    this.goal = 1;
    this.aimed = true;
  }

  advance(deltaSeconds: number): boolean {
    if (this.along === this.goal) return false;
    const step = this.rate * deltaSeconds;
    const gap = this.goal - this.along;
    this.along = Math.abs(gap) <= step ? this.goal : this.along + Math.sign(gap) * step;
    return true;
  }
}
