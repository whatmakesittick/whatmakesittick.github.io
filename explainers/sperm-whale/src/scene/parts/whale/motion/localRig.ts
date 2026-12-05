import { Vector3 } from 'three';
import type { BodyGeometry } from '../meshData';
import type { SkinSource } from '../spineChain';
import type { BodyMasks } from './bodyMasks';
import type { AxisTurn } from './flipperPose';

const AXES = 3;

export type LocalFollow = 'skin' | 'surface' | 'jaw' | 'flipper' | 'none';

export interface RigPart {
  readonly source: BodyGeometry;
  readonly spine: SkinSource;
  readonly jaw: Float32Array;
  readonly flipper: Float32Array;
  readonly jawList: Uint32Array;
  readonly flipperList: Uint32Array;
  readonly local: Float32Array;
  readonly localNormals: Float32Array;
}

interface FlipperJoint {
  readonly sign: 1 | -1;
  readonly pivot: Vector3;
  readonly restAxis: Vector3;
  readonly turn: AxisTurn;
}

function listOf(weights: Float32Array): Uint32Array {
  const out: number[] = [];
  weights.forEach((weight, v) => {
    if (weight > 0) out.push(v);
  });
  return Uint32Array.from(out);
}

export class LocalRig {
  jawAngle = 0;
  readonly flippers: readonly FlipperJoint[];
  private readonly masks: BodyMasks;

  constructor(masks: BodyMasks) {
    this.masks = masks;
    this.flippers = masks.flippers.map((mask) => ({
      sign: mask.sign,
      pivot: new Vector3(...mask.pivot),
      restAxis: new Vector3(...mask.axis),
      turn: { axis: new Vector3(1, 0, 0), angle: 0 },
    }));
  }

  prepare(source: BodyGeometry, follow: LocalFollow, spine: SkinSource): RigPart {
    const jaw = this.jawWeights(source, follow);
    const flipper = this.flipperWeights(source, follow);
    return {
      source,
      spine,
      jaw,
      flipper,
      jawList: listOf(jaw),
      flipperList: listOf(flipper),
      local: source.positions.slice(),
      localNormals: source.normals.slice(),
    };
  }

  private jawWeights(source: BodyGeometry, follow: LocalFollow): Float32Array {
    const { jaw } = this.masks;
    if (follow === 'skin') return jaw.weights;
    if (follow === 'surface') return jaw.field.sampleAll(source.positions);
    return new Float32Array(source.vertexCount).fill(follow === 'jaw' ? 1 : 0);
  }

  private flipperWeights(source: BodyGeometry, follow: LocalFollow): Float32Array {
    if (follow === 'skin') return combined(this.masks);
    if (follow === 'surface' || follow === 'flipper') return sampled(this.masks, source.positions);
    return new Float32Array(source.vertexCount);
  }

  deform(part: RigPart): void {
    const { source, local, localNormals } = part;
    for (const v of part.jawList) {
      this.turnJaw(part.jaw[v], source.positions, local, v * AXES, true);
      this.turnJaw(part.jaw[v], source.normals, localNormals, v * AXES, false);
    }
    for (const v of part.flipperList) {
      const joint = this.flippers[source.positions[v * AXES + 2] > 0 ? 0 : 1];
      this.turnFlipper(joint, part.flipper[v], source.positions, local, v * AXES, true);
      this.turnFlipper(joint, part.flipper[v], source.normals, localNormals, v * AXES, false);
    }
  }

  point(x: number, y: number, z: number, out: Float32Array): void {
    out[0] = x;
    out[1] = y;
    out[2] = z;
    const jaw = this.masks.jaw.field.sample(x, y, z);
    if (jaw > 0) this.turnJaw(jaw, out, out, 0, true);
    const side = z > 0 ? 0 : 1;
    const flipper = this.masks.flippers[side].field.sample(x, y, z);
    if (flipper > 0) this.turnFlipper(this.flippers[side], flipper, out, out, 0, true);
  }

  private turnJaw(
    weight: number,
    from: Float32Array,
    to: Float32Array,
    at: number,
    isPoint: boolean,
  ): void {
    const [hx, hy] = this.masks.jaw.hinge;
    const angle = weight * this.jawAngle;
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const dx = from[at] - (isPoint ? hx : 0);
    const dy = from[at + 1] - (isPoint ? hy : 0);
    to[at] = dx * c - dy * s + (isPoint ? hx : 0);
    to[at + 1] = dx * s + dy * c + (isPoint ? hy : 0);
    to[at + 2] = from[at + 2];
  }

  private turnFlipper(
    joint: FlipperJoint,
    weight: number,
    from: Float32Array,
    to: Float32Array,
    at: number,
    isPoint: boolean,
  ): void {
    const { axis } = joint.turn;
    const angle = weight * joint.turn.angle;
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const px = isPoint ? joint.pivot.x : 0;
    const py = isPoint ? joint.pivot.y : 0;
    const pz = isPoint ? joint.pivot.z : 0;
    const x = from[at] - px;
    const y = from[at + 1] - py;
    const z = from[at + 2] - pz;
    const along = (axis.x * x + axis.y * y + axis.z * z) * (1 - c);
    to[at] = x * c + (axis.y * z - axis.z * y) * s + axis.x * along + px;
    to[at + 1] = y * c + (axis.z * x - axis.x * z) * s + axis.y * along + py;
    to[at + 2] = z * c + (axis.x * y - axis.y * x) * s + axis.z * along + pz;
  }
}

function combined(masks: BodyMasks): Float32Array {
  const out = new Float32Array(masks.flippers[0].weights.length);
  masks.flippers.forEach((mask) => mask.weights.forEach((w, v) => (out[v] = Math.max(out[v], w))));
  return out;
}

function sampled(masks: BodyMasks, positions: Float32Array): Float32Array {
  const out = new Float32Array(positions.length / AXES);
  masks.flippers.forEach((mask) => {
    const weights = mask.field.sampleAll(positions);
    weights.forEach((w, v) => {
      if (positions[v * AXES + 2] * mask.sign > 0) out[v] = Math.max(out[v], w);
    });
  });
  return out;
}
