import { Group, Matrix4, Object3D, Vector3, Vector4 } from 'three';
import { smoothstep } from '@core/math';
import type { RunReading } from '../../../ids';
import { RING } from '../../../model/constants';
import { RING_BUILD_Z, RING_MID_RADIUS, SEGMENTS } from '../../../model/layout';
import { currentSegment } from '../../../model/ring';
import { FINISH } from '../../finishes';
import { materialOf, meshOf, merged } from '../context';
import type { PartContext } from '../context';
import { bar, box, rgb, rod, sweep, v2 } from './geometry';
import { R_IN } from './segments';
import type { LampLook, LampUniforms } from './shading';

const HALF_THICK = (RING.outer - RING.inner) / 4;
const PICK_R = RING_MID_RADIUS - 2.5 - HALF_THICK;
const FEEDER_Z = -20;
const INNER_ARM = 2.4;
const PARK = Math.PI;
const YELLOW = rgb('#d8a92b');
const GREY = rgb('#6b7177');
const RUBBER = rgb('#1c1c1c');
const AXIS = new Vector3(0, 0, 1);
const WHOLE = [() => 0, () => Math.PI * 2] as const;
const ARM_LAMP = { at: new Vector3(0.62, 3.6, -0.75), reach: 5.5 } as const;
const SUPPORT_LAMP = new Vector4(2.2, 2.8, -16.7, 7.5);
const FILL_LAMP = new Vector4(30, 30, -32, 70);
export const ERECTOR_LAMP_COUNT = 2;
export const RING_LOOK: LampLook = {
  gain: 1.0,
  wrap: 0.35,
  shine: 36,
  spec: 1.4,
  gloss: 'smoothstep(0.13, 0.06, vColor.g) * step(0.04, vColor.g)',
};

function support() {
  const at = (x: number, y: number, z: number) => new Vector3(x, y, z);
  return merged([
    bar(at(0, 0, RING_BUILD_Z + 0.6), at(0, 0, -17.2), 1.1, 1.3, GREY),
    rod(at(0, 0, RING_BUILD_Z + 0.75), at(0, 0, RING_BUILD_Z - 0.75), 1.05, GREY, 20),
    bar(at(-2.6, 2.4, -17.2), at(2.6, 2.4, -17.2), 0.5, 0.5, GREY),
    bar(at(0, 0, -17.2), at(-2.6, 2.4, -17.2), 0.4, 0.4, GREY),
    bar(at(0, 0, -17.2), at(2.6, 2.4, -17.2), 0.4, 0.4, GREY),
  ]);
}

function rotor() {
  const z = RING_BUILD_Z;
  const ring = v2([
    [1.25, z - 0.55],
    [2.25, z - 0.55],
    [2.25, z + 0.45],
    [1.25, z + 0.45],
  ]);
  const at = (x: number, y: number, dz: number) => new Vector3(x, y, z + dz);
  return merged([
    sweep(ring, WHOLE, { steps: 40, caps: false, shade: (r) => (r > 2.2 ? GREY : YELLOW) }),
    bar(at(0, 1.6, 0), at(0, 4.5, 0), 0.75, 0.7, YELLOW),
    bar(at(0, -1.9, 0), at(0, -3.0, 0), 1.6, 1.0, GREY),
    rod(at(0.55, 2.0, 0.1), at(0.55, 4.2, 0.1), 0.11, GREY),
    rod(at(-0.55, 2.0, 0.1), at(-0.55, 4.2, 0.1), 0.11, GREY),
  ]);
}

