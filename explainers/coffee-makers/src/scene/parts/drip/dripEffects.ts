import { Color, IcosahedronGeometry, InstancedMesh, Matrix4, Quaternion, Vector3 } from 'three';
import type { BufferGeometry, CurvePath, Group, LineCurve3, Material, Mesh, Object3D } from 'three';
import { clamp, lerp, smoothstep } from '@core/math';
import type { MaterialFinish } from '@core/scene/materials';
import type { DripPose } from '../../../ids';
import { THEME } from '../../../theme';
import { FINISHES } from '../../finishes';
import { cycleShare, hash } from '../effects/clock';
import { Droplets } from '../effects/droplets';
import { partMaterial, trackedMesh } from '../context';
import type { PartContext } from '../context';
import { FOAM_FINISH } from './dripFinishes';
import { domeHeight } from './dripShapes';
import {
  BALL,
  BASKET_X,
  BED_DOME,
  BORE_Y,
  HEATER_BORE_RADIUS,
  SHOWER_FACE_Y,
  SHOWER_HOLES,
  VALVE_X,
} from './profiles';
import { HEATER_VISIBLE, heaterFrame } from './heaterPath';
import { halfCapsule } from './sweeps';

const SPURT_PERIOD = 0.5;
const STEP_SHARE = 0.45;
const LIQUID_GLOW = 0.3;
const SLUG = { radius: 0.0038, length: 0.02, spacing: 0.05, count: 8, lead: 0.004 } as const;
const POCKET = { radius: 0.0034, gap: 0.0012 } as const;
const RISE = { spacing: 0.028, count: 10, size: 0.0026, wobble: 0.0008 } as const;
const HEAT_BUBBLE = { count: 10, size: [0.0012, 0.0034], stretch: 1.7, drift: 0.6 } as const;
const BOIL_FROM_TINT = 0.7;
const DROP = { period: 0.25, perHole: 2, size: 0.0015, stretch: 1.8 } as const;
const STREAM = { width: 0.0006, reach: 0.6, pulse: 0.3 } as const;
const FOAM = { count: 18, size: 0.0022, period: 0.9, spread: 0.85, pool: 0.35 } as const;
const BALL_MOVE = { lift: 0.12, hold: 0.38, drop: 0.55 } as const;
const BUBBLE_CAPACITY = HEAT_BUBBLE.count + RISE.count + SLUG.count;
const DROP_CAPACITY = SHOWER_HOLES.length * (DROP.perHole + 1);
const Y_AXIS = new Vector3(0, 1, 0);
const Z_AXIS = new Vector3(0, 0, 1);

function hotFinish(color: string): MaterialFinish {
  return { ...FINISHES.water, color, emissive: new Color(color).multiplyScalar(LIQUID_GLOW) };
}

const HOT_WATER = hotFinish(THEME.hotWater);
const STEAM_BUBBLE: MaterialFinish = {
  color: THEME.steam,
  roughness: 0.2,
  metalness: 0,
  emissive: new Color(THEME.steam).multiplyScalar(0.45),
};

function stepShare(share: number): number {
  const eased = clamp(share / STEP_SHARE, 0, 1);
  return 1 - (1 - eased) ** 3;
}

class Oriented {
  readonly mesh: InstancedMesh;
  private count = 0;
  private readonly matrix = new Matrix4();
  private readonly turn = new Quaternion();
  private readonly size = new Vector3();

  constructor(geometry: BufferGeometry, material: Material, capacity: number) {
    this.mesh = new InstancedMesh(geometry, material, capacity);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
  }

  begin(): this {
    this.count = 0;
    return this;
  }

  add(at: Vector3, axis: Vector3, angle: number, sx: number, sy = sx, sz = sx): this {
    if (this.count >= this.mesh.instanceMatrix.count) return this;
    this.turn.setFromAxisAngle(axis, angle);
    this.mesh.setMatrixAt(
      this.count,
      this.matrix.compose(at, this.turn, this.size.set(sx, sy, sz)),
    );
    this.count += 1;
    return this;
  }

