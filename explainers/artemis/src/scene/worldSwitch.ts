import type { CameraView } from '../ids';

export type World = 'flight' | 'map';

export const CURTAIN_S = { close: 0.25, open: 0.35 } as const;

export function worldOf(view: CameraView): World {
  return view === 'path' ? 'map' : 'flight';
}

export class WorldSwitch {
  private readonly still: boolean;
  private shown: World;
  private wanted: World;
  private shut = 0;

  constructor(view: CameraView, still: boolean) {
    this.shown = worldOf(view);
    this.wanted = this.shown;
    this.still = still;
  }

  get closed(): number {
    return this.shut;
  }

  get leaving(): boolean {
    return this.shown !== this.wanted;
  }

  get moving(): boolean {
    return this.leaving || this.shut > 0;
  }

  want(view: CameraView): void {
    this.wanted = worldOf(view);
    if (this.still) this.shown = this.wanted;
  }

  advance(deltaSeconds: number): boolean {
    if (!this.leaving) {
      this.shut = Math.max(this.shut - deltaSeconds / CURTAIN_S.open, 0);
      return false;
    }
    this.shut = Math.min(this.shut + deltaSeconds / CURTAIN_S.close, 1);
    if (this.shut < 1) return false;
    this.shown = this.wanted;
    return true;
  }
}
