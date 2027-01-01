const NEAR = 0.002;

export class Follower {
  value: number;
  private goal: number;
  private readonly seconds: number;

  constructor(value: number, seconds: number) {
    this.value = value;
    this.goal = value;
    this.seconds = seconds;
  }

  aim(goal: number): void {
    this.goal = goal;
  }

  jump(goal: number): void {
    this.goal = goal;
    this.value = goal;
  }

  update(seconds: number): boolean {
    if (this.value === this.goal) return false;
    const share = this.seconds > 0 ? 1 - Math.exp(-seconds / this.seconds) : 1;
    const next = this.value + (this.goal - this.value) * share;
    const isNear = Math.abs(next - this.goal) <= NEAR * Math.max(1, Math.abs(this.goal));
    this.value = isNear ? this.goal : next;
    return true;
  }
}
