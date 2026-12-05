import { describe, expect, it } from 'vitest';
import { toRadians } from '@core/math';
import { NEUTRAL_BODY_POSE } from '../../contracts';
import type { WhaleBodyPose } from '../../contracts';
import { decodeWhaleMesh } from '../meshData';
import { MOTHER } from '../variants';
import { ROCK_PIVOT_SHARE } from '../whale';
import { whaleMeshData } from '../whaleMesh.data';
import { buildBodyRig } from './bodyRig';
import { runNow } from '@core/scene/pacing';
import { rockedHeight } from './rocking';
import { flukeTipVertex } from './strokeCalibration';

const AXES = 3;
const CORNERS = 3;
const STEPS = 40;
const STROKE_STRETCH_LIMIT = 0.3;
const VOLUME_LIMIT = 0.01;
const POINT_TOLERANCE_M = 0.01;
const STAND_PITCH_RAD = toRadians(-55);
const STAND_TIP_ABOVE_M = 5;
const JAW_DROP_M = 0.25;
const JAW_FRONT_SHARE = 0.05;
const JAW_Y_M = -0.4;
const FOREHEAD_Y_M = 0.8;
const UNDERSIDE_NORMAL_Y = -0.9;

const mesh = decodeWhaleMesh(whaleMeshData);
const skin = mesh.parts.skin;
const lengthM = mesh.lengthM;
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
const part = rig.prepare(skin, 'skin');
const positions = new Float32Array(skin.positions.length);
const normals = new Float32Array(skin.normals.length);
const out = new Float32Array(AXES);
const tip = flukeTipVertex(skin, lengthM);

function posed(pose: Partial<WhaleBodyPose>): Float32Array {
  rig.pose({ ...NEUTRAL_BODY_POSE, ...pose });
  rig.skin(part, positions, normals);
  return positions;
}

function pointAt(x: number, y: number, z: number): Float32Array {
  rig.point(x, y, z, out);
  return out;
}

function volume(p: Float32Array): number {
  const index = skin.indices;
  let sum = 0;
  for (let t = 0; t < index.length; t += CORNERS) {
    const a = index[t] * AXES;
    const b = index[t + 1] * AXES;
    const c = index[t + 2] * AXES;
    sum +=
      p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1]) -
      p[a + 1] * (p[b] * p[c + 2] - p[b + 2] * p[c]) +
      p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c]);
  }
  return sum / 6;
}

function worstStretch(p: Float32Array): number {
  const index = skin.indices;
  const rest = skin.positions;
  let worst = 0;
  for (let t = 0; t < index.length; t += CORNERS) {
    for (let corner = 0; corner < CORNERS; corner++) {
      const a = index[t + corner] * AXES;
      const b = index[t + ((corner + 1) % CORNERS)] * AXES;
      const before = Math.hypot(
        rest[a] - rest[b],
        rest[a + 1] - rest[b + 1],
        rest[a + 2] - rest[b + 2],
      );
      const after = Math.hypot(p[a] - p[b], p[a + 1] - p[b + 1], p[a + 2] - p[b + 2]);
      worst = Math.max(worst, Math.abs(after / before - 1));
    }
  }
  return worst;
}

const phases = Array.from({ length: STEPS }, (_, k) => k / STEPS);

