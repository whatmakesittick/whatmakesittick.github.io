import { Spherical, Vector3 } from 'three';
import { easeInOutCubic, wrapAngle } from '@core/math';
import type { CameraPose } from '@core/scene/frameBox';

export type Pivot = 'target' | 'position';

export interface GlidePose extends CameraPose {
  readonly zoom: number;
}

interface Arm {
  readonly pivot: Vector3;
  readonly reach: Spherical;
}

const OTHER_END = { target: 'position', position: 'target' } as const;

function armOf(pose: CameraPose, pivot: Pivot): Arm {
  const away = pose[OTHER_END[pivot]].clone().sub(pose[pivot]);
  return { pivot: pose[pivot].clone(), reach: new Spherical().setFromVector3(away) };
}

export class CameraGlide {
  private readonly pivot: Pivot;
  private readonly shift: Vector3;
  private readonly turn: number;
  private readonly tilt: number;
  private readonly stretch: number;
  private readonly lens: number;
  private readonly seconds: number;
  private elapsed = 0;

  constructor(from: GlidePose, to: GlidePose, seconds: number, pivot: Pivot = 'target') {
    const [start, end] = [armOf(from, pivot), armOf(to, pivot)];
    this.pivot = pivot;
    this.shift = start.pivot.clone().sub(end.pivot);
    this.turn = wrapAngle(start.reach.theta - end.reach.theta);
    this.tilt = start.reach.phi - end.reach.phi;
    this.stretch = Math.log(start.reach.radius / end.reach.radius);
    this.lens = Math.log(from.zoom / to.zoom);
    this.seconds = seconds;
  }

  get arrived(): boolean {
    return this.elapsed >= this.seconds;
  }

  towards(to: GlidePose, deltaSeconds: number): GlidePose {
    this.elapsed += deltaSeconds;
    if (this.arrived) return to;
    const left = 1 - easeInOutCubic(this.elapsed / this.seconds);
    const { pivot, reach } = armOf(to, this.pivot);
    const middle = pivot.addScaledVector(this.shift, left);
    const arm = new Spherical(
      reach.radius * Math.exp(this.stretch * left),
      reach.phi + this.tilt * left,
      reach.theta + this.turn * left,
    );
    const end = new Vector3().setFromSpherical(arm).add(middle);
    const zoom = to.zoom * Math.exp(this.lens * left);
    return this.pivot === 'target'
      ? { target: middle, position: end, zoom }
      : { position: middle, target: end, zoom };
  }
}
