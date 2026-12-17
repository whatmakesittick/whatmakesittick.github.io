import {
  Color,
  ConeGeometry,
  CylinderGeometry,
  Group,
  MeshBasicMaterial,
  Object3D,
  Quaternion,
  Vector3,
} from 'three';
import type { InstancedMesh } from 'three';
import type { RunReading } from '../../../ids';
import { FACE_AREA_M2 } from '../../../model/constants';
import { earthKpa } from '../../../model/pressure';
import { THEME } from '../../../theme';
import { instancedOf, owned } from '../context';
import type { PartContext } from '../context';
import { R_IN } from './segments';

const M_PER_MN = 0.1;
const LENGTH = { min: 0.7, max: 9 } as const;
const HEAD = { length: 0.7, radius: 0.28 } as const;
const SHAFT_R = 0.1;
const FACE_GAP = 0.15;
const SKIN_R = 7.95;

interface Arrow {
  colour: string;
  count: number;
  place: (i: number, length: number) => readonly [Vector3, Vector3];
}

const fan = (i: number, count: number, from: number, to: number) =>
  from + ((to - from) * i) / Math.max(1, count - 1);
const radians = (deg: number) => (deg * Math.PI) / 180;
const onFace = (deg: number, r: number) =>
  new Vector3(Math.cos(radians(deg)) * r, Math.sin(radians(deg)) * r, 0);
const FORWARD = new Vector3(0, 0, 1);
const BACK = new Vector3(0, 0, -1);

function arrows(
  ringFrontZ: number,
): Record<'support' | 'water' | 'earth' | 'friction' | 'jacks', Arrow> {
  return {
    support: {
      colour: THEME.support,
      count: 4,
      place: (i) => [onFace(fan(i, 4, 75, -30), 2.6).setZ(FACE_GAP), FORWARD],
    },
    water: {
      colour: THEME.waterForce,
      count: 4,
      place: (i, length) => [onFace(fan(i, 4, 60, -45), 5.0).setZ(FACE_GAP + length), BACK],
    },
    earth: {
      colour: THEME.earthForce,
      count: 3,
      place: (i, length) => [onFace(fan(i, 3, 85, 5), 6.6).setZ(FACE_GAP + length), BACK],
    },
    friction: {
      colour: THEME.friction,
      count: 3,
      place: (i) => [onFace(fan(i, 3, 80, 0), SKIN_R).setZ(-2.5), BACK],
    },
    jacks: {
      colour: THEME.jackForce,
      count: 8,
      place: (i) => [onFace(112.5 + i * 45, R_IN - 0.35).setZ(ringFrontZ + 0.2), BACK],
    },
  };
}

function forcesMn(run: RunReading): Record<keyof ReturnType<typeof arrows>, number> {
  const toMn = (kpa: number) => (kpa * FACE_AREA_M2) / 1000;
  return {
    support: toMn(run.pressure.faceKpa),
    water: toMn(run.pressure.waterKpa),
    earth: run.pressure.faceKpa > 0 ? toMn(earthKpa(run.distance, run.faceSoil)) : 0,
    friction: run.thrust.frictionMn,
    jacks: run.thrust.totalMn,
  };
}

export interface Forces {
  readonly root: Group;
  readonly anchor: Object3D;
  setState(run: RunReading, visible: boolean, ringFrontZ: number): void;
}

export function buildForces(context: PartContext): Forces {
  const total = 22;
  const material = owned(context, 'forceArrows', new MeshBasicMaterial({ toneMapped: false }));
  const shafts = instancedOf(
    context,
    new CylinderGeometry(SHAFT_R, SHAFT_R, 1, 8, 1).translate(0, 0.5, 0),
    material,
    total,
  );
  const heads = instancedOf(
    context,
    new ConeGeometry(HEAD.radius, HEAD.length, 12).translate(0, -HEAD.length / 2, 0),
    material,
    total,
  );
  const root = new Group();
  root.name = 'forceArrows';
  const anchor = new Object3D();
  anchor.position.set(2, 1.5, 2);
  root.add(shafts, heads, anchor);
  const dummy = new Object3D();
  const turn = new Quaternion();
  const up = new Vector3(0, 1, 0);
  const colour = new Color();
  const set = (mesh: InstancedMesh, slot: number) => {
    dummy.updateMatrix();
    mesh.setMatrixAt(slot, dummy.matrix);
    mesh.setColorAt(slot, colour);
  };
  return {
    root,
    anchor,
    setState(run, visible, ringFrontZ) {
      root.visible = visible;
      if (!visible) return;
      const values = forcesMn(run);
      let slot = 0;
      Object.entries(arrows(ringFrontZ)).forEach(([id, arrow]) => {
        const force = values[id as keyof typeof values];
        if (force <= 0.05) return;
        const length = Math.min(LENGTH.max, Math.max(LENGTH.min, (force / arrow.count) * M_PER_MN));
        colour.set(arrow.colour);
        for (let i = 0; i < arrow.count; i += 1) {
          const [tail, direction] = arrow.place(i, length);
          turn.setFromUnitVectors(up, direction);
          dummy.quaternion.copy(turn);
          dummy.position.copy(tail);
          dummy.scale.set(1, length - HEAD.length, 1);
          set(shafts, slot);
          dummy.position.copy(tail).addScaledVector(direction, length);
          dummy.scale.set(1, 1, 1);
          set(heads, slot);
          slot += 1;
        }
      });
      [shafts, heads].forEach((mesh) => {
        mesh.count = slot;
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
        mesh.computeBoundingSphere();
      });
      anchor.position.copy(arrows(ringFrontZ).support.place(0, 1)[0]).setZ(2.5);
    },
  };
}