function arm() {
  const span = 0.11;
  const plate = v2([
    [R_IN - 0.16, -0.7],
    [R_IN - 0.02, -0.7],
    [R_IN - 0.02, 0.7],
    [R_IN - 0.16, 0.7],
  ]);
  const window = [() => Math.PI / 2 - span, () => Math.PI / 2 + span] as const;
  const seal = [() => Math.PI / 2 - span - 0.004, () => Math.PI / 2 + span + 0.004] as const;
  const sealProfile = v2([
    [R_IN - 0.03, -0.74],
    [R_IN, -0.74],
    [R_IN, 0.74],
    [R_IN - 0.03, 0.74],
  ]);
  return merged([
    box([0.5, INNER_ARM, 0.5], [0, R_IN - 0.2 - INNER_ARM / 2, 0], YELLOW),
    box([1.0, 0.3, 0.9], [0, R_IN - 0.3, 0], GREY),
    sweep(plate, window, { steps: 4, shade: () => GREY }),
    sweep(sealProfile, seal, { steps: 4, shade: () => RUBBER }),
  ]);
}

export interface Erector {
  readonly root: Group;
  readonly anchor: Object3D;
  readonly lamps: LampUniforms;
  readonly fixtures: readonly Matrix4[];
  setState(run: RunReading, s: number): void;
}

interface Pose {
  azimuth: number;
  plateR: number;
  z: number;
}

function poseAt(run: RunReading, s: number): Pose {
  const parked = { azimuth: PARK, plateR: PICK_R, z: RING_BUILD_Z };
  if (run.phase !== 'build') return parked;
  const k = currentSegment(s);
  if (k >= SEGMENTS.length)
    return { ...parked, azimuth: run.segments[k - 1].azimuth, plateR: R_IN };
  const pose = run.segments[k];
  if (pose.state === 'placed') return { azimuth: pose.azimuth, plateR: R_IN, z: RING_BUILD_Z };
  if (pose.state === 'carried' && pose.z >= RING_BUILD_Z - 1e-3) {
    return {
      azimuth: pose.azimuth,
      plateR: RING_MID_RADIUS - pose.radial - HALF_THICK,
      z: pose.z + pose.axial,
    };
  }
  const previous = k > 0 ? run.segments[k - 1].azimuth : PARK;
  const t = smoothstep(pose.z, FEEDER_Z, RING_BUILD_Z);
  return {
    azimuth: previous + (PARK - previous) * t,
    plateR: R_IN + (PICK_R - R_IN) * t,
    z: RING_BUILD_Z,
  };
}

export function buildErector(context: PartContext): Erector {
  const finish = { ...FINISH.machinePaint, color: '#ffffff', vertexColors: true };
  const material = materialOf(context, 'erector', finish);
  const turning = new Group();
  const reach = new Group();
  reach.add(meshOf(context, arm(), material));
  reach.position.z = RING_BUILD_Z;
  turning.add(meshOf(context, rotor(), material), reach);
  const anchor = new Object3D();
  anchor.position.set(0, 3.2, RING_BUILD_Z);
  turning.add(anchor);
  const root = new Group();
  root.name = 'erector';
  root.add(meshOf(context, support(), material), turning);
  const armLamp = new Vector4();
  const lamps = { uLamps: { value: [armLamp, SUPPORT_LAMP, FILL_LAMP] } };
  const fixtures = [
    new Matrix4(),
    new Matrix4().makeTranslation(SUPPORT_LAMP.x, SUPPORT_LAMP.y + 0.2, SUPPORT_LAMP.z - 0.3),
  ];
  return {
    root,
    anchor,
    lamps,
    fixtures,
    setState(run, s) {
      const pose = poseAt(run, s);
      turning.rotation.z = -pose.azimuth;
      turning.position.z = pose.z - RING_BUILD_Z;
      reach.position.y = pose.plateR - R_IN;
      const at = ARM_LAMP.at.clone().applyAxisAngle(AXIS, -pose.azimuth);
      at.z += pose.z;
      armLamp.set(at.x, at.y, at.z, ARM_LAMP.reach);
      fixtures[0].makeRotationZ(-pose.azimuth).setPosition(at.x, at.y, at.z - 0.25);
    },
  };
}
