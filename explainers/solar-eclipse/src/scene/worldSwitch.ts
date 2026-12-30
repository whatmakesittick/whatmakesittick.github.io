import type { SightId } from '../ids';

export const CURTAIN_S = { close: 0.25, open: 0.35 } as const;

export class WorldSwitch {
  private readonly still: boolean;
  private shown: SightId;
  private wanted: SightId;
  private shut = 0;

  constructor(sight: SightId, still: boolean) {
    this.shown = sight;
    this.wanted = sight;
    this.still = still;
  }

  get closed(): number {
    return this.shut;
  }

  get goal(): SightId {
    return this.wanted;
  }

  get leaving(): boolean {
    return this.shown !== this.wanted;
  }

  get moving(): boolean {
    return this.leaving || this.shut > 0;
  }

  want(sight: SightId): void {
    this.wanted = sight;
  }

  advance(deltaSeconds: number, ready: boolean): boolean {
    this.shut = this.still ? Number(this.leaving && !ready) : this.drawn(deltaSeconds);
    if (!this.leaving || !ready) return false;
    if (!this.still && this.shut < 1) return false;
    this.shown = this.wanted;
    return true;
  }

  private drawn(deltaSeconds: number): number {
    return this.leaving
      ? Math.min(this.shut + deltaSeconds / CURTAIN_S.close, 1)
      : Math.max(this.shut - deltaSeconds / CURTAIN_S.open, 0);
  }
}
