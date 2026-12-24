export const FLASH_REST_S = 1;
export const FLASH_RISE_S = 0.2;

export class FlashGate {
  private readonly still: boolean;
  private strength = 0;
  private falling = false;
  private rest = 0;
  private wanted = 0;

  constructor(still = false) {
    this.still = still;
  }

  get moving(): boolean {
    return !this.still && !this.falling && this.wanted > this.strength;
  }

  advance(wanted: number, deltaSeconds: number): number {
    this.wanted = wanted;
    if (this.still) return 0;
    if (this.rest > 0) {
      this.rest = Math.max(this.rest - deltaSeconds, 0);
      return 0;
    }
    if (this.falling || wanted < this.strength) this.fall(wanted);
    else this.strength = Math.min(this.strength + deltaSeconds / FLASH_RISE_S, wanted);
    return this.strength;
  }

  private fall(wanted: number): void {
    this.strength = Math.min(this.strength, wanted);
    this.falling = this.strength > 0;
    if (!this.falling) this.rest = FLASH_REST_S;
  }
}
