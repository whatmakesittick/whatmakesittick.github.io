import type { Steps } from '@core/scene/pacing';
import {
  DOWNTOWN,
  MARINA_PATH,
  SZR,
  VMR_SITE,
  coastZ,
  isWater,
  nearVdx,
  nearVmr,
  onRoad,
  szrZ,
  waterDistance,
} from './geography';
import type { Plan2 } from './geography';
import { between, pick, seeded } from './random';
import type { Random } from './random';
import { DISTRICTS, PALETTE, STYLE } from './districts';
import type { District, Kind } from './districts';

export const SHAPES = ['block', 'stepped', 'taper', 'prism', 'wall', 'spire', 'palm'] as const;
export type Shape = (typeof SHAPES)[number];

export interface Placement {
  x: number;
  y: number;
  z: number;
  w: number;
  d: number;
  h: number;
  yaw: number;
  style: number;
  color: string;
  lit: number;
}

export interface CityPlan {
  readonly shapes: Record<Shape, Placement[]>;
  readonly flat: Placement[];
  readonly far: Set<Placement>;
  twisted: Plan2;
}

const TOWER_SHAPES: readonly Shape[] = ['block', 'stepped', 'taper', 'prism', 'stepped'];
const CLEAR_ROAD_M = 8;
const CLEAR_WATER_M = 25;
const CLEAR_VDX_M = 70;
const SPIRE_SHARE = 0.3;
const CROWN_SHARE = 0.55;
const MARINA_STEP_M = 62;
const ROW_STEP_M = 64;
const PALM_ROW_STEP_M = 16;

class Builder {
  readonly plan: CityPlan;
  readonly random: Random;
  constructor(random: Random) {
    this.random = random;
    this.plan = {
      shapes: Object.fromEntries(SHAPES.map((shape) => [shape, []])) as unknown as Record<
        Shape,
        Placement[]
      >,
      flat: [],
      far: new Set(),
      twisted: [MARINA_PATH[3][0], MARINA_PATH[3][1] - 200],
    };
  }

  free(x: number, z: number, reach: number): boolean {
    return (
      !onRoad(x, z, reach + CLEAR_ROAD_M) &&
      waterDistance(x, z) > reach + CLEAR_WATER_M &&
      !nearVdx(x, z, reach + CLEAR_VDX_M) &&
      !nearVmr(x, z, VMR_SITE.clear + reach) &&
      Math.hypot(x - DOWNTOWN.x, z - DOWNTOWN.z) > DOWNTOWN.radius + reach
    );
  }

  add(shape: Shape, placement: Omit<Placement, 'y'> & { y?: number }): Placement {
    const item = { y: 0, ...placement };
    this.plan.shapes[shape].push(item);
    return item;
  }

  palm(x: number, z: number): void {
    const h = between(this.random, 7, 12);
    this.add('palm', {
      x,
      z,
      w: h * 0.55,
      d: h * 0.55,
      h,
      yaw: this.random() * 6.3,
      style: STYLE.palm,
      color: pick(this.random, PALETTE.palm),
      lit: 0,
    });
  }

  tower(x: number, z: number, h: number, yaw: number, far = false): void {
    const r = this.random;
    const style = r() < 0.6 ? STYLE.glass : STYLE.fins;
    const shape = pick(r, TOWER_SHAPES);
    const w = between(r, 26, 44);
    const d = shape === 'prism' ? w : between(r, 24, 40);
    const color = pick(r, style === STYLE.glass ? PALETTE.glass : PALETTE.fins);
    const tower = this.add(shape, { x, z, w, d, h, yaw, style, color, lit: between(r, 0.35, 0.8) });
    if (far) this.plan.far.add(tower);
    if (r() < SPIRE_SHARE) {
      const s = this.add('spire', {
        x,
        y: h * (shape === 'block' ? 1 : 0.98),
        z,
        w: 3,
        d: 3,
        h: h * between(r, 0.12, 0.25),
        yaw,
        style: STYLE.plain,
        color: '#d8dde2',
        lit: 0,
      });
      if (far) this.plan.far.add(s);
    } else if (!far && r() < CROWN_SHARE && shape === 'block') {
      this.add('block', {
        x,
        y: h,
        z,
        w: w * 0.5,
        d: d * 0.5,
        h: between(r, 4, 9),
        yaw,
        style: STYLE.mid,
        color: '#c9c4bb',
        lit: 0.2,
      });
    }
  }
}

type Maker = (builder: Builder, centre: Plan2, block: number, district: District) => void;

