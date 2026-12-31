import { Spherical, Vector3 } from 'three';
import { easeInOutCubic, wrapAngle } from '@core/math';
import type { CameraPose } from '@core/scene/frameBox';

export type Pace = (share: number) => number;

const SAME_SIZE = 1e-3;

function eyeOf({ position, target }: CameraPose): Spherical {
  return new Spherical().setFromVector3(position.clone().sub(target));
}

function shiftLeft(zoom: number, left: number): number {
  return Math.abs(zoom) < SAME_SIZE ? left : Math.expm1(zoom * left) / Math.expm1(zoom);
}

export function poseBetween(from: CameraPose, to: CameraPose, share: number): CameraPose {
  const left = 1 - share;
  const [start, end] = [eyeOf(from), eyeOf(to)];
  const zoom = Math.log(start.radius / end.radius);
  const target = to.target.clone().lerp(from.target, shiftLeft(zoom, left));
  const eye = new Spherical(
    end.radius * Math.exp(zoom * left),
    end.phi + (start.phi - end.phi) * left,
    end.theta + wrapAngle(start.theta - end.theta) * left,
  );
  return { target, position: new Vector3().setFromSpherical(eye).add(target) };
}

export type LandAt = (x: number, z: number, inSeconds: number) => number;

const CHECKS = 160;
const CLEAR = 0.6;

const LEANS = [0.5, 0.7, 1, 1.4, 2] as const;

interface Climb {
  readonly height: number;
  readonly lean: number;
}

function swell(share: number, lean: number): number {
  return 1 - (2 * share ** lean - 1) ** 4;
}

export class CameraGlide {
  private from: CameraPose;
  private readonly seconds: number;
  private readonly pace: Pace;
  private elapsed = 0;
  private climb: Climb = { height: 0, lean: 1 };

  constructor(from: CameraPose, seconds: number, pace: Pace = easeInOutCubic) {
    this.seconds = seconds;
    this.pace = pace;
    this.from = from;
    this.leaveFrom(from);
  }

  get arrived(): boolean {
    return this.elapsed >= this.seconds;
  }

  leaveFrom({ position, target }: CameraPose): void {
    this.from = { position: position.clone(), target: target.clone() };
  }

  riseOver(to: CameraPose, landAt: LandAt): this {
    const lacks = Array.from({ length: CHECKS - 1 }, (_, check) => {
      const share = (check + 1) / CHECKS;
      const { x, y, z } = this.at(to, share).position;
      return { share, lack: landAt(x, z, share * this.seconds) - y };
    });
    const climbs = LEANS.map((lean) => ({
      lean,
      height: Math.max(0, ...lacks.map(({ share, lack }) => CLEAR + lack / swell(share, lean))),
    }));
    this.climb = climbs.reduce((least, next) => (next.height < least.height ? next : least));
    return this;
  }

  towards(to: CameraPose, deltaSeconds: number): CameraPose {
    this.elapsed += deltaSeconds;
    if (this.arrived) return to;
    const share = this.elapsed / this.seconds;
    const pose = this.at(to, share);
    const climbed = this.climb.height * swell(share, this.climb.lean);
    pose.position.y += climbed;
    pose.target.y += climbed * (1 - share);
    return pose;
  }

  private at(to: CameraPose, share: number): CameraPose {
    return poseBetween(this.from, to, this.pace(share));
  }
}
