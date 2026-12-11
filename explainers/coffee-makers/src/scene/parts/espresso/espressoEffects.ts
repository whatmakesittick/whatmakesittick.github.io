import { Color, LineCurve3, Vector2, Vector3, Vector4 } from 'three';
import type { BufferGeometry, ColorRepresentation, Group, Material, Object3D } from 'three';
import { FULL_TURN, lerp, smoothstep } from '@core/math';
import type { EspressoPose } from '../../../ids';
import { ESPRESSO_GEOMETRY } from '../../../model/layout';
import { ESPRESSO_RECIPE } from '../../../model/recipes';
import { FINISHES } from '../../finishes';
import { levelAtVolume, levelTable } from '../../geometry/levels';
import type { Vec3 } from '../../geometry/meshBuilder';
import { mergeGeometries } from '../../geometry/merge';
import { bentPath, rod, thinning } from '../../geometry/sweep';
import { cycleShare, hash } from '../effects/clock';
import { Droplets } from '../effects/droplets';
import { Steam, vapourTexture } from '../effects/steam';
import { Liquid } from '../liquid';
import type { LiquidKind } from '../liquid';
import type { PartContext } from '../context';
import { SPRAY, mottleCrema, toneLiquid } from './espressoLooks';
import { BEND, PIPE, PIPE_RUNS, tube } from './plumbing';
import { CUP_FLOOR_Y, CUP_WALL, PUCK_Y, SCREEN_Y, SPOUT_BAR, SPOUT_NOZZLE } from './profiles';

const TRICKLE = { count: 7, period: 1, pipeShare: 0.8, size: 0.0019, fallM: 0.031 } as const;
const BURST = { count: 10, period: 0.5, pipeShare: 0.65, size: 0.0024, spread: 0.034 } as const;
const PUFF = { count: 14, period: 1, sizeM: 0.026, rise: 0.07, drift: 0.03, alpha: 0.7 } as const;
const JETS = { columns: 7, pitch: 0.0078, drops: 3, period: 0.32, minCloseness: 0.05 } as const;
const JET_DROP = { z: 8e-4, width: 4.5e-4, length: 0.0016 } as const;
const JET_COUNT = JETS.columns * JETS.drops;
const TRAY_FLOOR_Y = 0.009;
const GROUP_X = ESPRESSO_GEOMETRY.basket.x;
const point = new Vector3();

const CUP_X = ESPRESSO_GEOMETRY.cup.x;
const NO_LEVEL = -1;
const NO_LIMIT = 10;
const CREMA_SHARE = 0.13;
const NOZZLE_Y = SPOUT_NOZZLE[0][1];
const STREAM = { radius: 0.0017, minWidth: 0.3, top: 0.1405, z: 0.011, landZ: 0.006 } as const;
const STREAM_FLOW = { rate: 6, stripes: 0.6 } as const;
const POUR = { steps: 6, tail: 0.5, power: 3 } as const;
const RIPPLE = { perSecond: 2.5, fullFlow: 0.5 } as const;
const DROPS = { below: 0.4, period: 0.4, lengthM: 0.004, width: 0.7 } as const;
const COFFEE = new Color(FINISHES.coffee.color);
const FIRST_TONE = ratio('#3d1e0d');
const LAST_TONE = ratio('#c08b52');
const CREMA_COVER = ratio(FINISHES.crema.color);
const STEAM = { count: 8, sizeM: 0.022, period: 3, rise: 0.028, gap: 0.009, spread: 0.014 };
const STEAM_ALPHA = { peak: 0.42, full: 0.6 } as const;

type LiquidShape = Readonly<Record<'half' | 'full', BufferGeometry>>;

function ratio(color?: ColorRepresentation): Color {
  const { r, g, b } = new Color(color);
  return new Color(r / COFFEE.r, g / COFFEE.g, b / COFFEE.b);
}

function spoutPath(side: number): Vec3[] {
  return [
    [0, STREAM.top, 0],
    [0, SPOUT_BAR.y + 0.001, 0],
    [0, NOZZLE_Y + 0.004, side * STREAM.z],
    [0, NOZZLE_Y, side * STREAM.z],
  ];
}

function streamShape(side: number): BufferGeometry {
  const pour = new LineCurve3(
    new Vector3(0, NOZZLE_Y, side * STREAM.z),
    new Vector3(0, CUP_FLOOR_Y, side * STREAM.landZ),
  );
  return mergeGeometries([
    tube(spoutPath(side), STREAM.radius),
    rod(pour, STREAM.radius, {
      segments: POUR.steps,
      radial: PIPE.radial * 2,
      taper: thinning(POUR.tail, POUR.power),
    }),
  ]);
}

