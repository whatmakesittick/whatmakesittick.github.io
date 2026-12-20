import { BufferAttribute, BufferGeometry, Color, DynamicDrawUsage, Sphere, Vector3 } from 'three';
import type { Matrix4 } from 'three';
import type { Point } from '../../../ids';
import type { ForearmActuator } from './layout';
import {
  CABLE_COUNT,
  CABLE_PULLEY_RADIUS_M,
  CABLES_PER_DIGIT,
  FOREARM_ACTUATORS,
  GUIDE_PLATE_THICKNESS,
  GUIDE_PLATE_Y,
  ferrulePoint,
  wristExit,
} from './layout';
import { DIGITS, HAND_BONE, digitBone, rightSegment, segmentEnd, segmentOffset } from './rig';

const SIDES = 4;
const RADIUS = 0.00055;
const JOINT_CLEARANCE = 0.0036;
const LATERAL_SPACING = 0.0021;
const KNUCKLE_Y = -0.095;
const PALM_RUN = { x: 0.001, y: -0.078 };
const THUMB_RUN: Point = [0.013, -0.022, 0.017];
const REACH_M = 0.42;

type Anchor = readonly [bone: number, point: Point];

interface CablePath {
  readonly actuator: ForearmActuator;
  readonly digit: number;
  readonly forearm: readonly Point[];
  readonly hand: readonly Anchor[];
}

const r = CABLE_PULLEY_RADIUS_M;
const point = new Vector3();
const tangent = new Vector3();
const side = new Vector3();
const lift = new Vector3();
const previous = new Vector3();
const color = new Color();

function lengthOf(digit: string, phalanx: number): number {
  const [x, y, z] = segmentEnd(rightSegment(`${digit}${phalanx + 1}`));
  return Math.hypot(x, y, z);
}

function canonical(digit: number, [x, y, z]: Point): Point {
  return digit === 0 ? [z, -x, -y] : [x, y, z];
}

function digitAnchors(digit: number, cable: number): Anchor[] {
  const name = DIGITS[digit];
  const lateral = (cable - (CABLES_PER_DIGIT - 1) / 2) * LATERAL_SPACING;
  const lengths = [0, 1, 2].map((p) => lengthOf(name, p));
  const along = (p: number, y: number): Anchor => [
    digitBone(digit, p),
    canonical(digit, [r, y, lateral]),
  ];
  const base = segmentOffset(rightSegment(`${name}1`));
  const entry: Anchor[] =
    digit === 0
      ? [
          [HAND_BONE, THUMB_RUN],
          [HAND_BONE, [base[0] + lateral, base[1] - r, base[2] - JOINT_CLEARANCE]],
        ]
      : [
          [HAND_BONE, [PALM_RUN.x, PALM_RUN.y, base[2] + lateral]],
          [HAND_BONE, [r, KNUCKLE_Y + JOINT_CLEARANCE, base[2] + lateral]],
        ];
  return [
    ...entry,
    along(0, -JOINT_CLEARANCE),
    along(0, -lengths[0] + JOINT_CLEARANCE),
    along(1, -JOINT_CLEARANCE),
    along(1, -lengths[1] + JOINT_CLEARANCE),
    along(2, -JOINT_CLEARANCE),
    along(2, -lengths[2] * (0.42 + 0.1 * cable)),
  ];
}

function cablePaths(): CablePath[] {
  return FOREARM_ACTUATORS.filter(({ cable }) => cable >= 0)
    .sort((a, b) => a.cable - b.cable)
    .map((actuator) => {
      const digit = Math.floor(actuator.cable / CABLES_PER_DIGIT);
      const cable = actuator.cable % CABLES_PER_DIGIT;
      const [x, z] = wristExit(digit, cable);
      const half = GUIDE_PLATE_THICKNESS / 2;
      return {
        actuator,
        digit,
        forearm: [
          [x, GUIDE_PLATE_Y + half + 0.002, z],
          [x, GUIDE_PLATE_Y - half - 0.003, z],
        ],
        hand: [[HAND_BONE, [x, -0.006, z]], ...digitAnchors(digit, cable)],
      };
    });
}