function villa(b: Builder, [cx, cz]: Plan2, block: number, district: District): void {
  const r = b.random;
  const plot = block / 2;
  for (let i = 0; i < 4; i += 1) {
    const x = cx + ((i % 2) - 0.5) * plot;
    const z = cz + (Math.floor(i / 2) - 0.5) * plot;
    if (r() > district.fill || !b.free(x, z, plot / 2)) continue;
    const w = between(r, 0.42, 0.6) * plot;
    const d = between(r, 0.4, 0.55) * plot;
    const h = between(r, 6.5, 9.5);
    const item = {
      x,
      z,
      w,
      d,
      h,
      yaw: 0,
      style: STYLE.villa,
      color: pick(r, PALETTE.villa),
      lit: between(r, 0.15, 0.4),
    };
    if (!district.detail) {
      b.plan.flat.push({ ...item, y: 0 });
      continue;
    }
    b.add('block', item);
    b.add('wall', {
      x,
      z,
      w: plot - 4,
      d: plot - 4,
      h: 2.2,
      yaw: 0,
      style: STYLE.plain,
      color: item.color,
      lit: 0,
    });
    if (r() < 0.4)
      b.add('block', {
        x: x + w * 0.25,
        y: h,
        z: z - d * 0.2,
        w: w * 0.3,
        d: d * 0.35,
        h: 2.8,
        yaw: 0,
        style: STYLE.villa,
        color: item.color,
        lit: 0.1,
      });
    if (r() < 0.6) b.palm(x - plot * 0.36, z + plot * 0.36);
  }
}

function ware(b: Builder, [cx, cz]: Plan2, block: number, district: District): void {
  const r = b.random;
  const count = r() < 0.5 ? 1 : 2;
  for (let i = 0; i < count; i += 1) {
    const x = cx + (count === 2 ? (i - 0.5) * block * 0.45 : 0);
    const w = between(r, 0.3, 0.8) * block * (count === 2 ? 0.5 : 1);
    const d = between(r, 0.45, 0.8) * block;
    if (r() > district.fill || !b.free(x, cz, Math.max(w, d) / 2)) continue;
    const park = r() < 0.18;
    const item = {
      x,
      z: cz,
      w,
      d,
      h: park ? between(r, 12, 17) : between(r, 7, 12),
      yaw: 0,
      style: park ? STYLE.park : STYLE.ware,
      color: pick(r, PALETTE.ware),
      lit: park ? 0.7 : 0.05,
    };
    if (district.detail) b.add('block', item);
    else b.plan.flat.push({ ...item, y: 0 });
  }
}

function mid(b: Builder, [cx, cz]: Plan2, block: number, district: District): void {
  const r = b.random;
  if (r() < district.towers && b.free(cx, cz, 30)) {
    b.tower(cx, cz, between(r, district.height[0] * 2.2, district.height[1] * 2.6), 0);
    return;
  }
  const split = r() < 0.3 ? 2 : 1;
  for (let i = 0; i < split * split; i += 1) {
    const x = cx + (split === 2 ? ((i % 2) - 0.5) * block * 0.48 : 0);
    const z = cz + (split === 2 ? (Math.floor(i / 2) - 0.5) * block * 0.48 : 0);
    const size = block / split;
    const w = between(r, 0.5, 0.8) * size;
    const d = between(r, 0.45, 0.75) * size;
    if (r() > district.fill || !b.free(x, z, Math.max(w, d) / 2)) continue;
    const roll = r();
    const style = roll < 0.55 ? STYLE.mid : roll < 0.8 ? STYLE.fins : STYLE.glass;
    const palette =
      style === STYLE.glass ? PALETTE.glass : style === STYLE.fins ? PALETTE.fins : PALETTE.mid;
    const h = between(r, district.height[0], district.height[1]) * (0.6 + r() * 0.6);
    const item = b.add('block', {
      x,
      z,
      w,
      d,
      h,
      yaw: 0,
      style,
      color: pick(r, palette),
      lit: between(r, 0.25, 0.6),
    });
    if (r() < 0.3)
      b.add('block', {
        x: x - w * 0.2,
        y: h,
        z,
        w: w * 0.3,
        d: d * 0.4,
        h: 3.2,
        yaw: 0,
        style: STYLE.ware,
        color: '#bdb7ad',
        lit: 0,
      });
    if (district.far) b.plan.far.add(item);
  }
}

function skyline(b: Builder, [cx, cz]: Plan2, block: number, district: District): void {
  const r = b.random;
  if (r() > district.fill) return;
  const x = cx + between(r, -0.3, 0.3) * block;
  const z = cz + between(r, -0.3, 0.3) * block;
  if (b.free(x, z, 30)) b.tower(x, z, between(r, district.height[0], district.height[1]), 0, true);
}

