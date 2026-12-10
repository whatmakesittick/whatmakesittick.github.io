import { Color, IcosahedronGeometry, InstancedMesh, Matrix4, Quaternion, Vector3 } from 'three';
import type { CurvePath, Group, LineCurve3, Object3D, Mesh } from 'three';
import { clamp, lerp, smoothstep } from '@core/math';
import type { MaterialFinish } from '@core/scene/materials';
import type { DripPose } from '../../../ids';
import { THEME } from '../../../theme';
import { FINISHES } from '../../finishes';
import { cycleShare, hash } from '../effects/clock';
import { Droplets } from '../effects/droplets';
import { partMaterial, trackedMesh } from '../context';
import type { PartContext } from '../context';
import { BALL, BORE_Y, SHOWER_FACE_Y, SHOWER_HOLES, VALVE_X, BASKET_X } from './profiles';
import { HEATER_VISIBLE, heaterFrame } from './heaterPath';
import { halfCapsule } from './sweeps';

const SPURT_PERIOD = 0.5;
const STEP_SHARE = 0.45;
const LIQUID_GLOW = 0.22;
const SLUG = { radius: 0.0038, length: 0.022, spacing: 0.052, count: 8, lead: 0.004 } as const;
const RISE = { spacing: 0.03, count: 10, size: 0.0026, wobble: 0.0008 } as const;
const HEAT_BUBBLE = {
  spacing: 0.024,
  count: 9,
  size: [0.0011, 0.0023],
  depth: 0.0012,
  lift: 0.0015,
};
const DROP = { period: 0.25, perHole: 2, size: 0.0017, stretch: 1.6 } as const;
const BALL_MOVE = { lift: 0.12, hold: 0.38, drop: 0.55 } as const;
const BUBBLE_CAPACITY = HEAT_BUBBLE.count + RISE.count;
const Z_AXIS = new Vector3(0, 0, 1);

function hotFinish(color: string): MaterialFinish {
  return { ...FINISHES.water, color, emissive: new Color(color).multiplyScalar(LIQUID_GLOW) };
}

const HOT_WATER = hotFinish(THEME.hotWater);
const STEAM_BUBBLE: MaterialFinish = {
  color: THEME.steam,
  roughness: 0.25,
  metalness: 0,
  emissive: new Color(THEME.steam).multiplyScalar(0.2),
};

function stepShare(share: number): number {
  const eased = clamp(share / STEP_SHARE, 0, 1);
  return 1 - (1 - eased) ** 3;
}

export interface DripLevels {
  readonly standing: number;
  readonly bed: number;
  readonly pumping: number;
}

export class DripEffects {
  readonly objects: readonly Object3D[];
  private readonly ball: Mesh;
  private readonly slugs: InstancedMesh;
  private readonly bubbles: Droplets;
  private readonly drops: Droplets;
  private readonly riser: CurvePath<Vector3>;
  private readonly riserLength: number;
  private readonly verticalStart: number;
  private readonly verticalY: number;
  private readonly matrix = new Matrix4();
  private readonly turn = new Quaternion();
  private readonly unit = new Vector3(1, 1, 1);
  private readonly at = new Vector3();
  private readonly tangent = new Vector3();

  constructor(context: PartContext, root: Group, riser: CurvePath<Vector3>) {
    this.riser = riser;
    this.riserLength = riser.getLength();
    this.verticalStart = riser.getCurveLengths()[1];
    this.verticalY = (riser.curves[2] as LineCurve3).v1.y;
    const ballMaterial = partMaterial(context, 'dripCheckValve', 'steel');
    this.ball = trackedMesh(context, new IcosahedronGeometry(BALL.radius, 2), ballMaterial);
    this.ball.position.set(VALVE_X, BALL.restY, 0);
    const slugMaterial = partMaterial(context, 'dripRiser', HOT_WATER);
    const slugShape = context.tracker.track(halfCapsule(SLUG.radius, SLUG.length));
    this.slugs = new InstancedMesh(slugShape, slugMaterial, SLUG.count);
    this.slugs.frustumCulled = false;
    this.bubbles = new Droplets(context, 'dripHeater', STEAM_BUBBLE, BUBBLE_CAPACITY);
    this.drops = new Droplets(
      context,
      'dripShowerhead',
      HOT_WATER,
      SHOWER_HOLES.length * DROP.perHole,
    );
    this.objects = [this.slugs, this.bubbles.mesh, this.drops.mesh];
    root.add(this.ball, ...this.objects);
  }

