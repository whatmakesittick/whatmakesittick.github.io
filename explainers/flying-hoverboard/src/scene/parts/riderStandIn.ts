import {
  BoxGeometry,
  CapsuleGeometry,
  Group,
  Mesh,
  Object3D,
  SphereGeometry,
  Vector3,
} from 'three';
import type { BufferGeometry, MeshStandardMaterial } from 'three';
import { toRadians } from '@core/math';
import type { AssemblyResources } from '../assembly';
import type { RiderStance } from '../../ids';
import { BOARD, RIDER } from '../../model';

export interface Rider {
  root: Group;
  setStance(stance: RiderStance): void;
  headAnchor: Object3D;
  dispose(): void;
}

type Triple = readonly [number, number, number];

const FINISHES = {
  jacket: { color: '#46566b', roughness: 0.85, metalness: 0 },
  trousers: { color: '#2b3038', roughness: 0.9, metalness: 0 },
  boots: { color: '#1d1f22', roughness: 0.6, metalness: 0 },
  helmet: { color: '#e4e8eb', roughness: 0.3, metalness: 0 },
} as const;
const BODY = {
  hipY: 0.92,
  hipHalf: 0.11,
  shoulderHalf: 0.2,
  neck: 0.08,
  headRadius: 0.13,
  thigh: 0.075,
  shin: 0.06,
  torso: 0.17,
  arm: 0.05,
  armLength: 0.6,
  legSegment: 0.44,
  torsoLength: 0.5,
} as const;
const BOOT = { length: 0.3, height: 0.12, width: 0.12 } as const;
const SEGMENTS = 10;
const UP = new Vector3(0, 1, 0);
const FEET: readonly { x: number; angle: number }[] = [
  { x: BOARD.bindings.x, angle: BOARD.bindings.noseAngleDeg },
  { x: -BOARD.bindings.x, angle: BOARD.bindings.tailAngleDeg },
];

function place(mesh: Mesh, from: Vector3, to: Vector3): void {
  const span = to.clone().sub(from);
  mesh.position.copy(from).addScaledVector(span, 0.5);
  mesh.quaternion.setFromUnitVectors(UP, span.normalize());
}

function kneeOf(ankle: Vector3, hip: Vector3, bendSign: number): Vector3 {
  const reach = hip.clone().sub(ankle);
  const distance = Math.min(reach.length(), 2 * BODY.legSegment - 1e-3);
  const rise = Math.sqrt(BODY.legSegment ** 2 - (distance / 2) ** 2);
  const middle = ankle.clone().addScaledVector(reach, 0.5);
  const side = new Vector3(0, 0, bendSign).projectOnPlane(reach.normalize()).normalize();
  return middle.addScaledVector(side, rise);
}

export function createRider(resources: AssemblyResources): Promise<Rider> {
  const geometries: BufferGeometry[] = [];
  const material = (finish: keyof typeof FINISHES): MeshStandardMaterial =>
    resources.materials.get('rider', FINISHES[finish]);
  const root = new Group();
  const limb = (radius: number, length: number, finish: keyof typeof FINISHES): Mesh => {
    const geometry = new CapsuleGeometry(radius, length - 2 * radius, 4, SEGMENTS);
    geometries.push(geometry);
    const mesh = new Mesh(geometry, material(finish));
    root.add(mesh);
    return mesh;
  };
  const bootGeometry = new BoxGeometry(BOOT.width, BOOT.height, BOOT.length);
  const headGeometry = new SphereGeometry(BODY.headRadius, SEGMENTS * 2, SEGMENTS);
  geometries.push(bootGeometry, headGeometry);
  FEET.forEach(({ x, angle }) => {
    const boot = new Mesh(bootGeometry, material('boots'));
    boot.position.set(x, RIDER.soleY + BOOT.height / 2, 0);
    boot.rotation.y = toRadians(angle);
    root.add(boot);
  });
  const thighs = FEET.map(() => limb(BODY.thigh, BODY.legSegment, 'trousers'));
  const shins = FEET.map(() => limb(BODY.shin, BODY.legSegment, 'trousers'));
  const torso = limb(BODY.torso, BODY.torsoLength, 'jacket');
  const arms = [1, -1].map(() => limb(BODY.arm, BODY.armLength, 'jacket'));
  const head = new Mesh(headGeometry, material('helmet'));
  const headAnchor = new Object3D();
  headAnchor.position.y = BODY.headRadius;
  head.add(headAnchor);
  root.add(head);
  const at = (point: Triple): Vector3 => new Vector3(point[0], RIDER.soleY + point[1], point[2]);

  function setStance(stance: RiderStance): void {
    const [sx, sz] = stance.shift;
    const hipY = BODY.hipY - BODY.legSegment * (1 - Math.cos(stance.knee));
    const pelvis = at([sx, hipY, sz]);
    FEET.forEach(({ x }, index) => {
      const ankle = at([x, BOOT.height, 0]);
      const hip = pelvis.clone().add(new Vector3(Math.sign(x) * BODY.hipHalf, 0, 0));
      const knee = kneeOf(ankle, hip, 1);
      place(shins[index], ankle, knee);
      place(thighs[index], knee, hip);
    });
    const lean = new Vector3(0, Math.cos(stance.hip), Math.sin(stance.hip) * 0.3).normalize();
    const chest = pelvis.clone().addScaledVector(lean, BODY.torsoLength);
    place(torso, pelvis, chest);
    head.position.copy(chest).addScaledVector(lean, BODY.headRadius + BODY.neck);
    head.rotation.y = -stance.headYaw;
    arms.forEach((arm, index) => {
      const side = index === 0 ? 1 : -1;
      const shoulder = chest
        .clone()
        .addScaledVector(lean, -BODY.neck)
        .add(new Vector3(side * BODY.shoulderHalf, 0, 0));
      const reach = new Vector3(side * Math.sin(stance.armsOut), -Math.cos(stance.armsOut), 0);
      place(arm, shoulder, shoulder.clone().addScaledVector(reach, BODY.armLength));
    });
  }

  return Promise.resolve({
    root,
    headAnchor,
    setStance,
    dispose: () => geometries.forEach((geometry) => geometry.dispose()),
  });
}
