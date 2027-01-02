import type { FrameCount } from './gpuFrames';

export type Verdict = 'waiting' | 'smooth' | 'slow';

const WARMING_FRAMES = 3;
const TRIAL_FRAMES = 14;
const SLOWEST_MS = 1000 / 24;
const PATIENCE_MS = { furnishing: 1500, opening: 3000 } as const;

export class OpeningTrial {
  private readonly frames: FrameCount;
  private readonly now: () => number;
  private openedAt: number | null = null;
  private startedAt: number | null = null;
  private before = 0;
  private isFurnished = false;

  constructor(frames: FrameCount, now: () => number = () => performance.now()) {
    this.frames = frames;
    this.now = now;
  }

  furnished(): void {
    this.isFurnished = true;
  }

  isCrowded(): boolean {
    const isPatient = this.openedAt !== null && this.now() - this.openedAt <= PATIENCE_MS.opening;
    return isPatient && this.frames.isCrowded();
  }

  frame(): Verdict {
    const now = this.now();
    this.openedAt ??= now;
    const waited = now - this.openedAt;
    const finished = this.frames.next();
    if (waited > PATIENCE_MS.opening) return 'slow';
    if (!this.isFurnished && waited < PATIENCE_MS.furnishing) {
      this.before = finished;
      return 'waiting';
    }
    if (finished - this.before < WARMING_FRAMES) return 'waiting';
    this.startedAt ??= now;
    if (now - this.startedAt > TRIAL_FRAMES * SLOWEST_MS) return 'slow';
    return finished - this.before - WARMING_FRAMES < TRIAL_FRAMES ? 'waiting' : 'smooth';
  }

  dispose(): void {
    this.frames.dispose();
  }
}
