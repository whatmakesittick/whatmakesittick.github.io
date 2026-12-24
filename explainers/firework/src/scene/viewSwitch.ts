import type { CameraView, CutKind } from '../ids';
import { cutBetween } from '../model/shots';

export const CURTAIN_S = { close: 0.12, open: 0.22 } as const;
export const LEAST_BETWEEN_CUTS_S = 0.35;

export class ViewSwitch {
  private readonly still: boolean;
  private current: CameraView;
  private wanted: CameraView;
  private shut = 0;
  private closing = false;
  private sinceCut = LEAST_BETWEEN_CUTS_S;

  constructor(view: CameraView, still = false) {
    this.current = view;
    this.wanted = view;
    this.still = still;
  }

  get view(): CameraView {
    return this.current;
  }

  get closed(): number {
    return this.shut;
  }

  get moving(): boolean {
    return this.shut > 0 || this.current !== this.wanted;
  }

  get leaving(): boolean {
    return cutBetween(this.current, this.wanted) === 'curtain';
  }

  want(view: CameraView): void {
    this.wanted = view;
  }

  advance(deltaSeconds: number): CutKind {
    this.sinceCut += deltaSeconds;
    const cut = cutBetween(this.current, this.wanted);
    if (cut === 'curtain') return this.advanceCut(deltaSeconds);
    this.current = this.wanted;
    this.open(deltaSeconds);
    return cut;
  }

  private advanceCut(deltaSeconds: number): CutKind {
    if (this.still) return this.changeView();
    const leftToClose = (1 - this.shut) * CURTAIN_S.close - deltaSeconds;
    this.closing ||= this.sinceCut + leftToClose >= LEAST_BETWEEN_CUTS_S;
    if (!this.closing) {
      this.open(deltaSeconds);
      return 'stay';
    }
    this.shut = Math.min(this.shut + deltaSeconds / CURTAIN_S.close, 1);
    return this.shut < 1 ? 'stay' : this.changeView();
  }

  private changeView(): CutKind {
    this.current = this.wanted;
    this.closing = false;
    this.sinceCut = 0;
    return 'curtain';
  }

  private open(deltaSeconds: number): void {
    this.closing = false;
    this.shut = Math.max(this.shut - deltaSeconds / CURTAIN_S.open, 0);
  }
}