export class EspressoEffects {
  readonly objects: readonly Object3D[];
  private readonly drops: Droplets;
  private readonly spray: Droplets;
  private readonly puff: Steam;
  private readonly returnPath = bentPath(PIPE_RUNS.opvReturn, BEND);
  private readonly drainPath = bentPath(PIPE_RUNS.exhaust, BEND);
  private readonly returnEnd = this.returnPath.getPointAt(1);
  private readonly drainEnd = this.drainPath.getPointAt(1);

  constructor(context: PartContext, root: Group) {
    this.drops = new Droplets(context, 'espressoMachine', 'water', TRICKLE.count + BURST.count);
    this.spray = new Droplets(context, 'espressoShowerScreen', SPRAY, JET_COUNT);
    const vapour = vapourTexture(context);
    this.puff = new Steam(context, 'espressoMachine', PUFF.count, PUFF.sizeM, vapour);
    this.objects = [this.drops.mesh, this.spray.mesh, this.puff.points];
    root.add(...this.objects);
  }

  setState(pose: EspressoPose, seconds: number, closeness: number): void {
    this.drops.begin();
    if (pose.bypass > 0) this.addTrickle(pose.bypass, seconds);
    if (pose.venting > 0) this.addBurst(pose.venting, seconds);
    this.drops.end();
    this.setSpray(pose.groupOpen && closeness > JETS.minCloseness, seconds);
    this.setPuff(pose.venting, seconds);
  }

  private setSpray(shown: boolean, seconds: number): void {
    this.spray.begin();
    const fall = SCREEN_Y[0] - PUCK_Y[1];
    for (let index = 0; shown && index < JET_COUNT; index += 1) {
      const column = index % JETS.columns;
      const share = cycleShare(seconds, JETS.period, hash(column) + index / JET_COUNT);
      const x = GROUP_X + (column - (JETS.columns - 1) / 2) * JETS.pitch;
      const y = SCREEN_Y[0] - fall * share * share;
      this.spray.add(x, y, JET_DROP.z, JET_DROP.width, JET_DROP.length, JET_DROP.width);
    }
    this.spray.end();
  }

  private addTrickle(bypass: number, seconds: number): void {
    const size = TRICKLE.size * Math.sqrt(bypass);
    for (let index = 0; index < TRICKLE.count; index += 1) {
      const share = cycleShare(seconds, TRICKLE.period, index / TRICKLE.count);
      if (share < TRICKLE.pipeShare) {
        this.returnPath.getPointAt(share / TRICKLE.pipeShare, point);
        this.drops.add(point.x, point.y, 0, size);
        continue;
      }
      const fall = (share - TRICKLE.pipeShare) / (1 - TRICKLE.pipeShare);
      this.drops.add(this.returnEnd.x, this.returnEnd.y - TRICKLE.fallM * fall * fall, 0, size);
    }
  }

  private addBurst(venting: number, seconds: number): void {
    const size = BURST.size * Math.sqrt(venting);
    for (let index = 0; index < BURST.count; index += 1) {
      const share = cycleShare(seconds, BURST.period, index / BURST.count);
      if (share < BURST.pipeShare) {
        this.drainPath.getPointAt((share / BURST.pipeShare) ** 1.4, point);
        this.drops.add(point.x, point.y, 0, size, size * 1.6, size);
        continue;
      }
      const splash = (share - BURST.pipeShare) / (1 - BURST.pipeShare);
      const side = (hash(index + 3) - 0.6) * BURST.spread * splash;
      const y = this.drainEnd.y - (this.drainEnd.y - TRAY_FLOOR_Y) * Math.sqrt(splash);
      this.drops.add(this.drainEnd.x + side, y, -0.02 * hash(index + 5) * splash, size * 0.8);
    }
  }

  private setPuff(venting: number, seconds: number): void {
    this.puff.begin();
    for (let index = 0; venting > 0 && index < PUFF.count; index += 1) {
      const share = cycleShare(seconds, PUFF.period, hash(index + 11));
      const x = this.drainEnd.x - PUFF.drift * share * hash(index + 13);
      const z = -0.03 * hash(index + 17);
      const alpha = PUFF.alpha * venting * Math.sin(Math.PI * share);
      this.puff.add(x, TRAY_FLOOR_Y + 0.01 + PUFF.rise * share, z, alpha);
    }
    this.puff.end();
  }
}

export class EspressoShot {
  readonly hidden: Object3D[] = [];
  private readonly context: PartContext;
  private readonly root: Group;
  private readonly cupTable = levelTable(CUP_WALL, (radius) => Math.PI * radius * radius);
  private readonly tone = { value: new Color() };
  private readonly pour = { landings: { value: new Vector4() }, wave: { value: new Vector2() } };
  private readonly stream: Liquid;
  private readonly cupCoffee: Liquid;
  private readonly crema: Liquid;
  private readonly steam: Steam;

