import { Vector3 } from 'three';
import { toRadians } from '@core/math';
import type { CameraPose } from '@core/scene/frameBox';
import type { AssemblyState, FrothReading } from '../ids';
import { RIDE_S, RIDE_TOTAL_S, airMoment, frothAtDepth, pipeMoment, toMetres } from '../model';
import type { RushMoment } from './parts/rush';

export const SEEN_FROM_THE_RIDE = {
  look: 'whole',
  view: 'crater',
  froth: null,
  piece: null,
  column: null,
  show: { ground: false, cloud: false },
} as const satisfies Partial<AssemblyState>;

export interface RideReading {
  readonly depthM: number;
  readonly heightM: number;
  readonly froth: FrothReading;
}

const LOOKS_TO = new Vector3(-0.78, 0, -0.63).normalize();
const TARGET_AWAY = { near: 1, far: 5 } as const;
const VENT_UP = 0.1;
const LEAVES_S = 0.1;

export class Ride {
  private elapsed = 0;
  private up = 0;

  get arrived(): boolean {
    return this.elapsed >= RIDE_TOTAL_S;
  }

  get reading(): RideReading {
    const { depthM } = pipeMoment(this.elapsed);
    return { depthM, heightM: toMetres(this.up), froth: frothAtDepth(depthM) };
  }

  advance(deltaSeconds: number): void {
    this.elapsed += deltaSeconds;
  }

  rush(): RushMoment | null {
    return this.elapsed > RIDE_S.pipe + LEAVES_S ? null : pipeMoment(this.elapsed);
  }

  pose(fountainM: number): CameraPose {
    const { up, aside, pitchDeg } = airMoment(this.elapsed, fountainM);
    this.up = up;
    const pitch = toRadians(pitchDeg);
    const position = LOOKS_TO.clone().multiplyScalar(-aside);
    position.y = VENT_UP + up;
    const away = Math.min(TARGET_AWAY.far, Math.max(TARGET_AWAY.near, up));
    const target = LOOKS_TO.clone()
      .multiplyScalar(Math.cos(pitch) * away)
      .add(position);
    target.y += Math.sin(pitch) * away;
    return { position, target };
  }
}
