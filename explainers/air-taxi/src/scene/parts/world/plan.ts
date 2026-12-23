import { seededRandom } from '@core/random';
import type { Random } from '@core/random';
import type { Steps } from '@core/scene/pacing';
import {
  AIRPORT,
  DOWNTOWN,
  MARINA_PATH,
  MARINA_WIDTH,
  PROMENADE_M,
  SZR,
  VMR_SITE,
  coastZ,
  isWater,
  nearVdx,
  nearVmr,
  onRoad,
  onVmrPlaza,
  ROAD_WIDTH,
  szrZ,
  waterDistance,
} from './geography';
import type { Plan2 } from './geography';
import { between, pick } from './random';
import { DISTRICTS, PALETTE, STYLE, districtPivot } from './districts';
import type { District, Kind } from './districts';

export const SHAPES = [
  'block',
  'stepped',
  'taper',
  'prism',
  'wall',
  'spire',
  'palm',
  'jet',
] as const;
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
const VMR_LOW_CLEAR_M = 8;
const SPIRE_SHARE = 0.3;
const CROWN_SHARE = 0.55;
const MARINA_STEP_M = 46;
const QUAY_PALM_M = MARINA_WIDTH / 2 + PROMENADE_M - 4;
const QUAY_PALM_STEP_M = 17;
const YACHT = { step: 15, from: 0, to: 0.7, colors: ['#f4f3ef', '#e9e7e1', '#dfe3e6'] } as const;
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

  private frame = { x: 0, z: 0, yaw: 0 };

  enter(pivot: Plan2, yaw: number): void {
    this.frame = { x: pivot[0], z: pivot[1], yaw };
  }

  world(x: number, z: number): Plan2 {
    const { yaw } = this.frame;
    if (!yaw) return [x, z];
    const u = x - this.frame.x;
    const v = z - this.frame.z;
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    return [this.frame.x + u * c + v * s, this.frame.z - u * s + v * c];
  }

  placed(placement: Omit<Placement, 'y'> & { y?: number }): Placement {
    const [x, z] = this.world(placement.x, placement.z);
    return { y: 0, ...placement, x, z, yaw: placement.yaw + this.frame.yaw };
  }

  flat(placement: Omit<Placement, 'y'>): void {
    this.plan.flat.push(this.placed(placement));
  }

  free(localX: number, localZ: number, reach: number): boolean {
    const [x, z] = this.world(localX, localZ);
    return (
      !onRoad(x, z, reach + CLEAR_ROAD_M) &&
      waterDistance(x, z) > reach + CLEAR_WATER_M &&
      !nearVdx(x, z, reach + CLEAR_VDX_M) &&
      !onVmrPlaza(x, z, VMR_LOW_CLEAR_M + reach) &&
      Math.hypot(x - DOWNTOWN.x, z - DOWNTOWN.z) > DOWNTOWN.radius + reach
    );
  }

  add(shape: Shape, placement: Omit<Placement, 'y'> & { y?: number }): Placement {
    const item = this.placed(placement);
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
    if (nearVmr(x, z, VMR_SITE.clear)) return;
    const r = this.random;
    const style = r() < 0.6 ? STYLE.glass : STYLE.fins;
    const shape = pick(r, TOWER_SHAPES);
    const w = between(r, 26, 44);
    const d = shape === 'prism' ? w : between(r, 24, 40);
    const color = pick(r, style === STYLE.glass ? PALETTE.glass : PALETTE.fins);
    const tower = this.add(shape, {
      x,
      z,
      w,
      d,
      h,
      yaw,
      style,
      color,
      lit: between(r, 0.12, 0.45),
    });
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
  if (r() < district.towers && b.free(cx, cz, block / 2)) {
    const [low, high] = district.height;
    b.add('block', {
      x: cx,
      z: cz,
      w: block * between(r, 0.45, 0.7),
      d: block * between(r, 0.4, 0.6),
      h: between(r, low, high),
      yaw: 0,
      style: r() < 0.6 ? STYLE.mid : STYLE.fins,
      color: pick(r, PALETTE.mid),
      lit: between(r, 0.1, 0.3),
    });
    return;
  }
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
      b.flat(item);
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

const WARE_MIXED = { height: [14, 32] as const, towers: 0, fill: 1 };

function wareExtras(b: Builder, item: Placement): void {
  const r = b.random;
  for (let k = r() < 0.5 ? 1 : 2; k > 0; k -= 1) {
    b.add('block', {
      x: item.x + between(r, -0.3, 0.3) * item.w,
      y: item.h,
      z: item.z + between(r, -0.3, 0.3) * item.d,
      w: between(r, 3, 6),
      d: between(r, 2.5, 4),
      h: between(r, 1.6, 2.6),
      yaw: 0,
      style: STYLE.ware,
      color: '#b9b6b0',
      lit: 0,
    });
  }
  if (r() < 0.45)
    b.add('block', {
      x: item.x,
      y: 3.8,
      z: item.z + item.d / 2 + 1.6,
      w: item.w * between(r, 0.4, 0.8),
      d: 3.2,
      h: 0.3,
      yaw: 0,
      style: STYLE.plain,
      color: '#e0dbd0',
      lit: 0,
    });
  if (r() < 0.3) b.palm(item.x + item.w / 2 + 5, item.z + item.d / 2 + 5);
}

function ware(b: Builder, centre: Plan2, block: number, district: District): void {
  const r = b.random;
  if (district.detail && r() < 0.14 && centre[1] > 0) {
    mid(b, centre, block, { ...district, ...WARE_MIXED });
    return;
  }
  const [cx, cz] = centre;
  const count = r() < 0.5 ? 1 : 2;
  for (let i = 0; i < count; i += 1) {
    const x = cx + (count === 2 ? (i - 0.5) * block * 0.45 : 0);
    const w = between(r, 0.3, 0.8) * block * (count === 2 ? 0.5 : 1);
    const d = between(r, 0.45, 0.8) * block;
    if (r() > district.fill || !b.free(x, cz, Math.max(w, d) / 2)) continue;
    const park = r() < 0.18;
    const item = {
      x,
      y: 0,
      z: cz,
      w,
      d,
      h: park ? between(r, 12, 17) : between(r, 7, 12),
      yaw: 0,
      style: park ? STYLE.park : STYLE.ware,
      color: pick(r, PALETTE.ware),
      lit: park ? 0.7 : 0.05,
    };
    if (!district.detail) {
      b.flat(item);
      continue;
    }
    b.add('block', item);
    if (!park) wareExtras(b, item);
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
    b.enter(districtPivot(district), district.angle ?? 0);
    for (let x = district.x[0] + block / 2; x < district.x[1]; x += block) {
      for (let z = district.z[0] + block / 2; z < district.z[1]; z += block) {
        const [wx, wz] = b.world(x, z);
        if (!isWater(wx, wz) && !onRoad(wx, wz, 0))
          MAKERS[district.kind](b, [x, z], block, district);
      }
      yield;
    }
  }
  b.enter([0, 0], 0);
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

const TOWER_GAP_M = 42;

function marinaTower(b: Builder, x: number, z: number): boolean {
  const crowded = (['block', 'stepped', 'taper', 'prism'] as const).some((shape) =>
    b.plan.shapes[shape].some((p) => p.h > 60 && Math.hypot(p.x - x, p.z - z) < TOWER_GAP_M),
  );
  return (
    !crowded && z < coastZ(x) - 90 && !onRoad(x, z, 24) && waterDistance(x, z) > PROMENADE_M + 16
  );
}

function yacht(b: Builder, x: number, z: number, yaw: number): void {
  const r = b.random;
  const w = between(r, 14, 24);
  const color = pick(r, YACHT.colors);
  const hull = { x, y: 0.2, z, w, d: w * 0.26, h: 2.2, yaw, style: STYLE.plain, color, lit: 0 };
  b.add('block', hull);
  b.add('block', { ...hull, y: 2.4, w: w * 0.5, d: hull.d * 0.75, h: 1.6, style: STYLE.mid });
}

function marina(b: Builder): void {
  const r = b.random;
  VMR_SITE.gate.forEach(([dx, dz]) => {
    const [x, z] = [VMR_SITE.x + dx, dz];
    if (marinaTower(b, x, z)) b.tower(x, z, between(r, 190, 320), between(r, -0.3, 0.3));
  });
  let twisted = false;
  for (let i = 1; i < MARINA_PATH.length; i += 1) {
    const [ax, az] = MARINA_PATH[i - 1];
    const [bx, bz] = MARINA_PATH[i];
    const length = Math.hypot(bx - ax, bz - az);
    const nx = -(bz - az) / length;
    const nz = (bx - ax) / length;
    const at = (t: number, off: number): Plan2 => [
      ax + ((bx - ax) * t) / length + nx * off,
      az + ((bz - az) * t) / length + nz * off,
    ];
    for (let t = 0; t < length; t += MARINA_STEP_M * between(r, 0.8, 1.2)) {
      for (const side of [-1, 1]) {
        const back = r() < 0.45;
        const [x, z] = at(t, side * (back ? between(r, 230, 300) : between(r, 112, 140)));
        if (!marinaTower(b, x, z)) continue;
        if (!twisted && i === 3 && side > 0) {
          twisted = true;
          b.plan.twisted = [x, z];
          continue;
        }
        b.tower(x, z, between(r, 150, 400) * (back ? 0.7 : 1), Math.atan2(nz, nx));
      }
    }
    for (let t = 0; t < length; t += QUAY_PALM_STEP_M)
      for (const side of [-1, 1]) {
        const [x, z] = at(t, side * QUAY_PALM_M);
        if (!isWater(x, z) && !onRoad(x, z, 3) && z < coastZ(x) - 20) b.palm(x, z);
      }
    if (i < MARINA_PATH.length - 2) continue;
    for (let t = length * YACHT.from; t < length * YACHT.to; t += YACHT.step) {
      if (r() < 0.25) continue;
      const [x, z] = at(t, -(MARINA_WIDTH / 2 - 13));
      yacht(b, x, z, Math.atan2(-nz, nx));
    }
  }
}

function beachRow(b: Builder): void {
  const r = b.random;
  for (let x = 7400; x < 10200; x += 70 * between(r, 0.85, 1.2)) {
    const z = coastZ(x) - between(r, 150, 210);
    if (!isWater(x, z) && b.free(x, z, 20)) b.tower(x, z, between(r, 120, 260), -0.37);
    if (x % 3 < 1.6 && !isWater(x, coastZ(x) - 95)) b.palm(x, coastZ(x) - 95);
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

const CAR = {
  spacing: 6.5,
  chance: 0.22,
  reach: 450,
  depth: 650,
  length: 4.4,
  width: 1.8,
  height: 1.45,
} as const;

function carAt(b: Builder, x: number, z: number, yaw: number): void {
  const r = b.random;
  if (
    Math.abs(z) > CAR.depth ||
    r() > CAR.chance ||
    waterDistance(x, z) < PROMENADE_M + 3 ||
    onRoad(x, z, 2) ||
    nearVdx(x, z, 8) ||
    onVmrPlaza(x, z, 2)
  )
    return;
  b.add('block', {
    x,
    z,
    w: CAR.length,
    d: CAR.width,
    h: CAR.height,
    yaw,
    style: STYLE.plain,
    color: pick(r, PALETTE.car),
    lit: 0,
  });
}

function parkedCars(b: Builder): void {
  for (const district of DISTRICTS) {
    if (!district.detail) continue;
    const { x, z, block } = district;
    const kerb = ROAD_WIDTH.street / 2 - 1.1;
    for (let gx = x[0]; gx <= x[1]; gx += block) {
      if (Math.abs(gx) > CAR.reach && Math.abs(gx - VMR_SITE.x) > CAR.reach) continue;
      for (let gz = z[0]; gz < z[1]; gz += CAR.spacing)
        [-kerb, kerb].forEach((o) => carAt(b, gx + o, gz, Math.PI / 2));
    }
    for (let gz = z[0]; gz <= z[1]; gz += block) {
      for (let gx = Math.max(x[0], -CAR.reach); gx < Math.min(x[1], CAR.reach); gx += CAR.spacing)
        [-kerb, kerb].forEach((o) => carAt(b, gx, gz + o, 0));
    }
  }
}

const PIERS_X = [-1500, -1100, -700, -300] as const;
const JET_M = 62;

function airport(b: Builder): void {
  const terminal = AIRPORT.terminal;
  b.add('block', {
    x: -1000,
    z: terminal + 60,
    w: 1500,
    d: 110,
    h: 24,
    yaw: 0,
    style: STYLE.glass,
    color: PALETTE.glass[3],
    lit: 0.6,
  });
  PIERS_X.forEach((x) => {
    b.add('block', {
      x,
      z: terminal - 120,
      w: 36,
      d: 240,
      h: 14,
      yaw: 0,
      style: STYLE.glass,
      color: PALETTE.glass[0],
      lit: 0.6,
    });
    for (const side of [-1, 1])
      for (const stand of [-70, 40])
        b.add('jet', {
          x: x + side * 58,
          z: terminal - 120 + stand,
          w: JET_M,
          d: JET_M,
          h: JET_M,
          yaw: side > 0 ? Math.PI : 0,
          style: STYLE.plain,
          color: '#eef0f2',
          lit: 0,
        });
  });
}

export function* planCity(seed: number): Steps<CityPlan> {
  const builder = new Builder(seededRandom(seed));
  yield* districts(builder);
  downtown(builder);
  szrRows(builder);
  yield;
  marina(builder);
  beachRow(builder);
  palmRows(builder);
  VMR_SITE.planters.forEach(([x, z]) => builder.palm(VMR_SITE.x + x, z));
  parkedCars(builder);
  airport(builder);
  return builder.plan;
}
