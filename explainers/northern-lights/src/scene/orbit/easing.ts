import { lerp } from '@core/math';

export class Glide {
  private from: number;
  private goal: number;
  private share = 1;
  private readonly seconds: number;
  private readonly jumps: boolean;

  constructor(value: number, seconds: number, jumps: boolean) {
    this.from = value;
    this.goal = value;
    this.seconds = seconds;
    this.jumps = jumps;
  }

  get value(): number {
    return this.share === 1 ? this.goal : lerp(this.from, this.goal, 1 - (1 - this.share) ** 3);
  }

  aim(goal: number): void {
    if (goal === this.goal) return;
    this.from = this.jumps ? goal : this.value;
    this.goal = goal;
    this.share = this.jumps ? 1 : 0;
  }

  advance(deltaSeconds: number): boolean {
    if (this.share === 1) return false;
    this.share = Math.min(this.share + deltaSeconds / this.seconds, 1);
    return true;
  }
}

const TURN_DEG = 360;

export function nearestTurn(goalDeg: number, hereDeg: number): number {
  return goalDeg + TURN_DEG * Math.round((hereDeg - goalDeg) / TURN_DEG);
}
