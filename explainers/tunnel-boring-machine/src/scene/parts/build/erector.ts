import { Group, Vector3, Vector4 } from 'three';
import { smoothstep } from '@core/math';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import { meshOf } from '@core/scene/meshes';
import { anchorAt } from '@core/scene/parts';
import type { RunReading } from '../../../ids';
import { RING } from '../../../model/constants';
import { RING_BUILD_Z, RING_MID_RADIUS, SEGMENTS } from '../../../model/layout';
import { currentSegment } from '../../../model/ring';
import { FINISH } from '../../finishes';
import { materialOf, merged, namedGroup } from '../context';
import type { PartContext } from '../context';
import { PAINT, WHOLE, at, bar, box, lampBox, rgb, rod, sweep, v2 } from './geometry';
import type { Rgb } from './geometry';
import { R_IN } from './segments';

const HALF_THICK = (RING.outer - RING.inner) / 4;
const PICK_R = RING_MID_RADIUS - 2.5 - HALF_THICK;
const FEEDER_Z = -20;
const PARK = Math.PI;
const Z = RING_BUILD_Z;
const YELLOW = rgb('#d8a92b');
const GREY = rgb('#6b7177');
const ARM_LAMP = new Vector3(0.62, 3.6, -0.75);

const plate = (r0: number, r1: number, half: number, span: number, colour: Rgb) =>
  sweep(
    v2([
      [r0, -half],
      [r1, -half],
      [r1, half],
      [r0, half],
    ]),
    [() => Math.PI / 2 - span, () => Math.PI / 2 + span],
    { steps: 4, shade: () => colour },
  );

function body() {
  return merged([
    bar(at(0, 0, Z + 0.6), at(0, 0, -17.2), 1.1, 1.3, GREY),
    rod(at(0, 0, Z + 0.75), at(0, 0, Z - 0.75), 1.05, GREY, 20),
    bar(at(-2.6, 2.4, -17.2), at(2.6, 2.4, -17.2), 0.5, 0.5, GREY),
    ...[-2.6, 2.6].map((x) => bar(at(0, 0, -17.2), at(x, 2.4, -17.2), 0.4, 0.4, GREY)),
  ]);
}

function rotor() {
  return merged([
    sweep(
      v2([
        [1.25, Z - 0.55],
        [2.25, Z - 0.55],
        [2.25, Z + 0.45],
        [1.25, Z + 0.45],
      ]),
      WHOLE,
      { steps: 32, caps: false, shade: (r) => (r > 2.2 ? GREY : YELLOW) },
    ),
    bar(at(0, 1.6, Z), at(0, 4.5, Z), 0.75, 0.7, YELLOW),
    bar(at(0, -1.9, Z), at(0, -3.0, Z), 1.6, 1.0, GREY),
    ...[-0.55, 0.55].map((x) => rod(at(x, 2.0, Z + 0.1), at(x, 4.2, Z + 0.1), 0.11, GREY)),
  ]);
}

function arm() {
  return merged([
    box([0.5, 2.4, 0.5], [0, R_IN - 1.4, 0], YELLOW),
    box([1.0, 0.3, 0.9], [0, R_IN - 0.3, 0], GREY),
    plate(R_IN - 0.16, R_IN - 0.02, 0.7, 0.11, GREY),
    plate(R_IN - 0.03, R_IN, 0.74, 0.114, rgb('#1c1c1c')),
  ]);
}

function poseAt(run: RunReading, s: number) {
  const parked = { azimuth: PARK, plateR: PICK_R, z: Z };
  if (run.phase !== 'build') return parked;
  const k = currentSegment(s);
  if (k >= SEGMENTS.length)
    return { ...parked, azimuth: run.segments[k - 1].azimuth, plateR: R_IN };
  const pose = run.segments[k];
  if (pose.state === 'placed') return { azimuth: pose.azimuth, plateR: R_IN, z: Z };
  if (pose.state === 'carried' && pose.z >= Z - 1e-3)
    return {
      azimuth: pose.azimuth,
      plateR: RING_MID_RADIUS - pose.radial - HALF_THICK,
      z: pose.z + pose.axial,
    };
  const previous = k > 0 ? run.segments[k - 1].azimuth : PARK;
  const t = smoothstep(pose.z, FEEDER_Z, Z);
  return { azimuth: previous + (PARK - previous) * t, plateR: R_IN + (PICK_R - R_IN) * t, z: Z };
}

export function buildErector(context: PartContext) {
  const material = materialOf(context, 'erector', PAINT);
  const lamp = materialOf(context, UNDIMMED_GROUP, FINISH.lamp);
  const turning = new Group();
  const reach = new Group();
  reach.add(meshOf(context, arm(), material));
  reach.position.z = Z;
  turning.add(
    meshOf(context, rotor(), material),
    reach,
    meshOf(context, lampBox(0.62, 3.6, Z - 1), lamp),
  );
  const root = namedGroup(
    'erector',
    meshOf(context, body(), material),
    meshOf(context, lampBox(2.2, 3, -17), lamp),
    turning,
  );
  const armLamp = new Vector4();
  const axis = new Vector3(0, 0, 1);
  return {
    root,
    anchor: anchorAt(turning, 0, 3.2, Z),
    lamps: { value: [armLamp, new Vector4(2.2, 2.8, -16.7, 7.5), new Vector4(30, 30, -32, 70)] },
    setState(run: RunReading, s: number) {
      const pose = poseAt(run, s);
      turning.rotation.z = -pose.azimuth;
      turning.position.z = pose.z - Z;
      reach.position.y = pose.plateR - R_IN;
      const p = ARM_LAMP.clone().applyAxisAngle(axis, -pose.azimuth);
      armLamp.set(p.x, p.y, p.z + pose.z, 5.5);
    },
  };
}
