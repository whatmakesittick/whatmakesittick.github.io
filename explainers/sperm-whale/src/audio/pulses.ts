import type { SoundId } from '../ids';
import { pulseGapS } from '../model/sound';

export const PAUSED_RESET_CLOCK_S = 0.4;

export function pulseBorn(previousClock: number, clock: number, sound: SoundId): number {
  const gap = pulseGapS(sound);
  if (gap === null) return 0;
  return Math.max(0, Math.floor(clock / gap) - Math.floor(previousClock / gap));
}

export function clicksToPlay(previousClock: number, clock: number, sound: SoundId): number {
  return sound === 'clicks' ? Math.min(1, pulseBorn(previousClock, clock, sound)) : 0;
}

export class PulseClock {
  private seconds = PAUSED_RESET_CLOCK_S;

  get now(): number {
    return this.seconds;
  }

  advance(deltaSeconds: number, sound: SoundId): number {
    const previous = this.seconds;
    this.seconds += deltaSeconds;
    return clicksToPlay(previous, this.seconds, sound);
  }

  reset(): void {
    this.seconds = PAUSED_RESET_CLOCK_S;
  }
}
