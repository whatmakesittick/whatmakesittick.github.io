import { clamp, toRadians } from '@core/math';
import type { Steps } from '@core/scene/pacing';
import type { WhaleBodyPose } from '../../contracts';
import type { BodyGeometry } from '../meshData';
import { SpineChain } from '../spineChain';
import { StrokePose } from '../strokePose';
import type { StrokeShape } from '../strokePose';
import { archPitch, restPitch, restYaw, turnYaw } from './bendShapes';
import { buildBodyMasks } from './bodyMasks';
import type { BodyMasks } from './bodyMasks';
import { flipperTurn } from './flipperPose';
import { LocalRig } from './localRig';
import { ShareBlend } from './shareBlend';
import type { LocalFollow, RigPart } from './localRig';
import { calibrateStroke } from './strokeCalibration';

const JAW_OPEN_RAD = toRadians(30);

export interface RigSpec {
  readonly joints: Float32Array;
  readonly jointShares: readonly number[];
  readonly lengthM: number;
  readonly skin: BodyGeometry;
  readonly stroke: StrokeShape;
  readonly jawHingeShare: number;
  readonly rockPivotShare: number;
}

export class BodyRig {
  readonly chain: SpineChain;
  readonly stroke: StrokePose;
  private readonly local: LocalRig;
  private readonly blend: ShareBlend;
  private readonly pitch: Float32Array;
  private readonly yaw: Float32Array;
  private readonly lengthM: number;
  private readonly point3 = new Float32Array(3);

  constructor(spec: RigSpec, masks: BodyMasks) {
    const { joints, jointShares, lengthM } = spec;
    this.lengthM = lengthM;
    this.blend = new ShareBlend(jointShares);
    this.chain = new SpineChain(joints, lengthM / 2 - spec.rockPivotShare * lengthM);
    this.stroke = new StrokePose(spec.stroke, jointShares, lengthM);
    this.pitch = new Float32Array(jointShares.length);
    this.yaw = new Float32Array(jointShares.length);
    this.local = new LocalRig(masks);
    calibrateStroke(this, spec);
  }

  pose(pose: WhaleBodyPose): void {
    const arch = clamp(pose.arch, 0, 1);
    const rest = clamp(pose.rest, 0, 1);
    const amplitude = Math.max(0, pose.strokeAmplitude) * (1 - arch);
    const { pitch, yaw } = this;
    const { centres } = this.blend;
    this.stroke.angles(pose.strokePhase, amplitude, pitch);
    for (let bone = 0; bone < pitch.length; bone++) {
      const share = centres[bone];
      pitch[bone] += archPitch(share, arch) + restPitch(share, rest, pose.strokePhase);
      yaw[bone] = turnYaw(share, clamp(pose.turn, -1, 1)) + restYaw(share, rest, pose.strokePhase);
    }
    this.chain.pose({ pitch, yaw });
    this.local.jawAngle = -clamp(pose.jawOpen, 0, 1) * JAW_OPEN_RAD;
    const flipper = clamp(pose.flipper, -1, 1);
    this.local.flippers.forEach((joint) =>
      flipperTurn(joint.restAxis, joint.sign, flipper, pose.strokePhase, amplitude, joint.turn),
    );
  }

  prepare(source: BodyGeometry, follow: LocalFollow): RigPart {
    return this.local.prepare(
      source,
      follow,
      this.blend.skinSource(source.positions, this.lengthM),
    );
  }

  skin(part: RigPart, positions: Float32Array, normals: Float32Array): void {
    this.local.deform(part);
    this.chain.skin(part.spine, part.local, part.localNormals, positions, normals);
  }

  point(x: number, y: number, z: number, out: Float32Array): void {
    this.local.point(x, y, z, this.point3);
    const share = (this.lengthM / 2 - x) / this.lengthM;
    this.chain.transformPoint(
      this.blend.at(share),
      this.point3[0],
      this.point3[1],
      this.point3[2],
      out,
    );
  }
}

export function* buildBodyRig(spec: RigSpec): Steps<BodyRig> {
  const masks = yield* buildBodyMasks(spec.skin, spec.lengthM, spec.jawHingeShare);
  yield;
  return new BodyRig(spec, masks);
}
