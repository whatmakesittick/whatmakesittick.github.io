import { DynamicDrawUsage, InstancedMesh, Matrix4, Object3D, Quaternion, Vector3 } from 'three';
import type { BufferGeometry, MeshStandardMaterial } from 'three';
import type { Point, SegmentId, Side, SkeletonTransforms } from '../../../ids';
import { SIDE_IDS } from '../../../ids';
import type { MaterialGroup } from '../context';
import { PINS } from './frame';
import type { Palette } from './paint';

export type LinearDesign = 'linear3900' | 'linear8000';

export interface LinearPin {
  readonly parent: SegmentId;
  readonly child: SegmentId;
  readonly from: Point;
  readonly to: Point;
}

export interface LinearSet {
  readonly group: MaterialGroup;
  readonly design: LinearDesign;
  readonly pins: readonly LinearPin[];
}

export interface LinearShapes {
  readonly housing: BufferGeometry;
  readonly rod: BufferGeometry;
  readonly rodMaterial: MeshStandardMaterial;
  readonly housingLength: number;
}

const mirrored = ([x, y, z]: Point, side: Side): Point =>
  side === 'right' ? [-x, y, z] : [x, y, z];

export const LINEAR_SETS: readonly LinearSet[] = [
  {
    group: 'elbowActuator',
    design: 'linear3900',
    pins: SIDE_IDS.map((side) => ({
      parent: `${side}UpperArm`,
      child: `${side}Forearm`,
      from: PINS.elbowUpper,
      to: PINS.elbowForearm,
    })),
  },
  {
    group: 'hipActuator',
    design: 'linear8000',
    pins: SIDE_IDS.map((side) => ({
      parent: 'pelvis',
      child: `${side}Thigh`,
      from: mirrored(PINS.hipPelvis, side),
      to: PINS.hipThigh,
    })),
  },
  {
    group: 'ankleActuators',
    design: 'linear3900',
    pins: SIDE_IDS.flatMap((side) =>
      [1, -1].map((outward) => ({
        parent: `${side}Shin` as const,
        child: `${side}Foot` as const,
        from: mirrored([PINS.ankleShin[0] * outward, PINS.ankleShin[1], PINS.ankleShin[2]], side),
        to: mirrored([PINS.ankleFoot[0] * outward, PINS.ankleFoot[1], PINS.ankleFoot[2]], side),
      })),
    ),
  },
];

const start = new Vector3();
const end = new Vector3();
const along = new Vector3();
const across = new Vector3();
const third = new Vector3();
const turn = new Quaternion();
const basis = new Matrix4();

function toWorld(skeleton: SkeletonTransforms, id: SegmentId, local: Point, out: Vector3) {
  const { position, quaternion } = skeleton[id];
  turn.set(...quaternion);
  return out
    .set(...local)
    .applyQuaternion(turn)
    .add(new Vector3(...position));
}

export function linearBasis(skeleton: SkeletonTransforms, pin: LinearPin, out: Matrix4): number {
  toWorld(skeleton, pin.parent, pin.from, start);
  toWorld(skeleton, pin.child, pin.to, end);
  along.subVectors(start, end);
  const length = along.length();
  along.normalize();
  across.set(1, 0, 0).applyQuaternion(turn.set(...skeleton[pin.parent].quaternion));
  across.addScaledVector(along, -across.dot(along)).normalize();
  third.crossVectors(across, along);
  out.makeBasis(across, along, third).setPosition(start);
  return length;
}

export interface LinearInstance {
  readonly objects: readonly Object3D[];
  readonly anchor: Object3D;
  setState(skeleton: SkeletonTransforms): void;
}

export function mountLinear(
  set: LinearSet,
  shapes: LinearShapes,
  palette: Palette,
): LinearInstance {
  const count = set.pins.length;
  const housing = new InstancedMesh(shapes.housing, undefined, count);
  const rod = new InstancedMesh(shapes.rod, shapes.rodMaterial, count);
  palette.use(housing, palette.paint(set.group, set.design));
  [housing, rod].forEach((mesh) => {
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.frustumCulled = false;
  });
  const anchor = new Object3D();
  housing.add(anchor);
  return {
    objects: [housing, rod],
    anchor,
    setState(skeleton) {
      set.pins.forEach((pin, i) => {
        const length = linearBasis(skeleton, pin, basis);
        housing.setMatrixAt(i, basis);
        if (i === 0) anchor.position.copy(start).addScaledVector(along, -shapes.housingLength / 2);
        basis.setPosition(start.addScaledVector(along, -length));
        rod.setMatrixAt(i, basis);
      });
      housing.instanceMatrix.needsUpdate = true;
      rod.instanceMatrix.needsUpdate = true;
    },
  };
}
