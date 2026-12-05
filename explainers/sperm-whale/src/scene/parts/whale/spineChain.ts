const AXES = 3;
const PLANE = 2;
const MATRIX = 12;
export const HEAD_BONE = 0;
export const NECK_JOINT = 1;

export interface ChainPose {
  readonly pitch: ArrayLike<number>;
  readonly yaw: ArrayLike<number>;
}

export interface SkinSource {
  readonly bones: Uint8Array;
  readonly weights: Float32Array;
}

export interface BoneBlend {
  readonly boneA: number;
  readonly boneB: number;
  readonly weightA: number;
}

export class SpineChain {
  readonly boneCount: number;
  private readonly rest: Float32Array;
  private readonly matrices: Float32Array;
  private readonly posed: Float32Array;
  private readonly anchor: { readonly bone: number; readonly x: number; readonly y: number };
  private readonly blend = new Float32Array(MATRIX);

  constructor(joints: Float32Array, anchorX: number) {
    this.rest = joints;
    this.boneCount = joints.length / PLANE;
    this.matrices = new Float32Array(this.boneCount * MATRIX);
    this.posed = new Float32Array(this.boneCount * AXES);
    this.anchor = this.anchorOn(anchorX);
    this.pose({ pitch: new Float32Array(this.boneCount), yaw: new Float32Array(this.boneCount) });
  }

  pose(pose: ChainPose): void {
    const { rest, posed, matrices, boneCount } = this;
    for (let bone = 0; bone < boneCount; bone++) {
      writeRotation(matrices, bone * MATRIX, pose.pitch[bone], pose.yaw[bone]);
    }
    posed[NECK_JOINT * AXES] = rest[NECK_JOINT * PLANE];
    posed[NECK_JOINT * AXES + 1] = rest[NECK_JOINT * PLANE + 1];
    posed[NECK_JOINT * AXES + 2] = 0;
    for (let bone = NECK_JOINT; bone + 1 < boneCount; bone++) {
      const dx = rest[(bone + 1) * PLANE] - rest[bone * PLANE];
      const dy = rest[(bone + 1) * PLANE + 1] - rest[bone * PLANE + 1];
      const m = bone * MATRIX;
      for (let axis = 0; axis < AXES; axis++) {
        posed[(bone + 1) * AXES + axis] =
          posed[bone * AXES + axis] + matrices[m + axis * 4] * dx + matrices[m + axis * 4 + 1] * dy;
      }
    }
    for (let bone = 0; bone < boneCount; bone++) this.writeShift(bone);
    this.holdAnchor();
  }

  skin(
    source: SkinSource,
    from: Float32Array,
    fromNormals: Float32Array,
    positions: Float32Array,
    normals: Float32Array,
  ): void {
    const count = source.weights.length;
    for (let v = 0; v < count; v++) {
      this.blendFor(source.bones[v * PLANE], source.bones[v * PLANE + 1], source.weights[v]);
      applyBlend(this.blend, from, fromNormals, positions, normals, v * AXES);
    }
  }

  transformPoint(blend: BoneBlend, x: number, y: number, z: number, out: Float32Array): void {
    this.blendFor(blend.boneA, blend.boneB, blend.weightA);
    const b = this.blend;
    out[0] = b[0] * x + b[1] * y + b[2] * z + b[3];
    out[1] = b[4] * x + b[5] * y + b[6] * z + b[7];
    out[2] = b[8] * x + b[9] * y + b[10] * z + b[11];
  }

  jointPosition(joint: number, out: Float32Array): void {
    out[0] = this.posed[joint * AXES];
    out[1] = this.posed[joint * AXES + 1];
    out[2] = this.posed[joint * AXES + 2];
  }

  private blendFor(a: number, b: number, weightA: number): void {
    const { matrices, blend } = this;
    const weightB = 1 - weightA;
    for (let k = 0; k < MATRIX; k++) {
      blend[k] = matrices[a * MATRIX + k] * weightA + matrices[b * MATRIX + k] * weightB;
    }
  }

  private writeShift(bone: number): void {
    const { rest, posed, matrices } = this;
    const pivot = bone === HEAD_BONE ? NECK_JOINT : bone;
    const rx = rest[pivot * PLANE];
    const ry = rest[pivot * PLANE + 1];
    const m = bone * MATRIX;
    for (let axis = 0; axis < AXES; axis++) {
      matrices[m + axis * 4 + 3] =
        posed[pivot * AXES + axis] -
        (matrices[m + axis * 4] * rx + matrices[m + axis * 4 + 1] * ry);
    }
  }

  private holdAnchor(): void {
    const { matrices, posed, anchor, boneCount } = this;
    const m = anchor.bone * MATRIX;
    for (let axis = 0; axis < AXES; axis++) {
      const moved =
        matrices[m + axis * 4] * anchor.x +
        matrices[m + axis * 4 + 1] * anchor.y +
        matrices[m + axis * 4 + 3];
      const restValue = axis === 0 ? anchor.x : axis === 1 ? anchor.y : 0;
      const shift = restValue - moved;
      for (let bone = 0; bone < boneCount; bone++) matrices[bone * MATRIX + axis * 4 + 3] += shift;
      for (let joint = 0; joint < boneCount; joint++) posed[joint * AXES + axis] += shift;
    }
  }

  private anchorOn(x: number): { bone: number; x: number; y: number } {
    const { rest, boneCount } = this;
    for (let bone = NECK_JOINT; bone + 1 < boneCount; bone++) {
      const ax = rest[bone * PLANE];
      const bx = rest[(bone + 1) * PLANE];
      if (x <= ax && x >= bx) {
        const t = (ax - x) / (ax - bx);
        const y =
          rest[bone * PLANE + 1] + (rest[(bone + 1) * PLANE + 1] - rest[bone * PLANE + 1]) * t;
        return { bone, x, y };
      }
    }
    return { bone: NECK_JOINT, x: rest[NECK_JOINT * PLANE], y: rest[NECK_JOINT * PLANE + 1] };
  }
}

function writeRotation(out: Float32Array, at: number, pitch: number, yaw: number): void {
  const c = Math.cos(pitch);
  const s = Math.sin(pitch);
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  out[at] = cy * c;
  out[at + 1] = -cy * s;
  out[at + 2] = sy;
  out[at + 4] = s;
  out[at + 5] = c;
  out[at + 6] = 0;
  out[at + 8] = -sy * c;
  out[at + 9] = sy * s;
  out[at + 10] = cy;
}

function applyBlend(
  b: Float32Array,
  from: Float32Array,
  fromNormals: Float32Array,
  positions: Float32Array,
  normals: Float32Array,
  at: number,
): void {
  const x = from[at];
  const y = from[at + 1];
  const z = from[at + 2];
  positions[at] = b[0] * x + b[1] * y + b[2] * z + b[3];
  positions[at + 1] = b[4] * x + b[5] * y + b[6] * z + b[7];
  positions[at + 2] = b[8] * x + b[9] * y + b[10] * z + b[11];
  const nx = fromNormals[at];
  const ny = fromNormals[at + 1];
  const nz = fromNormals[at + 2];
  const rx = b[0] * nx + b[1] * ny + b[2] * nz;
  const ry = b[4] * nx + b[5] * ny + b[6] * nz;
  const rz = b[8] * nx + b[9] * ny + b[10] * nz;
  const length = Math.hypot(rx, ry, rz) || 1;
  normals[at] = rx / length;
  normals[at + 1] = ry / length;
  normals[at + 2] = rz / length;
}
