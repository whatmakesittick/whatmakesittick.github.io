import { describe, expect, it } from 'vitest';
import { FULL_TURN, toDegrees } from '@core/math';
import { rockingAt } from '../../../model/motion';
import { NEUTRAL_BODY_POSE } from '../contracts';
import { decodeWhaleMesh } from './meshData';
import { buildBodyRig } from './motion/bodyRig';
import { runNow } from '@core/scene/pacing';
import { rockedHeight } from './motion/rocking';
import { flukeTipVertex } from './motion/strokeCalibration';
import { MOTHER } from './variants';
import { ROCK_PIVOT_SHARE } from './whale';
import { whaleMeshData } from './whaleMesh.data';

const AXES = 3;
const STEPS = 96;
const TIP_SPAN_TOLERANCE = 0.003;
const QUARTER_TURN_DEG = 90;
const LEAD_TOLERANCE_DEG = 15;

const mesh = decodeWhaleMesh(whaleMeshData);
const skin = mesh.parts.skin;
const lengthM = mesh.lengthM;
const pivotX = lengthM / 2 - ROCK_PIVOT_SHARE * lengthM;
const rig = runNow(
  buildBodyRig({
    joints: mesh.joints,
    jointShares: mesh.jointShares,
    lengthM,
    skin,
    stroke: MOTHER.stroke,
    jawHingeShare: MOTHER.jawHingeShare,
    rockPivotShare: ROCK_PIVOT_SHARE,
  }),
);
const tip = flukeTipVertex(skin, lengthM);
const out = new Float32Array(AXES);

function tipAt(phase: number, amplitude: number): Float32Array {
  rig.pose({ ...NEUTRAL_BODY_POSE, strokePhase: phase, strokeAmplitude: amplitude });
  const at = tip * AXES;
  rig.point(skin.positions[at], skin.positions[at + 1], skin.positions[at + 2], out);
  return out;
}

function firstHarmonicPhase(values: readonly number[]): number {
  let re = 0;
  let im = 0;
  values.forEach((value, k) => {
    re += value * Math.cos((FULL_TURN * k) / values.length);
    im -= value * Math.sin((FULL_TURN * k) / values.length);
  });
  return Math.atan2(im, re);
}

const phases = Array.from({ length: STEPS }, (_, k) => k / STEPS);

describe('stroke pose', () => {
  it('sweeps the fluke tips a fifth of the length once the rocking is added', () => {
    const heights = phases.map((phase) => {
      const point = tipAt(phase, 1);
      return rockedHeight(point[0], point[1], phase, 1, pivotX);
    });
    const span = Math.max(...heights) - Math.min(...heights);
    expect(Math.abs(span / lengthM - MOTHER.stroke.tipPeakToPeakShare)).toBeLessThan(
      TIP_SPAN_TOLERANCE,
    );
  });

  it('lies straight with level flukes in a glide', () => {
    const angles = new Float32Array(mesh.jointShares.length);
    phases.forEach((phase) => {
      rig.stroke.angles(phase, 0, angles);
      angles.forEach((angle) => expect(Math.abs(angle)).toBeLessThan(1e-9));
    });
  });

  it('keeps the front of the body still', () => {
    const angles = new Float32Array(mesh.jointShares.length);
    phases.forEach((phase) => {
      rig.stroke.angles(phase, 1, angles);
      expect(Math.abs(angles[0])).toBe(0);
      expect(Math.abs(angles[1])).toBe(0);
    });
  });

  it('pitches the flukes a quarter cycle ahead of their heave', () => {
    const angles = new Float32Array(mesh.jointShares.length);
    const plate = phases.map((phase) => {
      rig.stroke.angles(phase, 1, angles);
      return angles[rig.stroke.flukeBone] + rockingAt(phase, 1).pitchRad;
    });
    const heave = phases.map((phase) => {
      rig.pose({ ...NEUTRAL_BODY_POSE, strokePhase: phase, strokeAmplitude: 1 });
      rig.chain.jointPosition(rig.stroke.flukeBone, out);
      return rockedHeight(out[0], out[1], phase, 1, pivotX);
    });
    const lead = toDegrees(firstHarmonicPhase(plate) - firstHarmonicPhase(heave));
    const wrapped = ((lead % 360) + 360) % 360;
    expect(Math.abs(wrapped - QUARTER_TURN_DEG)).toBeLessThan(LEAD_TOLERANCE_DEG);
  });

  it('eases in with the amplitude without a jump', () => {
    const small = tipAt(0.3, 0.01)[1];
    const rest = tipAt(0.3, 0)[1];
    expect(Math.abs(small - rest)).toBeLessThan(0.02);
  });
});
