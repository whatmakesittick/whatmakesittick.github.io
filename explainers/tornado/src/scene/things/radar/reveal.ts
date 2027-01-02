import { clamp } from '@core/math';

const CLEAR_TIMES = 1.8;
const LONGEST_WAIT_S = 3;
const COMES_S = 0.5;
const GOES_S = 0.3;

export class Reveal {
  private readonly stillness: boolean;
  private wanted = false;
  private isClear = false;
  private waited = 0;
  private shown = 0;

  constructor(stillness: boolean) {
    this.stillness = stillness;
  }

  get share(): number {
    return this.shown;
  }

  get isWanted(): boolean {
    return this.wanted;
  }

  aim(wanted: boolean): void {
    if (wanted && !this.wanted) {
      this.isClear = false;
      this.waited = 0;
    }
    this.wanted = wanted;
    if (this.stillness) this.shown = wanted ? 1 : 0;
  }

  lookFrom(heightM: number, topM: number): void {
    if (heightM > topM * CLEAR_TIMES) this.isClear = true;
  }

  update(seconds: number): boolean {
    const { wanted, shown } = this;
    if (shown === (wanted ? 1 : 0)) return false;
    this.waited += seconds;
    if (!wanted) this.shown = clamp(shown - seconds / GOES_S, 0, 1);
    else if (this.isClear || this.waited > LONGEST_WAIT_S)
      this.shown = clamp(shown + seconds / COMES_S, 0, 1);
    return true;
  }
}
