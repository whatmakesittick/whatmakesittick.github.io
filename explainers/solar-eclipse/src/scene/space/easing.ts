export class Ease {
  value: number;
  private goal: number;
  private readonly seconds: number;
  private readonly jumps: boolean;

  constructor(seconds: number, jumps: boolean, value = 0) {
    this.seconds = seconds;
    this.jumps = jumps;
    this.value = value;
    this.goal = value;
  }

  get settled(): boolean {
    return this.value === this.goal;
  }

  aim(goal: number): void {
    this.goal = goal;
    if (this.jumps) this.value = goal;
  }

  finish(): void {
    this.value = this.goal;
  }

  restart(): void {
    this.value = this.goal = 0;
  }

  advance(deltaSeconds: number): boolean {
    if (this.settled) return false;
    const gap = this.goal - this.value;
    const step = deltaSeconds / this.seconds;
    this.value = Math.abs(gap) <= step ? this.goal : this.value + Math.sign(gap) * step;
    return true;
  }
}
