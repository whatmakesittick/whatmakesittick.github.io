import { Color, IcosahedronGeometry, Vector3 } from 'three';
import type { CurvePath, Group, LineCurve3, Mesh, Object3D } from 'three';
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

const SPURT_PERIOD = 0.5;
const STEP_SHARE = 0.45;
const LIQUID_GLOW = 0.3;
const BUBBLE_GLOW = 0.45;
const SLUG = { radius: 0.0038, length: 0.02, spacing: 0.05, count: 8, lead: 0.004 } as const;
const POCKET = { radius: 0.0034, gap: 0.0012 } as const;
const HEAT_BUBBLE = { count: 10, size: [0.0012, 0.0034], stretch: 1.7, drift: 0.6 } as const;
const DROP = { period: 0.25, perHole: 2, size: 0.0015, stretch: 1.8 } as const;
const STREAM = { width: 0.0006, reach: 0.6, pulse: 0.3 } as const;
const FOAM = { count: 18, size: 0.0022, period: 0.9, spread: 0.85, pool: 0.35 } as const;
const BLOOM = { rise: 0.3, fade: [0.6, 1], pace: 0.6, least: 0.5 } as const;
const BALL_MOVE = { lift: 0.12, hold: 0.38, drop: 0.55 } as const;
const BOIL_FROM_TINT = 0.7;

const HOT_WATER: MaterialFinish = {
  ...FINISHES.water,
  color: THEME.hotWater,
  emissive: new Color(THEME.hotWater).multiplyScalar(LIQUID_GLOW),
};
const STEAM_BUBBLE: MaterialFinish = {
  color: THEME.steam,
  roughness: 0.2,
  metalness: 0,
  emissive: new Color(THEME.steam).multiplyScalar(BUBBLE_GLOW),
};

function stepShare(share: number): number {
  const eased = clamp(share / STEP_SHARE, 0, 1);
  return 1 - (1 - eased) ** 3;
}

function stretch(drops: Droplets, at: Vector3, lengthwise: boolean, long: number, short: number) {
  if (lengthwise) drops.add(at.x, at.y, at.z, short, long, short);
  else drops.add(at.x, at.y, at.z, long, short, short);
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
  private readonly slugs: Droplets;
  private readonly bubbles: Droplets;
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
    this.slugs = new Droplets(context, 'dripRiser', HOT_WATER, SLUG.count);
    const capacity = HEAT_BUBBLE.count + SLUG.count;
    this.bubbles = new Droplets(context, 'dripHeater', STEAM_BUBBLE, capacity);
    const drops = SHOWER_HOLES.length * (DROP.perHole + 1);
    this.drops = new Droplets(context, 'dripShowerhead', HOT_WATER, drops);
    this.foam = new Droplets(context, 'dripGrounds', FOAM_FINISH, FOAM.count);
    this.objects = [this.slugs.mesh, this.bubbles.mesh, this.drops.mesh, this.foam.mesh];
    root.add(this.ball, ...this.objects);
  }

  setState(pose: DripPose, seconds: number, levels: DripLevels): void {
    const share = cycleShare(seconds, SPURT_PERIOD);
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
    if (spurting) this.addSlugs(standing, front, stepShare(share));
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

  private riserAt(along: number): boolean {
    const share = clamp(along / this.riserLength, 0, 1);
    this.riser.getPointAt(share, this.at);
    this.riser.getTangentAt(share, this.tangent);
    return Math.abs(this.tangent.y) > Math.abs(this.tangent.x);
  }

  private addSlugs(standing: number, front: number, step: number): void {
    const half = SLUG.length / 2;
    for (let index = 0; index < SLUG.count; index += 1) {
      const along = standing + SLUG.lead + SLUG.spacing * (index + step);
      if (along > front - half) break;
      stretch(this.slugs, this.at, this.riserAt(along), half, SLUG.radius);
      const top = along - half - POCKET.gap;
      const bottom = Math.max(standing, top - SLUG.spacing + SLUG.length + 2 * POCKET.gap);
      if (top - bottom < POCKET.radius) continue;
      const upright = this.riserAt((top + bottom) / 2);
      stretch(this.bubbles, this.at, upright, (top - bottom) / 2, POCKET.radius);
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
      this.at.set(point.x, BORE_Y + HEATER_BORE_RADIUS - size, point.z);
      const sideways = Math.abs(out.z) > Math.abs(out.x);
      const [sx, sz] = sideways ? [HEAT_BUBBLE.stretch, 1] : [1, HEAT_BUBBLE.stretch];
      this.bubbles.add(this.at.x, this.at.y, this.at.z, size * sx, size, size * sz);
    }
  }

  private setDrops(flow: number, seconds: number, poolY: number, spurt: number): void {
    this.drops.begin();
    const fall = SHOWER_FACE_Y - poolY;
    const width = STREAM.width * Math.sqrt(flow);
    const reach = fall * STREAM.reach * (1 - STREAM.pulse * spurt);
    const size = DROP.size * Math.sqrt(flow);
    for (let hole = 0; flow > 0 && hole < SHOWER_HOLES.length; hole += 1) {
      const [dx, dz] = SHOWER_HOLES[hole];
      const x = BASKET_X + dx;
      this.drops.add(x, SHOWER_FACE_Y - reach / 2, dz, width, reach / 2, width);
      for (let drop = 0; drop < DROP.perHole; drop += 1) {
        const share = cycleShare(seconds, DROP.period, drop / DROP.perHole + hash(hole));
        this.drops.add(
          x,
          SHOWER_FACE_Y - fall * share * share,
          dz,
          size,
          size * DROP.stretch,
          size,
        );
      }
    }
    this.drops.end();
  }

  private setFoam(pose: DripPose, seconds: number, levels: DripLevels): void {
    this.foam.begin();
    const [fadeFrom, fadeTo] = BLOOM.fade;
    const blooming =
      smoothstep(pose.bedWet, 0, BLOOM.rise) * (1 - smoothstep(pose.bedWet, fadeFrom, fadeTo));
    const active = Math.round(FOAM.count * Math.max(blooming, FOAM.pool * pose.basketPool));
    for (let index = 0; index < active; index += 1) {
      const reach = FOAM.spread * Math.sqrt(hash(index + FOAM.count));
      const angle = Math.PI * (1 + hash(index + 2 * FOAM.count));
      const period = FOAM.period * (BLOOM.pace + hash(index));
      const share = cycleShare(seconds, period, hash(index));
      const bed = BED_DOME.top + domeHeight(BED_DOME, reach) * levels.swell;
      const size = FOAM.size * Math.sin(Math.PI * share) * (BLOOM.least + hash(index + 1));
      const radius = BED_DOME.radius * reach;
      const [x, z] = [radius * Math.cos(angle), radius * Math.sin(angle)];
      this.foam.add(BASKET_X + x, Math.max(bed, levels.pool), z, size);
    }
    this.foam.end();
  }
}
