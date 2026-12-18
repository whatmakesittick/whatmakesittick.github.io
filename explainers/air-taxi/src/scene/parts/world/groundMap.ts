import { CanvasTexture, LinearMipmapLinearFilter } from 'three';
import type { Steps } from '@core/scene/pacing';
import { toRadians } from '@core/math';
import { SUN_POSITIONS } from '../../../theme';
import { DISTRICTS, STYLE, districtPivot } from './districts';
import type { District } from './districts';
import {
  AIRPORT,
  CREEK,
  DOWNTOWN,
  MARINA_PATH,
  MARINA_WIDTH,
  ROAD_WIDTH,
  SZR,
  coastZ,
  creekCentreX,
  szrZ,
} from './geography';
import type { CityPlan, Placement } from './plan';

export const MAP = { x0: -2800, z0: -7200, size: 14000 } as const;
const SIZE = { main: 2048, soft: 1024 } as const;
const BATCH = 1500;
const SHADOW_MAX_M = 260;
const SHADOW_MIN_HEIGHT_M = 24;
const ARTERIAL_STEP_M = 720;
const SAMPLE_M = 100;
const PAVED: Readonly<Record<string, number>> = { villa: 0.5, ware: 0.8, mid: 0.85, skyline: 0.6 };
const RED = (v: number): string => `rgb(${Math.round(v * 255)},0,0)`;
const GREEN = (v: number): string => `rgb(0,${Math.round(v * 255)},0)`;
const BLUE = (v: number): string => `rgb(0,0,${Math.round(v * 255)})`;

type Pen = CanvasRenderingContext2D;

function sheet(full: number, software: boolean): { canvas: HTMLCanvasElement; pen: Pen | null } {
  const size = software ? full / 2 : full;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const pen = canvas.getContext('2d', { willReadFrequently: software });
  if (pen) {
    pen.fillStyle = '#000';
    pen.fillRect(0, 0, size, size);
    pen.globalCompositeOperation = 'lighter';
    pen.setTransform(
      size / MAP.size,
      0,
      0,
      size / MAP.size,
      -MAP.x0 * (size / MAP.size),
      -MAP.z0 * (size / MAP.size),
    );
    pen.lineCap = 'round';
    pen.lineJoin = 'round';
  }
  return { canvas, pen };
}

function line(
  pen: Pen,
  points: readonly (readonly [number, number])[],
  width: number,
  color: string,
): void {
  pen.strokeStyle = color;
  pen.lineWidth = width;
  pen.beginPath();
  points.forEach(([x, z], i) => (i ? pen.lineTo(x, z) : pen.moveTo(x, z)));
  pen.stroke();
}

function sampled(from: number, to: number, at: (x: number) => number): [number, number][] {
  const points: [number, number][] = [];
  for (let x = from; x <= to; x += SAMPLE_M) points.push([x, at(x)]);
  return points;
}

function rect(pen: Pen, p: Placement, grow: number, color: string): void {
  pen.save();
  pen.translate(p.x, p.z);
  pen.rotate(-p.yaw);
  pen.fillStyle = color;
  pen.fillRect(-p.w / 2 - grow, -p.d / 2 - grow, p.w + 2 * grow, p.d + 2 * grow);
  pen.restore();
}

function turn(pen: Pen, district: District): void {
  const [px, pz] = districtPivot(district);
  pen.translate(px, pz);
  pen.rotate(-(district.angle ?? 0));
  pen.translate(-px, -pz);
}

function paintWater(pen: Pen): void {
  const top = coastZ(creekCentreX(0)) + 400;
  const reach: [number, number][] = [];
  for (let z = CREEK.endZ; z <= top; z += SAMPLE_M) reach.push([creekCentreX(z), z]);
  line(pen, reach, CREEK.width, RED(1));
  pen.fillStyle = RED(1);
  pen.beginPath();
  pen.arc(creekCentreX(CREEK.endZ), CREEK.endZ, CREEK.lagoon, 0, Math.PI * 2);
  pen.fill();
  line(pen, MARINA_PATH, MARINA_WIDTH, RED(1));
}