  end(): void {
    this.mesh.count = this.count;
    this.mesh.visible = this.count > 0;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

export interface DripLevels {
  readonly standing: number;
  readonly pool: number;
  readonly swell: number;
  readonly pumping: number;
}

export class DripEffects {
  readonly objects: readonly Object3D[];
  private readonly ball: Mesh;
  private readonly slugs: Oriented;
  private readonly bubbles: Oriented;
  private readonly drops: Droplets;
  private readonly foam: Droplets;
  private readonly riser: CurvePath<Vector3>;
  private readonly riserLength: number;
  private readonly verticalStart: number;
  private readonly verticalY: number;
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
    const track = <T extends BufferGeometry>(geometry: T) => context.tracker.track(geometry);
    this.slugs = new Oriented(
      track(halfCapsule(SLUG.radius, SLUG.length)),
      partMaterial(context, 'dripRiser', HOT_WATER),
      SLUG.count,
    );
    this.bubbles = new Oriented(
      track(new IcosahedronGeometry(1, 1)),
      partMaterial(context, 'dripHeater', STEAM_BUBBLE),
      BUBBLE_CAPACITY,
    );
    this.drops = new Droplets(context, 'dripShowerhead', HOT_WATER, DROP_CAPACITY);
    this.foam = new Droplets(context, 'dripGrounds', FOAM_FINISH, FOAM.count);
    this.objects = [this.slugs.mesh, this.bubbles.mesh, this.drops.mesh, this.foam.mesh];
    root.add(this.ball, ...this.objects);
  }

  setState(pose: DripPose, seconds: number, levels: DripLevels): void {
    const share = cycleShare(seconds, SPURT_PERIOD);
    const step = stepShare(share);
    const spurting = pose.spurting > 0;
    const standing = this.verticalStart + levels.standing - this.verticalY;
    const front = Math.min(
      standing + (levels.pumping * SLUG.spacing) / SPURT_PERIOD,
      this.riserLength,
    );
    const boil = spurting ? 1 : smoothstep(pose.waterTint, BOIL_FROM_TINT, 1) * pose.heat;
    this.setBall(spurting ? share : 1);
    this.slugs.begin();
    this.bubbles.begin();
    this.addHeaterBubbles(seconds, boil);
    if (spurting) {
      this.addSlugs(standing, front, step);
      this.addRisingBubbles(standing, step);
    }
    this.slugs.end();
    this.bubbles.end();
    this.setDrops(pose.showerFlow, seconds, levels.pool, share);
    this.setFoam(pose, seconds, levels);
  }

  private setBall(share: number): void {
    const seated =
      smoothstep(share, 0, BALL_MOVE.lift) *
      (1 - smoothstep(share, BALL_MOVE.hold, BALL_MOVE.drop));
    this.ball.position.y = lerp(BALL.restY, BALL.seatY, seated);
  }

  private riserAt(along: number): number {
    const share = clamp(along / this.riserLength, 0, 1);
    this.riser.getPointAt(share, this.at);
    this.riser.getTangentAt(share, this.tangent);
    return Math.atan2(this.tangent.y, this.tangent.x) - Math.PI / 2;
  }

  private addSlugs(standing: number, front: number, step: number): void {
    const half = SLUG.length / 2;
    for (let index = 0; index < SLUG.count; index += 1) {
      const along = standing + SLUG.lead + SLUG.spacing * (index + step);
      if (along > front - half) break;
      this.slugs.add(this.at, Z_AXIS, this.riserAt(along), 1);
      const top = along - half - POCKET.gap;
      const bottom = Math.max(standing, top - SLUG.spacing + SLUG.length + 2 * POCKET.gap);
      if (top - bottom < POCKET.radius) continue;
      const turn = this.riserAt((top + bottom) / 2);
      this.bubbles.add(this.at, Z_AXIS, turn, POCKET.radius, (top - bottom) / 2);
    }
  }

  private addHeaterBubbles(seconds: number, boil: number): void {
    if (boil <= 0) return;
    const [small, large] = HEAT_BUBBLE.size;
    const slot = HEATER_VISIBLE / HEAT_BUBBLE.count;
    for (let index = 0; index < HEAT_BUBBLE.count; index += 1) {
      const share = cycleShare(seconds, SPURT_PERIOD, hash(index));
      const along = slot * (index + HEAT_BUBBLE.drift * share);
      const size = lerp(small, large, along / HEATER_VISIBLE) * Math.sqrt(share) * boil;
      if (along + size * HEAT_BUBBLE.stretch > HEATER_VISIBLE) continue;
      const { point, out } = heaterFrame(along);
      const lift = HEATER_BORE_RADIUS - size;
      this.at.set(point.x, BORE_Y + lift, point.z);
      const heading = Math.atan2(-out.x, -out.z);
      this.bubbles.add(this.at, Y_AXIS, heading, size * HEAT_BUBBLE.stretch, size, size);
    }
  }

  private addRisingBubbles(standing: number, step: number): void {
    for (let index = 0; index < RISE.count; index += 1) {
      const along = RISE.spacing * (index + step);
      if (along > standing - RISE.size) break;
      this.riser.getPointAt(along / this.riserLength, this.at);
      this.at.x += RISE.wobble * (hash(index) - 0.5);
      this.at.z = -RISE.wobble;
      this.bubbles.add(this.at, Y_AXIS, 0, RISE.size);
    }
  }

  private setDrops(flow: number, seconds: number, poolY: number, spurt: number): void {
    this.drops.begin();
    const fall = SHOWER_FACE_Y - poolY;
    const width = STREAM.width * Math.sqrt(flow);
    const reach = fall * STREAM.reach * (1 - STREAM.pulse * spurt);
    for (let hole = 0; flow > 0 && hole < SHOWER_HOLES.length; hole += 1) {
      const [dx, dz] = SHOWER_HOLES[hole];
      const x = BASKET_X + dx;
      this.drops.add(x, SHOWER_FACE_Y - reach / 2, dz, width, reach / 2, width);
      for (let drop = 0; drop < DROP.perHole; drop += 1) {
        const share = cycleShare(seconds, DROP.period, drop / DROP.perHole + hash(hole));
        const size = DROP.size * Math.sqrt(flow);
        const y = SHOWER_FACE_Y - fall * share * share;
        this.drops.add(x, y, dz, size, size * DROP.stretch, size);
      }
    }
    this.drops.end();
  }

  private setFoam(pose: DripPose, seconds: number, levels: DripLevels): void {
    this.foam.begin();
    const blooming = smoothstep(pose.bedWet, 0, 0.3) * (1 - smoothstep(pose.bedWet, 0.6, 1));
    const active = Math.round(FOAM.count * Math.max(blooming, FOAM.pool * pose.basketPool));
    for (let index = 0; index < active; index += 1) {
      const reach = FOAM.spread * Math.sqrt(hash(index + FOAM.count));
      const angle = Math.PI * (1 + hash(index + 2 * FOAM.count));
      const share = cycleShare(seconds, FOAM.period * (0.6 + hash(index)), hash(index));
      const bed = BED_DOME.top + domeHeight(BED_DOME, reach) * levels.swell;
      const size = FOAM.size * Math.sin(Math.PI * share) * (0.5 + hash(index + 1));
      const radius = BED_DOME.radius * reach;
      this.foam.add(
        BASKET_X + radius * Math.cos(angle),
        Math.max(bed, levels.pool),
        radius * Math.sin(angle),
        size,
      );
    }
    this.foam.end();
  }
}
