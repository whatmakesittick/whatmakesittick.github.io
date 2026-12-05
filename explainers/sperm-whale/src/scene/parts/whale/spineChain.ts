const AXES = 3;
const PLANE = 2;
const HEAD_BONE = 0;
const NECK_JOINT = 1;

export interface ChainPose {
  readonly angles: ArrayLike<number>;
  readonly originX: number;
  readonly originY: number;
}

export interface SkinSource {
  readonly positions: Float32Array;
  readonly normals: Float32Array;
  readonly bones: Uint8Array;
  readonly weights: Float32Array;
}

export class SpineChain {
  readonly boneCount: number;
  readonly posed: Float32Array;
  private readonly rest: Float32Array;
  private readonly cos: Float32Array;
  private readonly sin: Float32Array;
  private readonly shiftX: Float32Array;
  private readonly shiftY: Float32Array;

  constructor(joints: Float32Array) {
    this.rest = joints;
    this.boneCount = joints.length / PLANE;
    this.posed = Float32Array.from(joints);
    this.cos = new Float32Array(this.boneCount).fill(1);
    this.sin = new Float32Array(this.boneCount);
    this.shiftX = new Float32Array(this.boneCount);
    this.shiftY = new Float32Array(this.boneCount);
  }

  pose(pose: ChainPose): void {
    const { rest, posed } = this;
    posed[NECK_JOINT * PLANE] = rest[NECK_JOINT * PLANE] + pose.originX;
    posed[NECK_JOINT * PLANE + 1] = rest[NECK_JOINT * PLANE + 1] + pose.originY;
    posed[HEAD_BONE * PLANE] = posed[NECK_JOINT * PLANE];
    posed[HEAD_BONE * PLANE + 1] = posed[NECK_JOINT * PLANE + 1];
    for (let bone = 0; bone < this.boneCount; bone++) {
      const angle = pose.angles[bone];
      this.cos[bone] = Math.cos(angle);
      this.sin[bone] = Math.sin(angle);
    }
    for (let bone = NECK_JOINT; bone + 1 < this.boneCount; bone++) {
      const dx = rest[(bone + 1) * PLANE] - rest[bone * PLANE];
      const dy = rest[(bone + 1) * PLANE + 1] - rest[bone * PLANE + 1];
      posed[(bone + 1) * PLANE] = posed[bone * PLANE] + dx * this.cos[bone] - dy * this.sin[bone];
      posed[(bone + 1) * PLANE + 1] =
        posed[bone * PLANE + 1] + dx * this.sin[bone] + dy * this.cos[bone];
    }
    for (let bone = 0; bone < this.boneCount; bone++) {
      const pivot = bone === HEAD_BONE ? NECK_JOINT : bone;
      const rx = rest[pivot * PLANE];
      const ry = rest[pivot * PLANE + 1];
      this.shiftX[bone] = posed[pivot * PLANE] - (rx * this.cos[bone] - ry * this.sin[bone]);
      this.shiftY[bone] = posed[pivot * PLANE + 1] - (rx * this.sin[bone] + ry * this.cos[bone]);
    }
  }

  skin(source: SkinSource, positions: Float32Array, normals: Float32Array): void {
    const { cos, sin, shiftX, shiftY } = this;
    const count = source.weights.length;
    for (let v = 0; v < count; v++) {
      const a = source.bones[v * PLANE];
      const b = source.bones[v * PLANE + 1];
      const wa = source.weights[v];
      const wb = 1 - wa;
      const at = v * AXES;
      const x = source.positions[at];
      const y = source.positions[at + 1];
      const nx = source.normals[at];
      const ny = source.normals[at + 1];
      const ca = cos[a] * wa + cos[b] * wb;
      const sa = sin[a] * wa + sin[b] * wb;
      positions[at] = x * ca - y * sa + shiftX[a] * wa + shiftX[b] * wb;
      positions[at + 1] = x * sa + y * ca + shiftY[a] * wa + shiftY[b] * wb;
      positions[at + 2] = source.positions[at + 2];
      const rx = nx * ca - ny * sa;
      const ry = nx * sa + ny * ca;
      const nz = source.normals[at + 2];
      const length = Math.hypot(rx, ry, nz) || 1;
      normals[at] = rx / length;
      normals[at + 1] = ry / length;
      normals[at + 2] = nz / length;
    }
  }
}