const MAKERS: Readonly<Record<Kind, Maker>> = { villa, ware, mid, skyline };

function* districts(b: Builder): Steps<void> {
  for (const district of DISTRICTS) {
    const { block } = district;
    for (let x = district.x[0] + block / 2; x < district.x[1]; x += block) {
      for (let z = district.z[0] + block / 2; z < district.z[1]; z += block) {
        if (!isWater(x, z) && !onRoad(x, z, 0)) MAKERS[district.kind](b, [x, z], block, district);
      }
      yield;
    }
  }
}

function downtown(b: Builder): void {
  const r = b.random;
  const placed: Plan2[] = [[DOWNTOWN.x, DOWNTOWN.z]];
  for (let tries = 0; tries < 260 && placed.length < 52; tries += 1) {
    const angle = r() * Math.PI * 2;
    const radius = 90 + Math.sqrt(r()) * (DOWNTOWN.radius + 380);
    const x = DOWNTOWN.x + Math.cos(angle) * radius;
    const z = DOWNTOWN.z + Math.sin(angle) * radius * 0.8;
    if (placed.some(([px, pz]) => Math.hypot(px - x, pz - z) < 62) || onRoad(x, z, 30)) continue;
    placed.push([x, z]);
    const fall = 1 - Math.min(radius / (DOWNTOWN.radius + 400), 1) * 0.6;
    b.tower(x, z, between(r, 140, 360) * fall, r() * 0.4);
  }
}

function szrRows(b: Builder): void {
  const r = b.random;
  for (let x = SZR.startX; x < 9600; x += ROW_STEP_M * between(r, 0.85, 1.15)) {
    const lift =
      0.7 + 0.5 * Math.max(Math.exp(-(x - SZR.startX) / 900), Math.exp(-Math.abs(x - 8200) / 900));
    for (const side of [-1, 1]) {
      for (const [setback, scale] of [
        [70, 1],
        [150, 0.55],
      ] as const) {
        const z = szrZ(x) + side * (setback + between(r, -8, 8));
        if (!b.free(x, z, 22) || r() < 0.12) continue;
        b.tower(x, z, between(r, 110, 300) * lift * scale, 0);
      }
    }
  }
}

function marina(b: Builder): void {
  const r = b.random;
  let twisted = false;
  for (let i = 1; i < MARINA_PATH.length; i += 1) {
    const [ax, az] = MARINA_PATH[i - 1];
    const [bx, bz] = MARINA_PATH[i];
    const length = Math.hypot(bx - ax, bz - az);
    const nx = -(bz - az) / length;
    const nz = (bx - ax) / length;
    for (let t = 0; t < length; t += MARINA_STEP_M * between(r, 0.8, 1.2)) {
      for (const side of [-1, 1]) {
        const off = side * between(r, 125, 175);
        const x = ax + ((bx - ax) * t) / length + nx * off;
        const z = az + ((bz - az) * t) / length + nz * off;
        if (z > coastZ(x) - 90 || isWater(x, z) || nearVmr(x, z, VMR_SITE.clear)) continue;
        if (!twisted && i === 3 && side > 0) {
          twisted = true;
          b.plan.twisted = [x, z];
          continue;
        }
        b.tower(x, z, between(r, 150, 400), Math.atan2(nz, nx));
        if (r() < 0.5) b.palm(x - nx * off * 0.45, z - nz * off * 0.45);
      }
    }
  }
}

function beachRow(b: Builder): void {
  const r = b.random;
  for (let x = 7600; x < 10200; x += 70 * between(r, 0.85, 1.2)) {
    const z = coastZ(x) - between(r, 150, 210);
    if (!isWater(x, z) && b.free(x, z, 20)) b.tower(x, z, between(r, 120, 260), -0.37);
    if (x % 3 < 1.6) b.palm(x, coastZ(x) - 95);
  }
}

function palmRows(b: Builder): void {
  for (const [from, to] of [
    [120, 1600],
    [5700, 6900],
  ] as const) {
    for (let x = from; x < to; x += PALM_ROW_STEP_M) {
      b.palm(x, 26);
      b.palm(x + PALM_ROW_STEP_M / 2, -26);
    }
  }
}

export function* planCity(seed: number): Steps<CityPlan> {
  const builder = new Builder(seeded(seed));
  yield* districts(builder);
  downtown(builder);
  szrRows(builder);
  yield;
  marina(builder);
  beachRow(builder);
  palmRows(builder);
  return builder.plan;
}
