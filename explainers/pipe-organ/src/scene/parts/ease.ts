import { EASE_SECONDS } from '../constants';

export class Eased {
  value: number;
  private target: number;
  private readonly rate: number;

  constructor(value = 0, range = 1) {
    this.value = value;
    this.target = value;
    this.rate = range / EASE_SECONDS;
  }

  aim(target: number, eased: boolean): void {
    const moving = this.value !== this.target;
    this.target = target;
    if (!eased && !moving) this.value = target;
  }

  step(deltaSeconds: number): boolean {
    if (this.value === this.target) return false;
    const reach = this.rate * deltaSeconds;
    const gap = this.target - this.value;
    this.value = Math.abs(gap) <= reach ? this.target : this.value + Math.sign(gap) * reach;
    return true;
  }
}
