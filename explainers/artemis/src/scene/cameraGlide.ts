import { Spherical, Vector3 } from 'three';
import { easeInOutCubic, wrapAngle } from '@core/math';
import type { CameraPose } from '@core/scene/frameBox';

interface Orbit {
  readonly target: Vector3;
  readonly eye: Spherical;
}

function orbitOf({ position, target }: CameraPose): Orbit {
  return { target, eye: new Spherical().setFromVector3(position.clone().sub(target)) };
}

export class CameraGlide {
  private readonly shift: Vector3;
  private readonly turn: number;
  private readonly tilt: number;
  private readonly zoom: number;
  private readonly seconds: number;
  private elapsed = 0;

  constructor(from: CameraPose, to: CameraPose, seconds: number) {
    const [start, end] = [orbitOf(from), orbitOf(to)];
    this.shift = start.target.clone().sub(end.target);
    this.turn = wrapAngle(start.eye.theta - end.eye.theta);
    this.tilt = start.eye.phi - end.eye.phi;
    this.zoom = Math.log(start.eye.radius / end.eye.radius);
    this.seconds = seconds;
  }

  get arrived(): boolean {
    return this.elapsed >= this.seconds;
  }

  towards(to: CameraPose, deltaSeconds: number): CameraPose {
    this.elapsed += deltaSeconds;
    if (this.arrived) return to;
    const left = 1 - easeInOutCubic(this.elapsed / this.seconds);
    const { target, eye } = orbitOf(to);
    const middle = target.clone().addScaledVector(this.shift, left);
    const orbit = new Spherical(
      eye.radius * Math.exp(this.zoom * left),
      eye.phi + this.tilt * left,
      eye.theta + this.turn * left,
    );
    return { target: middle, position: new Vector3().setFromSpherical(orbit).add(middle) };
  }
}