describe('body rig', () => {
  it('moves the fluke tip in one smooth swing up and one down per stroke', () => {
    const pivotX = lengthM / 2 - ROCK_PIVOT_SHARE * lengthM;
    const heights = phases.map((phase) => {
      const p = posed({ strokePhase: phase, strokeAmplitude: 1 });
      return rockedHeight(p[tip * AXES], p[tip * AXES + 1], phase, 1, pivotX);
    });
    const speeds = heights.map((h, k) => heights[(k + 1) % STEPS] - h);
    const turns = speeds.filter((v, k) => Math.sign(v) !== Math.sign(speeds[(k + 1) % STEPS]));
    expect(turns).toHaveLength(2);
  });

  it('keeps the skin whole and the volume steady through the stroke', () => {
    const rest = volume(skin.positions);
    phases.forEach((phase) => {
      const p = posed({ strokePhase: phase, strokeAmplitude: 1 });
      expect(worstStretch(p)).toBeLessThan(STROKE_STRETCH_LIMIT);
      expect(Math.abs(volume(p) / rest - 1)).toBeLessThan(VOLUME_LIMIT);
    });
  });

  it('never moves the root of the body', () => {
    const at = lengthM / 2 - ROCK_PIVOT_SHARE * lengthM;
    [{ strokePhase: 0.3, strokeAmplitude: 1.5 }, { arch: 1 }, { turn: 1 }, { rest: 1 }].forEach(
      (pose) => {
        rig.pose({ ...NEUTRAL_BODY_POSE, ...pose });
        const anchor = pointAt(at, 0, 0);
        expect(Math.hypot(anchor[0] - at, anchor[1])).toBeLessThan(POINT_TOLERANCE_M * 3);
      },
    );
  });

  it('raises the flukes clear and shows their underside behind her at the fluke-up', () => {
    const p = posed({ arch: 1 });
    const at = tip * AXES;
    const lifted = p[at] * Math.sin(STAND_PITCH_RAD) + p[at + 1] * Math.cos(STAND_PITCH_RAD);
    expect(lifted).toBeGreaterThan(STAND_TIP_ABOVE_M);
    const underside = Array.from({ length: skin.vertexCount }, (_, v) => v).filter(
      (v) => skin.regions[v * 2 + 1] && skin.normals[v * AXES + 1] < UNDERSIDE_NORMAL_Y,
    );
    expect(underside.length).toBeGreaterThan(0);
    underside.forEach((v) => {
      const facing =
        normals[v * AXES] * Math.cos(STAND_PITCH_RAD) -
        normals[v * AXES + 1] * Math.sin(STAND_PITCH_RAD);
      expect(facing).toBeLessThan(0);
    });
  });

  it('follows the bending body with body points', () => {
    const at = tip * AXES;
    [
      { strokePhase: 0.2, strokeAmplitude: 1 },
      { strokePhase: 0.7, strokeAmplitude: 1.5, turn: -0.6 },
      { arch: 0.8, rest: 0.3 },
    ].forEach((pose) => {
      const p = posed(pose);
      const point = pointAt(skin.positions[at], skin.positions[at + 1], skin.positions[at + 2]);
      expect(Math.hypot(point[0] - p[at], point[1] - p[at + 1], point[2] - p[at + 2])).toBeLessThan(
        POINT_TOLERANCE_M,
      );
    });
  });

  it('drops the lower jaw about its hinge and leaves the forehead', () => {
    const front = lengthM / 2 - JAW_FRONT_SHARE * lengthM;
    rig.pose(NEUTRAL_BODY_POSE);
    const forehead = pointAt(front, FOREHEAD_Y_M, 0)[1];
    rig.pose({ ...NEUTRAL_BODY_POSE, jawOpen: 1 });
    expect(pointAt(front, JAW_Y_M, 0)[1]).toBeLessThan(JAW_Y_M - JAW_DROP_M);
    expect(pointAt(front, FOREHEAD_Y_M, 0)[1]).toBeCloseTo(forehead, 6);
  });

  it('bends into a turn toward her left with the tail swinging left', () => {
    const p = posed({ turn: 1 });
    expect(p[tip * AXES + 2]).toBeLessThan(skin.positions[tip * AXES + 2] - 0.5);
  });

  it('holds the flippers out and down, or tucks them back', () => {
    const flipperTip = (pose: Partial<WhaleBodyPose>) => {
      const p = posed(pose);
      let best = 0;
      for (let v = 0; v < skin.vertexCount; v++) {
        if (skin.regions[v * 2] && skin.positions[v * AXES + 2] > skin.positions[best * AXES + 2])
          best = v;
      }
      return [p[best * AXES], p[best * AXES + 1], p[best * AXES + 2]];
    };
    const rest = flipperTip({});
    const out = flipperTip({ flipper: 1 });
    const tucked = flipperTip({ flipper: -1 });
    expect(out[2]).toBeGreaterThan(rest[2]);
    expect(out[1]).toBeLessThan(rest[1]);
    expect(tucked[2]).toBeLessThan(rest[2]);
  });

  it('lets the tail stock hang a little low while logging', () => {
    const p = posed({ rest: 1, strokePhase: 0 });
    const drop = skin.positions[tip * AXES + 1] - p[tip * AXES + 1];
    expect(drop).toBeGreaterThan(0.2);
    expect(drop).toBeLessThan(0.8);
  });

  it('moves an attached copy of the skin exactly with the skin', () => {
    const copy = rig.prepare({ ...skin }, 'surface');
    const copied = new Float32Array(positions.length);
    const copiedNormals = new Float32Array(normals.length);
    const pose = { strokePhase: 0.4, strokeAmplitude: 1, jawOpen: 0.8, flipper: 0.7, turn: 0.4 };
    posed(pose);
    rig.skin(copy, copied, copiedNormals);
    copied.forEach((value, i) => expect(Math.abs(value - positions[i])).toBeLessThan(1e-4));
  });
});
