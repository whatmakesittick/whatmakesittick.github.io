import { clamp } from '@core/math';

export interface Dial {
  simplify(): boolean;
  enrich(): boolean;
}

interface Done {
  readonly step: Dial;
  readonly index: number;
}

export function inSteps(steps: readonly Dial[]): Dial {
  const done: Done[] = [];
  let next = 0;
  return {
    simplify() {
      while (next < steps.length) {
        const index = next;
        next += 1;
        if (!steps[index].simplify()) continue;
        done.push({ step: steps[index], index });
        return true;
      }
      return false;
    },
    enrich() {
      const last = done.pop();
      if (!last) return false;
      next = last.index;
      return last.step.enrich();
    },
  };
}

interface Trial {
  readonly before: number;
  frames: number;
  seconds: number;
}

const SLOW_S = 1 / 22;
const QUICK_S = 1 / 45;
const PATIENCE = 45;
const RELIEF = 2;
const SETTLING = 30;
const TRIAL = 40;
const NO_GAIN = 0.93;
const MEMORY = 0.05;
const REST_S = 120;
const WAIT_S = { first: 8, longest: 128 } as const;

export class Pace {
  private readonly dial: Dial;
  private trial: Trial | null = null;
  private slow = 0;
  private usual = SLOW_S;
  private quickS = 0;
  private restS = 0;
  private waitS: number = WAIT_S.first;

  constructor(dial: Dial) {
    this.dial = dial;
  }

  watch(deltaSeconds: number): void {
    this.usual += (deltaSeconds - this.usual) * MEMORY;
    if (this.trial) this.judge(this.trial, deltaSeconds);
    else if (this.restS > 0) this.restS -= deltaSeconds;
    else this.weigh(deltaSeconds);
  }

  private weigh(deltaSeconds: number): void {
    this.slow = clamp(this.slow + (deltaSeconds > SLOW_S ? 1 : -RELIEF), 0, PATIENCE);
    this.quickS = this.usual < QUICK_S ? this.quickS + deltaSeconds : 0;
    if (this.slow === PATIENCE) this.stepDown();
    else if (this.quickS > this.waitS) this.stepUp();
  }

  private stepDown(): void {
    this.slow = 0;
    this.quickS = 0;
    if (this.dial.simplify()) this.trial = { before: this.usual, frames: 0, seconds: 0 };
    else this.restS = REST_S;
  }

  private stepUp(): void {
    this.quickS = 0;
    if (this.dial.enrich()) this.waitS = Math.min(this.waitS * 2, WAIT_S.longest);
  }

  private judge(trial: Trial, deltaSeconds: number): void {
    trial.frames += 1;
    if (trial.frames <= SETTLING) return;
    trial.seconds += deltaSeconds;
    if (trial.frames < SETTLING + TRIAL) return;
    this.trial = null;
    if (trial.seconds / TRIAL < trial.before * NO_GAIN) return;
    this.dial.enrich();
    this.restS = REST_S;
  }
}
