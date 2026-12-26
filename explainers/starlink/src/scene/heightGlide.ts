import { Spherical, Vector3 } from 'three';
import { wrapAngle } from '@core/math';
import type { CameraPose } from '@core/scene/frameBox';

const SETTLES_IN_S = 0.25;
const ARRIVED_WITHIN = 0.002;

interface Orbit {
  readonly target: Vector3;
  readonly eye: Spherical;
}

function orbitOf({ position, target }: CameraPose): Orbit {
  return { target, eye: new Spherical().setFromVector3(position.clone().sub(target)) };
}

export class HeightGlide {
  private readonly shift: Vector3;
  private readonly turn: number;
  private readonly tilt: number;
  private readonly zoom: number;
  private left = 1;

  constructor(from: CameraPose, to: CameraPose) {
    const [start, end] = [orbitOf(from), orbitOf(to)];
    this.shift = start.target.clone().sub(end.target).divideScalar(end.eye.radius);
    this.turn = wrapAngle(start.eye.theta - end.eye.theta);
    this.tilt = start.eye.phi - end.eye.phi;
    this.zoom = Math.log(start.eye.radius / end.eye.radius);
    const offset = Math.abs(this.turn) + Math.abs(this.tilt) + Math.abs(this.zoom);
    if (offset + this.shift.length() < ARRIVED_WITHIN) this.left = 0;
  }

  get arrived(): boolean {
    return this.left === 0;
  }

  towards(to: CameraPose, deltaSeconds: number): CameraPose {
    this.left *= Math.exp(-deltaSeconds / SETTLES_IN_S);
    if (this.left < ARRIVED_WITHIN) this.left = 0;
    if (this.arrived) return to;
    const { target, eye } = orbitOf(to);
    const middle = target.clone().addScaledVector(this.shift, this.left * eye.radius);
    const orbit = new Spherical(
      eye.radius * Math.exp(this.zoom * this.left),
      eye.phi + this.tilt * this.left,
      eye.theta + this.turn * this.left,
    );
    return { target: middle, position: new Vector3().setFromSpherical(orbit).add(middle) };
  }
}