export const CABLE_PATHS: readonly CablePath[] = cablePaths();
const POINTS_PER_CABLE = 1 + CABLE_PATHS[0].forearm.length + CABLE_PATHS[0].hand.length;

function tubeIndex(): number[] {
  const index: number[] = [];
  for (let c = 0; c < CABLE_COUNT; c++) {
    for (let p = 0; p < POINTS_PER_CABLE - 1; p++) {
      const ring = (c * POINTS_PER_CABLE + p) * SIDES;
      for (let s = 0; s < SIDES; s++) {
        const a = ring + s;
        const b = ring + ((s + 1) % SIDES);
        index.push(a, b, a + SIDES, b, b + SIDES, a + SIDES);
      }
    }
  }
  return index;
}

export class CableSet {
  readonly geometry = new BufferGeometry();
  private readonly position: BufferAttribute;
  private readonly normal: BufferAttribute;
  private readonly color: BufferAttribute;
  private readonly points = Array.from({ length: POINTS_PER_CABLE }, () => new Vector3());

  constructor() {
    const count = CABLE_COUNT * POINTS_PER_CABLE * SIDES;
    this.position = new BufferAttribute(new Float32Array(count * 3), 3);
    this.normal = new BufferAttribute(new Float32Array(count * 3), 3);
    this.color = new BufferAttribute(new Float32Array(count * 3), 3);
    [this.position, this.normal, this.color].forEach((a) => a.setUsage(DynamicDrawUsage));
    this.geometry.setAttribute('position', this.position);
    this.geometry.setAttribute('normal', this.normal);
    this.geometry.setAttribute('color', this.color);
    this.geometry.setIndex(tubeIndex());
    this.geometry.boundingSphere = new Sphere(new Vector3(0, -0.25, 0), REACH_M);
  }

  update(
    bones: readonly Matrix4[],
    travel: readonly number[],
    tension: readonly number[],
    tones: readonly [Color, Color],
  ): void {
    CABLE_PATHS.forEach((path, c) => {
      const pts = this.points;
      pts[0].set(...ferrulePoint(path.actuator, travel[path.digit]));
      path.forearm.forEach((p, i) => pts[1 + i].set(...p));
      const start = 1 + path.forearm.length;
      path.hand.forEach(([bone, p], i) => pts[start + i].set(...p).applyMatrix4(bones[bone]));
      color.copy(tones[0]).lerp(tones[1], tension[path.digit]);
      this.writeTube(c, color);
    });
    this.position.needsUpdate = true;
    this.normal.needsUpdate = true;
    this.color.needsUpdate = true;
  }

  private writeTube(cable: number, tone: Color): void {
    const pts = this.points;
    const pos = this.position.array as Float32Array;
    const nor = this.normal.array as Float32Array;
    const col = this.color.array as Float32Array;
    previous.set(1, 0, 0);
    pts.forEach((p, i) => {
      const next = pts[Math.min(i + 1, pts.length - 1)];
      const last = pts[Math.max(i - 1, 0)];
      tangent.subVectors(next, last).normalize();
      side.copy(previous).addScaledVector(tangent, -previous.dot(tangent));
      if (side.lengthSq() < 1e-8) side.set(0, 0, 1).cross(tangent);
      side.normalize();
      previous.copy(side);
      lift.crossVectors(tangent, side);
      for (let s = 0; s < SIDES; s++) {
        const angle = (s / SIDES) * Math.PI * 2;
        point.copy(side).multiplyScalar(Math.cos(angle)).addScaledVector(lift, Math.sin(angle));
        const at = ((cable * POINTS_PER_CABLE + i) * SIDES + s) * 3;
        nor[at] = point.x;
        nor[at + 1] = point.y;
        nor[at + 2] = point.z;
        pos[at] = p.x + point.x * RADIUS;
        pos[at + 1] = p.y + point.y * RADIUS;
        pos[at + 2] = p.z + point.z * RADIUS;
        col[at] = tone.r;
        col[at + 1] = tone.g;
        col[at + 2] = tone.b;
      }
    });
  }

  dispose(): void {
    this.geometry.dispose();
  }
}
