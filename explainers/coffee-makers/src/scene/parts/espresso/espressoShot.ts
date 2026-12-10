import { Color, Vector3 } from 'three';
import type { BufferGeometry, Group, Material, Object3D } from 'three';
import { clamp, lerp, smoothstep } from '@core/math';
import type { EspressoPose } from '../../../ids';
import { ESPRESSO_GEOMETRY } from '../../../model/layout';
import { ESPRESSO_RECIPE } from '../../../model/recipes';
import { FINISHES } from '../../finishes';
import { levelAtVolume, levelTable } from '../../geometry/levels';
import type { Vec3 } from '../../geometry/meshBuilder';
import { mergeGeometries } from '../../geometry/merge';
import { cycleShare, hash } from '../effects/clock';
import { Steam, vapourTexture } from '../effects/steam';
import { Liquid } from '../liquid';
import type { LiquidKind } from '../liquid';
import type { PartContext } from '../context';
import { mottleCrema, toneLiquid } from './espressoShaders';
import { tube } from './plumbing';
import { CUP_COFFEE, CUP_FLOOR_Y, CUP_WALL, SPOUT_BAR, SPOUT_NOZZLE } from './profiles';
import { around, halfAround } from './solids';

const CUP_X = ESPRESSO_GEOMETRY.cup.x;
const GROUP_X = ESPRESSO_GEOMETRY.basket.x;
const NO_LEVEL = -1;
const NO_LIMIT = 10;
const CREMA_SHARE = 0.13;
const NOZZLE_Y = SPOUT_NOZZLE[0][1];
const STREAM = { radius: 0.0017, minWidth: 0.3, top: 0.1405, z: 0.011, landZ: 0.006 } as const;
const STREAM_FLOW = { rate: -6, stripes: 0.6 } as const;
const DROPS = { below: 0.4, period: 0.5, hang: 0.6, lengthM: 0.004, width: 0.7 } as const;
const TONES = [
  { at: 0, color: new Color('#26130a') },
  { at: 0.3, color: new Color('#7a4421') },
  { at: 0.7, color: new Color('#a8692f') },
  { at: 1, color: new Color('#c08b52') },
] as const;
const COFFEE = new Color(FINISHES.coffee.color);
const CREMA = new Color(FINISHES.crema.color);
const tone = new Color();
const STEAM = {
  count: 8,
  sizeM: 0.022,
  period: 3,
  rise: 0.028,
  drift: 0.012,
  gap: 0.009,
  spread: 0.014,
};
const STEAM_ALPHA = { peak: 0.42, from: 0.15, full: 0.6 } as const;

function streamPath(side: number): Vec3[] {
  return [
    [0, STREAM.top, 0],
    [0, SPOUT_BAR.y + 0.001, 0],
    [0, NOZZLE_Y + 0.004, side * STREAM.z],
    [0, NOZZLE_Y, side * STREAM.z],
    [0, CUP_FLOOR_Y, side * STREAM.landZ],
  ];
}

function toneRatio(share: number, target: Vector3): Vector3 {
  const upper = Math.max(
    1,
    TONES.findIndex((stop) => stop.at >= clamp(share, 0, 1)),
  );
  const low = TONES[upper - 1];
  const high = TONES[upper];
  tone.lerpColors(low.color, high.color, clamp((share - low.at) / (high.at - low.at), 0, 1));
  return target.set(tone.r / COFFEE.r, tone.g / COFFEE.g, tone.b / COFFEE.b);
}

export class EspressoShot {
  readonly hidden: Object3D[] = [];
  private readonly context: PartContext;
  private readonly root: Group;
  private readonly cupTable = levelTable(CUP_WALL, (radius) => Math.PI * radius * radius);
  private readonly tone = { value: new Vector3(1, 1, 1) };
  private readonly stream: Liquid;
  private readonly cupCoffee: Liquid;
  private readonly crema: Liquid;
  private readonly steam: Steam;

  constructor(context: PartContext, root: Group) {
    this.context = context;
    this.root = root;
    const back = tube(streamPath(-1), STREAM.radius);
    const both = mergeGeometries([back, tube(streamPath(1), STREAM.radius)]);
    this.stream = this.liquid('coffee', back, both, STREAM_FLOW.rate);
    this.stream.meshes.forEach((mesh) => (mesh.position.x = GROUP_X));
    toneLiquid(this.stream.half.material as Material, this.tone);
    const cupHalf = halfAround(CUP_COFFEE, CUP_X);
    const cupFull = around(CUP_COFFEE, CUP_X);
    this.cupCoffee = this.liquid('coffee', cupHalf, cupFull);
    this.crema = this.liquid('crema', cupHalf.clone(), cupFull.clone());
    mottleCrema(this.crema.half.material as Material);
    mottleCrema(this.cupCoffee.half.material as Material, { coffee: COFFEE, crema: CREMA });
    this.steam = new Steam(
      context,
      'espressoCup',
      STEAM.count,
      STEAM.sizeM,
      vapourTexture(context),
    );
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

  private liquid(
    kind: LiquidKind,
    half: BufferGeometry,
    full: BufferGeometry,
    flowRate = 0,
  ): Liquid {
    const created = new Liquid(this.context, { part: 'espressoCup', kind, half, full, flowRate });
    this.root.add(...created.meshes);
    if (created.full) this.hidden.push(created.full);
    return created;
  }

  private setStream(pose: EspressoPose, seconds: number, surface: number): void {
    toneRatio(pose.cupCoffee, this.tone.value);
    const dripping = pose.streamFlow < DROPS.below;
    const width = dripping ? DROPS.width : lerp(STREAM.minWidth, 1, pose.streamFlow);
    this.stream.setShown(pose.streamFlow > 0).setFlow(STREAM_FLOW.stripes, seconds);
    this.stream.meshes.forEach((mesh) => mesh.scale.setX(width));
    if (!dripping) {
      this.stream.setLevel(NO_LIMIT).setFloor(surface);
      return;
    }
    const share = cycleShare(seconds, DROPS.period);
    if (share < DROPS.hang) {
      this.stream.setLevel(NOZZLE_Y).setFloor(NOZZLE_Y - (DROPS.lengthM * share) / DROPS.hang);
      return;
    }
    const fall = ((share - DROPS.hang) / (1 - DROPS.hang)) ** 2 * (NOZZLE_Y - surface);
    const top = NOZZLE_Y - fall;
    this.stream.setLevel(top).setFloor(Math.max(top - DROPS.lengthM, surface));
  }

  private setSteam(cupShare: number, level: number, seconds: number): void {
    const strength = STEAM_ALPHA.peak * smoothstep(cupShare, STEAM_ALPHA.from, STEAM_ALPHA.full);
    this.steam.begin();
    for (let index = 0; strength > 0 && index < STEAM.count; index += 1) {
      const share = cycleShare(seconds, STEAM.period, hash(index + 31));
      const side = index % 2 === 0 ? -1 : 1;
      const x = CUP_X + side * (STEAM.gap + hash(index + 37) * STEAM.spread + STEAM.drift * share);
      const z = -hash(index + 41) * STEAM.spread;
      const alpha = strength * Math.sin(Math.PI * share);
      this.steam.add(x, level + STEAM.rise * share, z, alpha);
    }
    this.steam.end();
  }
}
