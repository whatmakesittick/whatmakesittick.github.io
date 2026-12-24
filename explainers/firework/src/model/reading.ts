import { clamp, smoothstep } from '@core/math';
import type {
  BurstConditions,
  BurstReading,
  PackingId,
  ShellReading,
  ShowChoices,
  ShowReading,
  Star,
} from '../ids';
import { NEAR_TOP_SPEED, climbSpeedAt, heightAt, tubeTravel } from './flight';
import { CHANGE_SPREAD, longestBurn, starList } from './packing';
import {
  BURST_FROM,
  FUSE_LIT,
  beatAt,
  burstAge,
  clockAt,
  flashAt,
  phaseAt,
  timingOf,
} from './phases';
import type { Timing } from './phases';
import { CHANGE_SHARE, speedAfter, starPosition } from './starMotion';

const GLOW = { lit: 0.25, dimsFrom: 0.7, dark: 1.1 } as const;

export function burstWidth(packing: PackingId, age: number, conditions: BurstConditions): number {
  const farthest = starList(packing).reduce((widest, star) => {
    const [x, , z] = starPosition(star, age, conditions);
    return Math.max(widest, Math.hypot(x, z));
  }, 0);
  return 2 * farthest;
}

export function burstRadius(packing: PackingId, age: number, conditions: BurstConditions): number {
  const middle = burstMiddle(packing, age, conditions);
  return starList(packing).reduce((farthest, star) => {
    const [x, y, z] = starPosition(star, age, conditions);
    return Math.max(farthest, Math.hypot(x, y - middle, z));
  }, 0);
}

export function glowAt(packing: PackingId, age: number): number {
  const burn = longestBurn(packing);
  const fading = smoothstep(age, GLOW.dimsFrom * burn, GLOW.dark * burn);
  return smoothstep(age, 0, GLOW.lit) * (1 - fading);
}

function fastestStar(packing: PackingId): Star {
  return starList(packing).reduce((fastest, star) => (star.speed > fastest.speed ? star : fastest));
}

export function burstMiddle(packing: PackingId, age: number, conditions: BurstConditions): number {
  const star = fastestStar(packing);
  const [top, bottom] = [1, -1].map((up) => {
    return starPosition({ ...star, direction: [0, up, 0] }, age, conditions)[1];
  });
  return (top + bottom) / 2;
}

function fuseShare(clock: number, timing: Timing): number {
  const lit = clockAt(FUSE_LIT, timing) ?? 0;
  return clamp((clock - lit) / (timing.fuse - lit), 0, 1);
}

function readShell(phase: number, clock: number | null, timing: Timing): ShellReading {
  const seconds = Math.min(clock ?? 0, timing.fuse);
  return {
    height: heightAt(seconds),
    speed: climbSpeedAt(seconds),
    travel: tubeTravel(seconds),
    fuseShare: fuseShare(seconds, timing),
    lit: phase >= FUSE_LIT && phase < BURST_FROM,
    whole: phase < BURST_FROM,
  };
}

function readBurst(
  phase: number,
  age: number | null,
  { packing, fuse, air }: ShowChoices,
): BurstReading {
  const shellSpeed = climbSpeedAt(fuse);
  const burn = longestBurn(packing);
  const since = age ?? 0;
  const change = burn * CHANGE_SHARE;
  const fastest = fastestStar(packing);
  const started = age !== null;
  const carried = Math.abs(shellSpeed);
  const fastestStart = fastest.speed + carried;
  return {
    height: heightAt(fuse) + burstMiddle(packing, since, { shellSpeed, air }),
    shellSpeed,
    width: started ? burstWidth(packing, since, { shellSpeed, air }) : 0,
    starSpeed: started ? speedAfter(fastestStart, fastest.size, since, air) : 0,
    together: packing === 'ball' && carried <= NEAR_TOP_SPEED,
    radiusShare: clamp(1 - since / burn, 0, 1),
    changed: smoothstep(since, change - CHANGE_SPREAD, change + CHANGE_SPREAD),
    glow: glowAt(packing, since),
    flash: flashAt(phase),
  };
}

export function readShow(phase: number, choices: ShowChoices): ShowReading {
  const timing = timingOf(choices);
  const clock = clockAt(phase, timing);
  const age = burstAge(phase, timing);
  return {
    phase,
    phaseId: phaseAt(phase),
    beat: beatAt(phase),
    clock,
    burstAge: age,
    shell: readShell(phase, clock, timing),
    burst: readBurst(phase, age, choices),
  };
}