  constructor(context: PartContext, root: Group, cup: LiquidShape) {
    this.context = context;
    this.root = root;
    const back = streamShape(-1);
    const both = mergeGeometries([back, streamShape(1)]);
    this.stream = this.liquid('coffee', { half: back, full: both }, STREAM_FLOW.rate);
    this.stream.meshes.forEach((mesh) => (mesh.position.x = GROUP_X));
    toneLiquid(this.stream.half.material as Material, this.tone);
    this.cupCoffee = this.liquid('coffee', cup);
    this.crema = this.liquid('crema', { half: cup.half.clone(), full: cup.full.clone() });
    mottleCrema(this.crema.half.material as Material, this.pour);
    mottleCrema(this.cupCoffee.half.material as Material, this.pour, CREMA_COVER);
    const vapour = vapourTexture(context);
    this.steam = new Steam(context, 'espressoCup', STEAM.count, STEAM.sizeM, vapour);
    root.add(this.steam.points);
    this.hidden.push(this.stream.half, this.steam.points);
  }

  setState(pose: EspressoPose, seconds: number): void {
    const filled = pose.cupCoffee > 0;
    const level = filled
      ? levelAtVolume(this.cupTable, pose.cupCoffee * ESPRESSO_RECIPE.yieldG)
      : NO_LEVEL;
    const coffeeTop = lerp(CUP_FLOOR_Y, level, 1 - CREMA_SHARE);
    this.cupCoffee.setLevel(filled ? coffeeTop : NO_LEVEL);
    this.crema.setFloor(coffeeTop).setLevel(level);
    this.setStream(pose, seconds, filled ? level : CUP_FLOOR_Y);
    this.setSteam(pose.cupCoffee, level, seconds);
  }

  setSection(open: boolean): void {
    [this.stream, this.cupCoffee, this.crema].forEach((liquid) => liquid.setSection(open));
  }

  private liquid(kind: LiquidKind, shape: LiquidShape, flowRate = 0): Liquid {
    const created = new Liquid(this.context, { part: 'espressoCup', kind, ...shape, flowRate });
    this.root.add(...created.meshes);
    if (created.full) this.hidden.push(created.full);
    return created;
  }

  private setStream(pose: EspressoPose, seconds: number, surface: number): void {
    this.tone.value.lerpColors(FIRST_TONE, LAST_TONE, smoothstep(pose.cupCoffee, 0, 1));
    const dripping = pose.streamFlow < DROPS.below;
    const width = dripping ? DROPS.width : lerp(STREAM.minWidth, 1, pose.streamFlow);
    this.stream.setShown(pose.streamFlow > 0).setFlow(STREAM_FLOW.stripes, seconds);
    this.setRipples(pose.streamFlow, seconds);
    this.stream.meshes.forEach((mesh) => mesh.scale.setX(width));
    if (!dripping) {
      this.stream.setLevel(NO_LIMIT).setFloor(surface);
      return;
    }
    const top = NOZZLE_Y - cycleShare(seconds, DROPS.period) ** 2 * (NOZZLE_Y - surface);
    this.stream.setLevel(top).setFloor(Math.max(top - DROPS.lengthM, surface));
  }

  private setRipples(flow: number, seconds: number): void {
    const { landings, wave } = this.pour;
    this.root.updateWorldMatrix(true, false);
    this.root.localToWorld(point.set(GROUP_X, 0, -STREAM.landZ));
    landings.value.setX(point.x).setY(point.z);
    this.root.localToWorld(point.set(GROUP_X, 0, STREAM.landZ));
    landings.value.setZ(point.x).setW(point.z);
    wave.value.set(FULL_TURN * RIPPLE.perSecond * seconds, smoothstep(flow, 0, RIPPLE.fullFlow));
  }

  private setSteam(cupShare: number, level: number, seconds: number): void {
    const strength = STEAM_ALPHA.peak * smoothstep(cupShare, 0, STEAM_ALPHA.full);
    this.steam.begin();
    for (let index = 0; strength > 0 && index < STEAM.count; index += 1) {
      const share = cycleShare(seconds, STEAM.period, hash(index + 31));
      const side = index % 2 === 0 ? -1 : 1;
      const x = CUP_X + side * (STEAM.gap + (hash(index + 37) + share) * STEAM.spread);
      const z = -hash(index + 41) * STEAM.spread;
      const alpha = strength * Math.sin(Math.PI * share);
      this.steam.add(x, level + STEAM.rise * share, z, alpha);
    }
    this.steam.end();
  }
}
