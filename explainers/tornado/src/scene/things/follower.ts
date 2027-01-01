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

export class Passage {
  private at = 0;
  private goal = 0;
  private readonly seconds: number;

  constructor(seconds: number) {
    this.seconds = seconds;
  }

  get share(): number {
    return this.at;
  }

  go(isOver: boolean, jumps: boolean): void {
    this.goal = isOver ? 1 : 0;
    if (jumps) this.at = this.goal;
  }

  update(seconds: number): boolean {
    if (this.at === this.goal) return false;
    const step = seconds / this.seconds;
    this.at =
      this.goal > this.at
        ? Math.min(this.goal, this.at + step)
        : Math.max(this.goal, this.at - step);
    return true;
  }
}
