import { FADE_SECONDS } from './constants';

export class Fade {
  value = 0;
  private target = 0;
  private primed = false;

  get visible(): boolean {
    return this.value > 0 || this.target > 0;
  }

  aim(shown: boolean): void {
    this.target = shown ? 1 : 0;
    if (this.primed) return;
    this.value = this.target;
    this.primed = true;
  }

  advance(deltaSeconds: number): boolean {
    if (this.value === this.target) return false;
    const step = deltaSeconds / FADE_SECONDS;
    this.value =
      this.target > this.value
        ? Math.min(this.target, this.value + step)
        : Math.max(this.target, this.value - step);
    return true;
  }
}