  setState(pose: DripPose, seconds: number, levels: DripLevels): void {
    const share = cycleShare(seconds, SPURT_PERIOD);
    const step = stepShare(share);
    const spurting = pose.spurting > 0;
    const standing = this.verticalStart + levels.standing - this.verticalY;
    const front = standing + (levels.pumping * SLUG.spacing) / SPURT_PERIOD;
    this.setBall(spurting ? share : 1);
    this.setSlugs(spurting, standing, Math.min(front, this.riserLength), step);
    this.bubbles.begin();
    if (spurting) {
      this.addHeaterBubbles(step);
      this.addRisingBubbles(standing, step);
    }
    this.bubbles.end();
    this.setDrops(pose.showerFlow, seconds, levels.bed);
  }

  private setBall(share: number): void {
    const seated =
      smoothstep(share, 0, BALL_MOVE.lift) *
      (1 - smoothstep(share, BALL_MOVE.hold, BALL_MOVE.drop));
    this.ball.position.y = lerp(BALL.restY, BALL.seatY, seated);
  }

  private setSlugs(spurting: boolean, standing: number, front: number, step: number): void {
    let count = 0;
    for (let index = 0; spurting && index < SLUG.count; index += 1) {
      const along = standing + SLUG.lead + SLUG.spacing * (index + step);
      if (along > front - SLUG.length / 2) break;
      const share = along / this.riserLength;
      this.riser.getPointAt(share, this.at);
      this.riser.getTangentAt(share, this.tangent);
      this.turn.setFromAxisAngle(Z_AXIS, Math.atan2(this.tangent.y, this.tangent.x) - Math.PI / 2);
      this.slugs.setMatrixAt(count, this.matrix.compose(this.at, this.turn, this.unit));
      count += 1;
    }
    this.slugs.count = count;
    this.slugs.visible = count > 0;
    this.slugs.instanceMatrix.needsUpdate = true;
  }

  private addHeaterBubbles(step: number): void {
    const [small, large] = HEAT_BUBBLE.size;
    for (let index = 0; index < HEAT_BUBBLE.count; index += 1) {
      const along = HEAT_BUBBLE.spacing * (index + step);
      if (along > HEATER_VISIBLE) break;
      const { point, out } = heaterFrame(along);
      const size = lerp(small, large, along / HEATER_VISIBLE);
      this.bubbles.add(
        point.x + out.x * HEAT_BUBBLE.depth,
        BORE_Y + HEAT_BUBBLE.lift,
        point.z + out.z * HEAT_BUBBLE.depth,
        size,
      );
    }
  }

  private addRisingBubbles(standing: number, step: number): void {
    for (let index = 0; index < RISE.count; index += 1) {
      const along = RISE.spacing * (index + step);
      if (along > standing) break;
      this.riser.getPointAt(along / this.riserLength, this.at);
      const wobble = RISE.wobble * (hash(index) - 0.5);
      this.bubbles.add(this.at.x + wobble, this.at.y, -RISE.wobble, RISE.size);
    }
  }

  private setDrops(flow: number, seconds: number, bedY: number): void {
    this.drops.begin();
    const fall = SHOWER_FACE_Y - bedY;
    for (let hole = 0; flow > 0 && hole < SHOWER_HOLES.length; hole += 1) {
      const [dx, dz] = SHOWER_HOLES[hole];
      for (let drop = 0; drop < DROP.perHole; drop += 1) {
        const share = cycleShare(seconds, DROP.period, drop / DROP.perHole + hash(hole));
        const size = DROP.size * Math.sqrt(flow);
        const y = SHOWER_FACE_Y - fall * share * share;
        this.drops.add(BASKET_X + dx, y, dz, size, size * DROP.stretch, size);
      }
    }
    this.drops.end();
  }
}