function paintRoads(pen: Pen): void {
  const end = MAP.x0 + MAP.size;
  line(pen, sampled(MAP.x0, end, szrZ), ROAD_WIDTH.szr, GREEN(1));
  line(
    pen,
    [
      [0, 0],
      [7000, 0],
    ],
    ROAD_WIDTH.route,
    GREEN(1),
  );
  line(
    pen,
    sampled(CREEK.x, end, (x) => szrZ(x) - 1050),
    ROAD_WIDTH.arterial * 1.6,
    GREEN(1),
  );
  line(
    pen,
    sampled(MAP.x0, end, (x) => coastZ(x) - 320),
    ROAD_WIDTH.arterial,
    GREEN(0.9),
  );
  line(
    pen,
    [
      [AIRPORT.x[0], AIRPORT.runway],
      [AIRPORT.x[1], AIRPORT.runway],
    ],
    60,
    GREEN(0.85),
  );
  line(
    pen,
    [
      [AIRPORT.x[0], AIRPORT.runway + 140],
      [AIRPORT.x[1], AIRPORT.runway + 140],
    ],
    24,
    GREEN(0.6),
  );
  for (let x = MAP.x0 + ARTERIAL_STEP_M / 2; x < end; x += ARTERIAL_STEP_M)
    line(
      pen,
      [
        [x, MAP.z0],
        [x + 300, coastZ(x) - 60],
      ],
      ROAD_WIDTH.arterial,
      GREEN(0.9),
    );
  DISTRICTS.forEach((district) => {
    const { x, z, block } = district;
    pen.save();
    turn(pen, district);
    for (let gx = x[0]; gx <= x[1]; gx += block)
      line(
        pen,
        [
          [gx, z[0]],
          [gx, z[1]],
        ],
        ROAD_WIDTH.street,
        GREEN(0.38),
      );
    for (let gz = z[0]; gz <= z[1]; gz += block)
      line(
        pen,
        [
          [x[0], gz],
          [x[1], gz],
        ],
        ROAD_WIDTH.street,
        GREEN(0.38),
      );
    pen.restore();
  });
}

function paintAreas(pen: Pen): void {
  DISTRICTS.forEach((district) => {
    const { kind, x, z } = district;
    pen.save();
    turn(pen, district);
    pen.fillStyle = BLUE(PAVED[kind]);
    pen.fillRect(x[0], z[0], x[1] - x[0], z[1] - z[0]);
    pen.restore();
  });
  pen.fillStyle = BLUE(0.9);
  pen.fillRect(
    AIRPORT.x[0],
    AIRPORT.z[0],
    AIRPORT.x[1] - AIRPORT.x[0],
    AIRPORT.z[1] - AIRPORT.z[0],
  );
  pen.fillRect(SZR.startX, SZR.z - 320, 9600 - SZR.startX, 640);
  pen.beginPath();
  pen.arc(DOWNTOWN.x, DOWNTOWN.z, DOWNTOWN.radius + 500, 0, Math.PI * 2);
  pen.fill();
  line(pen, MARINA_PATH, 700, BLUE(0.85));
}

function shadowOf(
  pen: Pen,
  p: Placement,
  reach: number,
  [dx, dz]: readonly [number, number],
): void {
  const length = Math.min(p.h * reach, SHADOW_MAX_M);
  line(
    pen,
    [
      [p.x, p.z],
      [p.x + dx * length, p.z + dz * length],
    ],
    (p.w + p.d) / 2,
    RED(0.85),
  );
}

function* paintPlacements(main: Pen | null, soft: Pen | null, plan: CityPlan): Steps<void> {
  const sun = SUN_POSITIONS.light;
  const reach = 1 / Math.tan(toRadians(sun.elevationDeg));
  const away = [
    -Math.cos(toRadians(sun.azimuthDeg)),
    -Math.sin(toRadians(sun.azimuthDeg)),
  ] as const;
  const all = [
    ...plan.flat,
    ...plan.shapes.block,
    ...plan.shapes.stepped,
    ...plan.shapes.taper,
    ...plan.shapes.prism,
  ];
  for (let i = 0; i < all.length; i += 1) {
    const p = all[i];
    if (p.y > 0) continue;
    if (main) rect(main, p, 0, BLUE(1));
    if (soft) {
      if (p.h >= SHADOW_MIN_HEIGHT_M) shadowOf(soft, p, reach, away);
      if (p.style === STYLE.villa) rect(soft, p, 5, GREEN(0.75));
    }
    if (i % BATCH === 0) yield;
  }
  plan.shapes.palm.forEach((p) => soft && rect(soft, { ...p, w: 8, d: 8 }, 0, GREEN(0.6)));
}

export interface GroundMaps {
  readonly main: CanvasTexture;
  readonly soft: CanvasTexture;
}

function texture(canvas: HTMLCanvasElement): CanvasTexture {
  const map = new CanvasTexture(canvas);
  map.flipY = false;
  map.minFilter = LinearMipmapLinearFilter;
  map.anisotropy = 4;
  return map;
}

export function* paintGround(plan: CityPlan, software: boolean): Steps<GroundMaps> {
  const main = sheet(SIZE.main, software);
  const soft = sheet(SIZE.soft, software);
  if (main.pen) paintWater(main.pen);
  yield;
  if (main.pen) paintRoads(main.pen);
  yield;
  if (soft.pen) paintAreas(soft.pen);
  yield* paintPlacements(main.pen, soft.pen, plan);
  return { main: texture(main.canvas), soft: texture(soft.canvas) };
}
