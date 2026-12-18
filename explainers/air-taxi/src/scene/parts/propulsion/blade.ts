import type { BufferGeometry } from 'three';
import { Color, Float32BufferAttribute } from 'three';
import { FULL_TURN, clamp, lerp, smoothstep, toRadians } from '@core/math';
import type { Side } from '../../../ids';
import { BLADE_ROOT_RADIUS_M, PROPELLER_RADIUS_M } from '../../../model/scale';
import { BLADE } from './constants';
import { grid } from './shapes';

const NACA = [0.2969, -0.126, -0.3516, 0.2843, -0.1015] as const;
const NACA_SPREAD = 5;
const TWIST_SHAPE = 1.5;
const TAPER_SHAPE = 1.15;
const SPACING_BLEND = 0.45;

function spanShare(radius: number): number {
  return clamp((radius - BLADE_ROOT_RADIUS_M) / (PROPELLER_RADIUS_M - BLADE_ROOT_RADIUS_M), 0, 1);
}

export function chordAt(radius: number): number {
  if (radius <= BLADE.widest) {
    return lerp(BLADE.rootChord, BLADE.widestChord, smoothstep(radius, BLADE.cuffTo, BLADE.widest));
  }
  const taper = clamp((radius - BLADE.widest) / (BLADE.roundFrom - BLADE.widest), 0, 1);
  const chord = lerp(BLADE.widestChord, BLADE.tipChord, Math.pow(taper, TAPER_SHAPE));
  if (radius <= BLADE.roundFrom) return chord;
  const round = clamp((radius - BLADE.roundFrom) / (PROPELLER_RADIUS_M - BLADE.roundFrom), 0, 1);
  return chord * Math.sqrt(1 - round * round);
}

export function sweepAt(radius: number): number {
  const share = clamp((spanShare(radius) - BLADE.sweepFrom) / (1 - BLADE.sweepFrom), 0, 1);
  return BLADE.sweep * share * share;
}

function twistCurve(share: number): number {
  return BLADE.tipTwist + (BLADE.rootTwist - BLADE.tipTwist) * Math.pow(1 - share, TWIST_SHAPE);
}

export function twistAt(radius: number): number {
  return (
    twistCurve(spanShare(radius)) - twistCurve(spanShare(BLADE.twistReference * PROPELLER_RADIUS_M))
  );
}

function halfThickness(fraction: number, ratio: number): number {
  const [root, linear, square, cube, quartic] = NACA;
  const x = clamp(fraction, 0, 1);
  return (
    NACA_SPREAD *
    ratio *
    (root * Math.sqrt(x) + linear * x + square * x * x + cube * x ** 3 + quartic * x ** 4)
  );
}

export function sectionPoint(radius: number, around: number): readonly [number, number] {
  const chord = chordAt(radius);
  const fraction = (1 + Math.cos(around)) / 2;
  const side = Math.sin(around) >= 0 ? 1 : -1;
  const ratio = lerp(BLADE.rootThickness, BLADE.tipThickness, spanShare(radius));
  const camber = BLADE.camber * 4 * fraction * (1 - fraction);
  const foilNormal = chord * (camber + side * halfThickness(fraction, ratio));
  const foilChord = chord * (BLADE.pitchAxis - fraction) - sweepAt(radius);
  const cuffNormal = BLADE.cuffRadius * Math.sin(around);
  const cuffChord = -BLADE.cuffRadius * Math.cos(around);
  const foil = smoothstep(radius, BLADE.cuffTo, BLADE.blendTo);
  const normal = lerp(cuffNormal, foilNormal, foil);
  const along = lerp(cuffChord, foilChord, foil);
  const twist = toRadians(twistAt(radius)) * foil;
  return [
    normal * Math.cos(twist) + along * Math.sin(twist),
    -normal * Math.sin(twist) + along * Math.cos(twist),
  ];
}

export function spanStations(): number[] {
  const steps = BLADE.spanSteps;
  return Array.from({ length: steps + 1 }, (_, i) => {
    const share = i / steps;
    const eased = (1 - Math.cos(Math.PI * share)) / 2;
    return lerp(BLADE.cuffFrom, PROPELLER_RADIUS_M, lerp(share, eased, SPACING_BLEND));
  });
}

export function bladeGeometry(hand: Side, body: string, tip: string): BufferGeometry {
  const stations = spanStations();
  const points = BLADE.sectionPoints;
  const geometry = grid(
    stations.length - 1,
    points,
    (row, column) => {
      const radius = stations[row];
      const [normal, along] = sectionPoint(radius, (column / points) * FULL_TURN);
      return [normal, radius, along * hand];
    },
    hand > 0,
  );
  const base = new Color(body);
  const light = new Color(tip);
  const shade = new Color();
  const colors: number[] = [];
  const leading = points / 2;
  stations.forEach((radius) => {
    const tipShare = smoothstep(radius, BLADE.tipShadeFrom, BLADE.tipShadeTo) * BLADE.tipShade;
    const edgeShare = smoothstep(radius, BLADE.cuffTo, BLADE.edgeFrom) * BLADE.edgeShade;
    for (let i = 0; i < points; i += 1) {
      const onEdge = Math.abs(i - leading) <= BLADE.edgeColumns;
      shade.copy(base).lerp(light, Math.max(tipShare, onEdge ? edgeShare : 0));
      colors.push(shade.r, shade.g, shade.b);
    }
  });
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  return geometry;
}
