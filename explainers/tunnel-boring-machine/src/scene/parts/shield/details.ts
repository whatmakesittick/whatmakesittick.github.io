import { CylinderGeometry, Euler, IcosahedronGeometry, Matrix4, Quaternion, Vector3 } from 'three';
import type { BufferGeometry, InstancedMesh } from 'three';
import { FULL_TURN, smoothstep } from '@core/math';
import type { Steps } from '@core/scene/pacing';
import { ARMS, HEAD_Z, armAngle, armHalf, paint } from './head';
import { Z_AXIS, beam, block, flat, hash, tint } from './solids';

const PLATE = { from: 1.95, to: 6.75, length: 1.15, gap: 0.06, inset: 0.06, depth: 0.035 } as const;
const BOLT = { radius: 0.032, height: 0.04, step: 0.32, inset: 0.07 } as const;
const BEAD = { step: 0.3, width: 0.045, height: 0.018, sweep: 0.16, from: 2.3, to: 6.5 } as const;
const CONE_BOLTS = { count: 18, r: 1.18, z: -0.1 } as const;
const LUMP = { step: 0.42, from: 2.1, to: 6.7, size: [0.07, 0.17], squash: 0.55 } as const;
const LUMP_GROWTH = [0.35, 1] as const;
const FACE_Z = HEAD_Z.arm;

function armBasis(arm: number): { radial: Vector3; along: Vector3 } {
  const angle = armAngle(arm);
  return {
    radial: new Vector3(Math.cos(angle), Math.sin(angle), 0),
    along: new Vector3(-Math.sin(angle), Math.cos(angle), 0),
  };
}

function onArm(arm: number, r: number, t: number, z: number): Vector3 {
  const { radial, along } = armBasis(arm);
  return radial.multiplyScalar(r).addScaledVector(along, t).setZ(z);
}

function plates(arm: number): BufferGeometry[] {
  const { radial, along } = armBasis(arm);
  const width = 2 * armHalf(arm) - 2 * PLATE.inset;
  const pieces: BufferGeometry[] = [];
  for (let r = PLATE.from; r + PLATE.gap < PLATE.to; r += PLATE.length + PLATE.gap) {
    const length = Math.min(PLATE.length, PLATE.to - r);
    const frame = new Matrix4()
      .makeBasis(radial, along, Z_AXIS)
      .setPosition(onArm(arm, r + length / 2, 0, FACE_Z + PLATE.depth / 2));
    const plate = block(length, width, PLATE.depth, 0.012).applyMatrix4(frame);
    pieces.push(tint(plate, paint(0.78 + 0.2 * hash(arm * 7 + r))));
  }
  return pieces;
}

function bolts(arm: number): BufferGeometry[] {
  const edge = armHalf(arm) - PLATE.inset - BOLT.inset;
  const z = FACE_Z + PLATE.depth + BOLT.height / 2;
  const pieces: BufferGeometry[] = [];
  for (let r = PLATE.from + 0.1; r < PLATE.to - 0.05; r += BOLT.step) {
    [edge, -edge].forEach((t) => {
      const at = onArm(arm, r, t, z);
      const bolt = new CylinderGeometry(BOLT.radius, BOLT.radius, BOLT.height, 4);
      pieces.push(
        tint(bolt.rotateX(Math.PI / 2).translate(at.x, at.y, at.z), flat(0.75, 0.8, 0.4)),
      );
    });
  }
  return pieces;
}

function hardFacing(arm: number): BufferGeometry[] {
  const reach = armHalf(arm) - PLATE.inset - 0.03;
  const z = FACE_Z + PLATE.depth + BEAD.height / 2;
  const pieces: BufferGeometry[] = [];
  for (let r = BEAD.from; r < BEAD.to; r += BEAD.step) {
    const tip = onArm(arm, r, 0, z);
    [reach, -reach].forEach((t) => {
      const bead = beam(tip, onArm(arm, r - BEAD.sweep, t, z), BEAD.width, BEAD.height);
      pieces.push(tint(bead, flat(0.62, 1, 0.3)));
    });
  }
  return pieces;
}

function coneBolts(): BufferGeometry[] {
  return Array.from({ length: CONE_BOLTS.count }, (_, i) => {
    const angle = (i / CONE_BOLTS.count) * FULL_TURN;
    const bolt = new CylinderGeometry(0.05, 0.05, 0.06, 6).rotateX(Math.PI / 2);
    const [x, y] = [Math.cos(angle) * CONE_BOLTS.r, Math.sin(angle) * CONE_BOLTS.r];
    return tint(bolt.translate(x, y, CONE_BOLTS.z), flat(0.8, 0.85, 0.45));
  });
}

export function* armDetails(): Steps<BufferGeometry[]> {
  const parts = coneBolts();
  for (let arm = 0; arm < ARMS; arm += 1) {
    parts.push(...plates(arm), ...bolts(arm), ...hardFacing(arm));
    if (arm % 3 === 2) yield;
  }
  return parts;
}

export interface Lump {
  readonly at: Vector3;
  readonly turn: Quaternion;
  readonly size: Vector3;
}

export function lumpGeometry(): BufferGeometry {
  return tint(new IcosahedronGeometry(1, 0), flat(0.9, 0, 1));
}

export function lumps(): Lump[] {
  const list: Lump[] = [];
  for (let arm = 0; arm < ARMS; arm += 1) {
    [1, -1].forEach((side) => {
      for (let r = LUMP.from; r < LUMP.to; r += LUMP.step) {
        const seed = arm * 131 + r * 17 + side * 7;
        const radius = LUMP.size[0] + (LUMP.size[1] - LUMP.size[0]) * hash(seed);
        const t = side * (armHalf(arm) + radius * 0.6 + 0.05 * hash(seed + 1));
        const at = onArm(arm, r + 0.2 * hash(seed + 2), t, HEAD_Z.plate + radius * 0.2);
        const turn = new Quaternion().setFromEuler(new Euler(0, 0, FULL_TURN * hash(seed + 3)));
        const size = new Vector3(radius * 1.4, radius, radius * LUMP.squash);
        list.push({ at, turn, size });
      }
    });
  }
  return list;
}

export function growLumps(mesh: InstancedMesh, list: readonly Lump[], mud: number): void {
  const grow = LUMP_GROWTH[0] + (LUMP_GROWTH[1] - LUMP_GROWTH[0]) * smoothstep(mud, 0.35, 1);
  const matrix = new Matrix4();
  const size = new Vector3();
  list.forEach((lump, i) => {
    mesh.setMatrixAt(
      i,
      matrix.compose(lump.at, lump.turn, size.copy(lump.size).multiplyScalar(grow)),
    );
  });
  mesh.instanceMatrix.needsUpdate = true;
}
