import { clamp, lerp, smoothstep } from '@core/math';
import type { Point } from '../../../ids';
import { FUSELAGE_STATIONS, WING, fuselageSectionAt } from '../../../model/layout';
import { wingStation, wingSurfaceY } from './foil';

const SMOOTH_SIGMA_M = 0.11;
const SMOOTH_TAPS = 6;
const AFT_FLOW = { start: 1.2, full: 0.1, fade: -1.6, end: -2.6, sigma: 0.42 } as const;
const INSET_M = 0.015;
const TOP_EXPONENT = 2.15;
const BOTTOM_EXPONENT = 2.5;
const EXPONENT_BLEND = 0.35;
const ROUND_ENDS_M = 0.3;
const FILLET_DEPTH_M = 0.025;
const FILLET_AHEAD_M = 0.35;
const FILLET_BEHIND_M = 0.3;
const FILLET_LOW = 0.1;
const FILLET_HIGH = 0.85;

export const NOSE_CAP = { start: 2.55, end: 2.9 } as const;
const NOSE_DROOP = { from: 2.1, to: 2.95, depth: 0.1 } as const;
export const TAIL_CAP = { start: -3.3, end: -3.49 } as const;

const NOSE_X = FUSELAGE_STATIONS[0].x;
const TAIL_X = FUSELAGE_STATIONS[FUSELAGE_STATIONS.length - 1].x;

export interface BodySection {
  readonly halfWidth: number;
  readonly centre: number;
  readonly halfHeight: number;
}

interface Extent {
  halfWidth: number;
  roof: number;
  belly: number;
}

function outlineAt(x: number): Extent {
  const section = fuselageSectionAt(clamp(x, TAIL_X, NOSE_X));
  if (!section) return { halfWidth: 0, roof: 0, belly: 0 };
  const droop = NOSE_DROOP.depth * smoothstep(x, NOSE_DROOP.from, NOSE_DROOP.to);
  return { halfWidth: section.halfWidth, roof: section.roof - droop, belly: section.belly };
}

const TAPS = Array.from({ length: SMOOTH_TAPS * 2 + 1 }, (_, i) => {
  const offset = ((i - SMOOTH_TAPS) / SMOOTH_TAPS) * 2;
  return { offset, weight: Math.exp(-(offset ** 2) / 2) };
});
const TAP_TOTAL = TAPS.reduce((sum, { weight }) => sum + weight, 0);

function sigmaAt(x: number): number {
  const afterCabin = smoothstep(x, AFT_FLOW.start, AFT_FLOW.full);
  const beforeTail = 1 - smoothstep(x, AFT_FLOW.fade, AFT_FLOW.end);
  return lerp(SMOOTH_SIGMA_M, AFT_FLOW.sigma, afterCabin * beforeTail);
}

function smoothedAt(x: number): Extent {
  const sum: Extent = { halfWidth: 0, roof: 0, belly: 0 };
  const sigma = sigmaAt(x);
  TAPS.forEach(({ offset, weight }) => {
    const at = outlineAt(x + offset * sigma);
    sum.halfWidth += (at.halfWidth * weight) / TAP_TOTAL;
    sum.roof += (at.roof * weight) / TAP_TOTAL;
    sum.belly += (at.belly * weight) / TAP_TOTAL;
  });
  return sum;
}

function capFactor(x: number): number {
  const nose = clamp((x - NOSE_CAP.start) / (NOSE_CAP.end - NOSE_CAP.start), 0, 1);
  const tail = clamp((x - TAIL_CAP.start) / (TAIL_CAP.end - TAIL_CAP.start), 0, 1);
  const share = Math.max(nose, tail);
  return Math.sqrt(1 - share * share);
}

const SECTIONS = new Map<number, BodySection>();
const SECTION_CACHE_SIZE = 16;

export function bodySection(x: number): BodySection {
  const known = SECTIONS.get(x);
  if (known) return known;
  if (SECTIONS.size > SECTION_CACHE_SIZE) SECTIONS.clear();
  const section = computeSection(x);
  SECTIONS.set(x, section);
  return section;
}

function computeSection(x: number): BodySection {
  const { halfWidth, roof, belly } = smoothedAt(x);
  const cap = capFactor(x);
  const outline = outlineAt(x);
  return {
    halfWidth: Math.max(0, Math.min(halfWidth, outline.halfWidth) - INSET_M) * cap,
    centre: (roof + belly) / 2,
    halfHeight: Math.max(0, (roof - belly) / 2 - INSET_M) * cap,
  };
}

function signedPower(value: number, power: number): number {
  return Math.sign(value) * Math.abs(value) ** power;
}

export function sectionExponent(x: number, cosine: number): number {
  const full = lerp(
    BOTTOM_EXPONENT,
    TOP_EXPONENT,
    smoothstep(cosine, -EXPONENT_BLEND, EXPONENT_BLEND),
  );
  const ends =
    smoothstep(x, NOSE_CAP.start - ROUND_ENDS_M, NOSE_CAP.end) +
    smoothstep(x, TAIL_CAP.start + ROUND_ENDS_M, TAIL_CAP.end);
  return lerp(full, 2, Math.min(1, ends));
}

export function filletWeight(x: number, absZ: number): number {
  const { leadingEdge } = wingStation(absZ);
  const ahead = 1 - smoothstep(x, leadingEdge - 0.05, leadingEdge + FILLET_AHEAD_M);
  const behind = smoothstep(x, WING.trailingEdge - FILLET_BEHIND_M, WING.trailingEdge + 0.05);
  return ahead * behind;
}

function filleted(x: number, absZ: number, y: number, section: BodySection): number {
  const { leadingEdge } = wingStation(absZ);
  const along = clamp(x, WING.trailingEdge, leadingEdge);
  const target = wingSurfaceY(along, absZ, -1) + FILLET_DEPTH_M;
  if (y >= target) return y;
  const height = (y - section.centre) / Math.max(section.halfHeight, 1e-6);
  const weight = filletWeight(x, absZ) * smoothstep(height, FILLET_LOW, FILLET_HIGH);
  return lerp(y, target, weight);
}

export function bodyPoint(x: number, angle: number): Point {
  const section = bodySection(x);
  const sine = Math.sin(angle);
  const cosine = Math.cos(angle);
  const power = 2 / sectionExponent(x, cosine);
  const z = section.halfWidth * signedPower(sine, power);
  const y = section.centre + section.halfHeight * signedPower(cosine, power);
  return [x, filleted(x, Math.abs(z), y, section), z];
}
