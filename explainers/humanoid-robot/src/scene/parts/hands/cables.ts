import { BufferAttribute, BufferGeometry, Color, DynamicDrawUsage, Sphere, Vector3 } from 'three';
import type { Matrix4 } from 'three';
import { FULL_TURN } from '@core/math';
import type { Point } from '../../../ids';
import {
  CABLE_PULLEY_RADIUS_M as r,
  CABLES_PER_DIGIT,
  FERRULE,
  FOREARM_ACTUATORS,
  GUIDE_PLATE_THICKNESS,
  GUIDE_PLATE_Y,
} from './layout';
import { DIGITS, HAND_BONE, digitBone, phalanxOf } from './rig';

const SIDES = 4;
const RADIUS = 0.00055;
const JOINT_CLEARANCE = 0.0036;
const LATERAL_SPACING = 0.0021;
const EXIT_SPACING = 0.0013;
const KNUCKLE_Y = -0.095;
const PALM_RUN = [0.001, -0.078] as const;
const THUMB_RUN: Point = [0.013, -0.022, 0.017];
const WRIST_EXITS = [
  [0.008, 0.013],
  [0.001, 0.012],
  [0.001, 0.004],
  [0.001, -0.004],
  [0.001, -0.012],
] as const;
const FOREARM = -1;
const REACH_M = 0.42;

type Anchor = readonly [bone: number, point: Point];

const point = new Vector3();
const tangent = new Vector3();
const side = new Vector3();
const lift = new Vector3();
const previous = new Vector3();
const around = new Vector3();
const tone = new Color();

function lateralOf(cable: number, spacing: number): number {
  return (cable - (CABLES_PER_DIGIT - 1) / 2) * spacing;
}

function canonical(digit: number, [x, y, z]: Point): Point {
  return digit === 0 ? [z, -x, -y] : [x, y, z];
}

function cableAnchors(digit: number, cable: number): Anchor[] {
  const [x, z] = WRIST_EXITS[digit];
  const exit = lateralOf(cable, EXIT_SPACING);
  const [ex, ez] = digit === 0 ? [x + exit, z] : [x, z + exit];
  const half = GUIDE_PLATE_THICKNESS / 2;
  const lateral = lateralOf(cable, LATERAL_SPACING);
  const base = phalanxOf(digit, 0).offset;
  const entry: Point[] =
    digit === 0
      ? [THUMB_RUN, [base[0] + lateral, base[1] - r, base[2] - JOINT_CLEARANCE]]
      : [
          [PALM_RUN[0], PALM_RUN[1], base[2] + lateral],
          [r, KNUCKLE_Y + JOINT_CLEARANCE, base[2] + lateral],
        ];
  const along = [0, 1, 2].flatMap((p) => {
    const { length } = phalanxOf(digit, p);
    const end = p < 2 ? -length + JOINT_CLEARANCE : -length * (0.42 + 0.1 * cable);
    return [-JOINT_CLEARANCE, end].map((y): Anchor => [
      digitBone(digit, p),
      canonical(digit, [r, y, lateral]),
    ]);
  });
  return [
    [FOREARM, [ex, GUIDE_PLATE_Y + half + 0.002, ez]],
    [FOREARM, [ex, GUIDE_PLATE_Y - half - 0.003, ez]],
    [HAND_BONE, [ex, -0.006, ez]],
    ...entry.map((at): Anchor => [HAND_BONE, at]),
    ...along,
  ];
}

const CABLES = DIGITS.flatMap((_, digit) =>
  Array.from({ length: CABLES_PER_DIGIT }, (_, cable) => ({
    digit,
    actuator: FOREARM_ACTUATORS.filter((a) => a.cable === digit * CABLES_PER_DIGIT + cable)[0],
    anchors: cableAnchors(digit, cable),
  })),
);
const POINTS = 1 + CABLES[0].anchors.length;

function tubeIndex(): number[] {
  const index: number[] = [];
  for (let c = 0; c < CABLES.length; c++) {
    for (let p = 0; p < POINTS - 1; p++) {
      const ring = (c * POINTS + p) * SIDES;
      for (let s = 0; s < SIDES; s++) {
        const a = ring + s;
        const b = ring + ((s + 1) % SIDES);
        index.push(a, b, a + SIDES, b, b + SIDES, a + SIDES);
      }
    }
  }
  return index;
}

export interface CableSet {
  readonly geometry: BufferGeometry;
  update(
    bones: readonly Matrix4[],
    travel: readonly number[],
    tension: readonly number[],
    tones: readonly [Color, Color],
  ): void;
}

export function cableSet(): CableSet {
  const geometry = new BufferGeometry();
  const count = CABLES.length * POINTS * SIDES * 3;
  const [position, normal, color] = ['position', 'normal', 'color'].map((name) => {
    const attribute = new BufferAttribute(new Float32Array(count), 3).setUsage(DynamicDrawUsage);
    geometry.setAttribute(name, attribute);
    return attribute;
  });
  geometry.setIndex(tubeIndex());
  geometry.boundingSphere = new Sphere(new Vector3(0, -0.25, 0), REACH_M);
  const points = Array.from({ length: POINTS }, () => new Vector3());
  const last = POINTS - 1;
  return {
    geometry,
    update(bones, travel, tension, tones) {
      CABLES.forEach(({ digit, actuator, anchors }, c) => {
        points[0].set(actuator.x, actuator.rest + travel[digit] - FERRULE.length, actuator.z);
        anchors.forEach(([bone, at], i) => {
          points[i + 1].set(...at);
          if (bone !== FOREARM) points[i + 1].applyMatrix4(bones[bone]);
        });
        tone.copy(tones[0]).lerp(tones[1], tension[digit]);
        previous.set(1, 0, 0);
        points.forEach((p, i) => {
          tangent.subVectors(points[Math.min(i + 1, last)], points[Math.max(i - 1, 0)]).normalize();
          side.copy(previous).addScaledVector(tangent, -previous.dot(tangent));
          if (side.lengthSq() < 1e-8) side.set(0, 0, 1).cross(tangent);
          previous.copy(side.normalize());
          lift.crossVectors(tangent, side);
          for (let s = 0; s < SIDES; s++) {
            const angle = (s / SIDES) * FULL_TURN;
            around
              .copy(side)
              .multiplyScalar(Math.cos(angle))
              .addScaledVector(lift, Math.sin(angle));
            const at = ((c * POINTS + i) * SIDES + s) * 3;
            around.toArray(normal.array, at);
            point.copy(p).addScaledVector(around, RADIUS).toArray(position.array, at);
            tone.toArray(color.array, at);
          }
        });
      });
      position.needsUpdate = normal.needsUpdate = color.needsUpdate = true;
    },
  };
}
