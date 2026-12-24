import { Matrix4, Vector3, Vector4 } from 'three';

export interface RigSize {
  readonly bones: number;
  readonly limbs: number;
  readonly curves: number;
}

export interface LimbLine {
  readonly root: Vector3;
  readonly joint: Vector3;
  readonly tip: Vector3;
  readonly end: Vector3;
  readonly hinge: Vector3;
  readonly round: number;
}

export interface CurveLine {
  readonly from: Vector3;
  readonly leave: Vector3;
  readonly to: Vector3;
  readonly arrive: Vector3;
  readonly side?: Vector3;
}

export const STRAND_STRIDE = 5;
const NO_WAY = new Vector3();
const SIDEWAYS = new Vector3(0, 0, 1);
const UPWARD = new Vector3(0, 1, 0);
const PARALLEL = 0.05;

function levelSide(leave: Vector3): Vector3 {
  const side = SIDEWAYS.clone().cross(leave);
  return side.lengthSq() < PARALLEL * leave.lengthSq() ? side.crossVectors(UPWARD, leave) : side;
}

export class Rig {
  readonly size: RigSize;
  readonly bones: Matrix4[];
  readonly strands: Vector4[];

  constructor(size: RigSize) {
    this.size = size;
    this.bones = Array.from({ length: size.bones }, () => new Matrix4());
    this.strands = Array.from(
      { length: (size.limbs + size.curves) * STRAND_STRIDE },
      () => new Vector4(),
    );
  }

  limb(index: number): number {
    return this.size.bones + index;
  }

  curve(index: number): number {
    return this.size.bones + this.size.limbs + index;
  }

  setBone(index: number, matrix: Matrix4): void {
    this.bones[index].copy(matrix);
  }

  hideBone(index: number, matrix: Matrix4): void {
    this.bones[index].makeScale(0, 0, 0).setPosition(new Vector3().setFromMatrixPosition(matrix));
  }

  setLimb(index: number, { root, joint, tip, end, hinge, round }: LimbLine): void {
    this.setStrand(index, [root, joint, tip, end, hinge], round);
  }

  setCurve(index: number, { from, leave, to, arrive, side }: CurveLine): void {
    const across = side
      ? side.clone().addScaledVector(leave, -side.dot(leave) / leave.lengthSq())
      : levelSide(leave);
    this.setStrand(this.size.limbs + index, [from, leave, to, arrive, across.normalize()], 0);
  }

  hideCurve(index: number, place: Vector3): void {
    this.setStrand(this.size.limbs + index, [place, NO_WAY, place, NO_WAY, NO_WAY], 0);
  }

  private setStrand(index: number, points: readonly Vector3[], extra: number): void {
    points.forEach(({ x, y, z }, i) => this.strands[index * STRAND_STRIDE + i].set(x, y, z, extra));
  }
}
