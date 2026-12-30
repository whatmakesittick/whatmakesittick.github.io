import { FULL_TURN, lerp, wrapInto } from '@core/math';
import type { LocalLook, Vec2 } from '../ids';
import { MOON_KM, MOON_RADIUS, EARTH_KM } from './scale';

export interface RimProfile {
  readonly heights: Float32Array;
}

export interface Bead {
  readonly at: Vec2;
  readonly angle: number;
  readonly width: number;
  readonly light: number;
}

const DRAWN_MOON_KM = MOON_RADIUS * EARTH_KM;
const DIAMOND_SHARE = 0.8;
const DIAMOND_WIDTH = 0.125;

export function rimHeight({ heights }: RimProfile, positionAngle: number): number {
  const steps = heights.length;
  const place = wrapInto((positionAngle / FULL_TURN) * steps, steps);
  const before = Math.floor(place) % steps;
  return lerp(heights[before], heights[(before + 1) % steps], place - Math.floor(place));
}

export function rimRadius(profile: RimProfile, ratio: number, positionAngle: number): number {
  return (ratio * (MOON_KM + rimHeight(profile, positionAngle))) / DRAWN_MOON_KM;
}

export function atAngle(angle: number): Vec2 {
  return [-Math.sin(angle), Math.cos(angle)];
}

export function angleOf([right, up]: Vec2): number {
  return wrapInto(Math.atan2(-right, up), FULL_TURN);
}

function openAt(profile: RimProfile, look: LocalLook, zenithAngle: number, angle: number): number {
  const [right, up] = atAngle(angle);
  const fromMoon: Vec2 = [right - look.offset[0], up - look.offset[1]];
  const edge = rimRadius(profile, look.ratio, angleOf(fromMoon) + zenithAngle);
  return Math.hypot(...fromMoon) - edge;
}

function beadOf(first: number, gaps: readonly number[], step: number): Bead {
  const light = gaps.reduce((sum, gap) => sum + gap, 0);
  const middle = gaps.reduce((sum, gap, index) => sum + gap * index, 0) / light;
  const angle = wrapInto((first + middle) * step, FULL_TURN);
  return { at: atAngle(angle), angle, width: gaps.length * step, light: light * step };
}

export function beadsAt(
  profile: RimProfile,
  look: LocalLook,
  zenithAngle: number,
): readonly Bead[] {
  const steps = profile.heights.length;
  const step = FULL_TURN / steps;
  const open = Array.from({ length: steps }, (_, index) =>
    openAt(profile, look, zenithAngle, index * step),
  );
  const start = open.findIndex((gap) => gap <= 0);
  if (start < 0) return [beadOf(0, open, step)];
  const beads: Bead[] = [];
  let gaps: number[] = [];
  for (let count = 1; count <= steps; count += 1) {
    const gap = open[(start + count) % steps];
    if (gap > 0) {
      gaps.push(gap);
    } else if (gaps.length > 0) {
      beads.push(beadOf(start + count - gaps.length, gaps, step));
      gaps = [];
    }
  }
  return beads;
}

export function diamondOf(beads: readonly Bead[]): Bead | null {
  if (beads.length === 0) return null;
  const all = beads.reduce((sum, { light }) => sum + light, 0);
  const brightest = beads.reduce((best, bead) => (bead.light > best.light ? bead : best));
  const alone = brightest.light >= DIAMOND_SHARE * all && brightest.width <= DIAMOND_WIDTH;
  return alone ? brightest : null;
}
