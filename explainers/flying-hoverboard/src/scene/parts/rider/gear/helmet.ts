import { BufferAttribute, BufferGeometry, Vector3 } from 'three';
import type { Figure } from '@core/figure';
import { FULL_TURN, toRadians } from '@core/math';
import { AXES } from '../stance/measure';

type Profile = readonly (readonly [inset: number, height: number])[];

const COLUMNS = 72;
const SHELL_ROWS = 30;
const PAD_COLUMNS = 96;
const DENSE = 720;
const LENS_ROWS = 5;
const RIM_STEPS = 9;
const SKIRT_ROWS = 4;
const FIT_PASSES = 6;
const MIN_POLAR = 1e-4;
const HALF = 0.5;
const STRAP_POWER = 12;
const RIM_TURN = (FULL_TURN * 3) / 4;
const FRAME_SHAPE: Profile = [
  [0, 0],
  [0, 0.7],
  [0.2, 0.96],
  [HALF, 1],
  [0.8, 0.94],
  [1, 0.78],
];
const CHIN_SHAPE: Profile = [
  [0, 0],
  [0, 0.75],
  [0.4, 1],
];

export const HELMET = {
  clearM: 0.021,
  forwardM: 0.008,
  cutFrontRad: toRadians(152),
  cutBackRad: toRadians(136),
  rimM: 0.0055,
  neckRadiusM: 0.064,
  neckDropM: 0.088,
  neckShiftM: -0.012,
  eyeRad: toRadians(91),
  goggleWideRad: toRadians(70),
  goggleTallRad: toRadians(17),
  gogglePower: 5,
  noseNotchRad: toRadians(7),
  noseWidthRad: 0.32,
  frameWideM: 0.011,
  frameM: 0.017,
  lensM: 0.011,
  lensBulgeM: 0.006,
  strapTallRad: toRadians(5.5),
  strapM: 0.0035,
  strapOverlapRad: toRadians(6),
  chinRad: toRadians(129),
  chinWideRad: toRadians(80),
  chinTallRad: toRadians(19),
  chinPower: 3,
  chinM: 0.011,
  chinFloorRad: toRadians(3.5),
  ventRad: toRadians(36),
  ventSpreadRad: toRadians(21),
  ventWideRad: toRadians(4.2),
  ventTallRad: toRadians(13),
  ventPower: 5,
  ventLipM: 0.004,
  ventRimM: 0.0035,
  ventFloorM: 0.0012,
  mouthSpreadRad: toRadians(11),
  mouthWideRad: toRadians(2.6),
  mouthTallRad: toRadians(7),
} as const;

interface Pad {
  readonly polar: number;
  readonly azimuth: number;
  readonly wide: number;
  readonly tall: number;
  readonly power: number;
  readonly notch?: number;
  readonly floor?: number;
}

function cutAt(azimuth: number): number {
  const front = (1 + Math.cos(azimuth)) / 2;
  return HELMET.cutBackRad + (HELMET.cutFrontRad - HELMET.cutBackRad) * front * front;
}

function direction(polar: number, azimuth: number, out: Vector3): Vector3 {
  const s = Math.sin(polar);
  return out.set(s * Math.sin(azimuth), Math.cos(polar), s * Math.cos(azimuth));
}

export class HelmetShape {
  readonly centre: Vector3;
  private readonly semi = [0, 0, 0, 0, 0];
  private readonly scratch = new Vector3();

  constructor(figure: Figure, head: Float32Array, centre: Vector3) {
    this.centre = centre.clone().setZ(centre.z + HELMET.forwardM);
    const points: Vector3[] = [];
    for (let v = 0; v < figure.vertexCount; v++) {
      if (head[v] < HALF) continue;
      const p = new Vector3().fromArray(figure.positions, v * AXES).sub(this.centre);
      if (Math.acos(p.y / p.length()) > cutAt(Math.atan2(p.x, p.z))) continue;
      points.push(p);
      [Math.abs(p.x), p.y, -p.y, p.z, -p.z].forEach((reach, k) => {
        this.semi[k] = Math.max(this.semi[k], reach);
      });
    }
    for (let pass = 0; pass < FIT_PASSES; pass++) points.forEach((p) => this.grow(p));
    const outside = Math.max(...points.map((p) => Math.sqrt(this.spread(p))));
    this.semi.forEach((a, k) => (this.semi[k] = a * Math.max(outside, 1) + HELMET.clearM));
  }

  radius(polar: number, azimuth: number): number {
    return 1 / Math.sqrt(this.spread(direction(polar, azimuth, this.scratch)));
  }

  point(polar: number, azimuth: number, offset: number, out: number[]): void {
    const r = this.radius(polar, azimuth) + offset;
    direction(polar, azimuth, this.scratch).multiplyScalar(r).add(this.centre);
    out.push(this.scratch.x, this.scratch.y, this.scratch.z);
  }

  normal(point: Vector3, out: Vector3): Vector3 {
    const [x, y, z] = this.axesOf(point.sub(this.centre));
    return out.set(point.x / (x * x), point.y / (y * y), point.z / (z * z)).normalize();
  }

  private axesOf(p: Vector3): [number, number, number] {
    const [x, up, down, front, back] = this.semi;
    return [x, p.y > 0 ? up : down, p.z > 0 ? front : back];
  }

  private spread(p: Vector3): number {
    const [x, y, z] = this.axesOf(p);
    return (p.x / x) ** 2 + (p.y / y) ** 2 + (p.z / z) ** 2;
  }

  private grow(p: Vector3): void {
    const spread = this.spread(p);
    if (spread <= 1) return;
    const [x, y, z] = this.axesOf(p);
    const slots = [0, p.y > 0 ? 1 : 2, p.z > 0 ? 3 : 4];
    [p.x / x, p.y / y, p.z / z].forEach((share, k) => {
      this.semi[slots[k]] *= spread ** ((share * share) / spread);
    });
  }
}

class Sheet {
  readonly points: number[] = [];
  readonly index: number[] = [];

  grid(rows: number, columns: number, at: (r: number, c: number, out: number[]) => void): void {
    const base = this.points.length / AXES;
    for (let r = 0; r < rows; r++) for (let c = 0; c < columns; c++) at(r, c, this.points);
    for (let r = 0; r < rows - 1; r++) {
      for (let c = 0; c < columns; c++) {
        const a = base + r * columns + c;
        const b = base + r * columns + ((c + 1) % columns);
        this.index.push(a, a + columns, b, b, a + columns, b + columns);
      }
    }
  }

  geometry(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(this.points), AXES));
    geometry.setIndex(this.index);
    geometry.computeVertexNormals();
    return geometry;
  }
}

function azimuthAt(column: number, columns: number): number {
  return (column / columns) * FULL_TURN - Math.PI;
}

function superellipse(angle: number, power: number): [number, number] {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return [Math.sign(c) * Math.abs(c) ** (2 / power), Math.sign(s) * Math.abs(s) ** (2 / power)];
}

function outline(p: Pad, across: number, scale: number): [number, number][] {
  const dense = Array.from({ length: DENSE + 1 }, (_, k) =>
    superellipse((k / DENSE) * FULL_TURN, p.power),
  );
  const lengths = [0];
  for (let k = 1; k <= DENSE; k++) {
    const dx = (dense[k][0] - dense[k - 1][0]) * p.wide * across;
    const dy = (dense[k][1] - dense[k - 1][1]) * p.tall * scale;
    lengths.push(lengths[k - 1] + Math.hypot(dx, dy));
  }
  let k = 0;
  return Array.from({ length: PAD_COLUMNS }, (_, c) => {
    const goal = (c / PAD_COLUMNS) * lengths[DENSE];
    while (lengths[k + 1] < goal) k++;
    const t = (goal - lengths[k]) / (lengths[k + 1] - lengths[k]);
    const [a, b] = [dense[k], dense[k + 1]];
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  });
}

function pad(sheet: Sheet, shape: HelmetShape, p: Pad, profile: Profile): void {
  const scale = shape.radius(p.polar, p.azimuth);
  const across = scale * Math.sin(p.polar);
  const ring = outline(p, across, scale);
  sheet.grid(profile.length, PAD_COLUMNS, (r, c, out) => {
    const [inset, height] = profile[r];
    const [x, y] = ring[c];
    const tall = Math.max(p.tall - inset / scale, 0);
    const azimuth = p.azimuth + x * Math.max(p.wide - inset / across, 0);
    const notch = (p.notch ?? 0) * Math.exp(-((azimuth / HELMET.noseWidthRad) ** 2));
    let polar = p.polar + y * tall - (notch * Math.max(y, 0) * tall) / p.tall;
    if (p.floor !== undefined) polar = Math.min(polar, cutAt(azimuth) - p.floor);
    shape.point(polar, azimuth, height, out);
  });
}

function shell(sheet: Sheet, shape: HelmetShape): void {
  sheet.grid(SHELL_ROWS + 1, COLUMNS, (r, c, out) => {
    const azimuth = azimuthAt(c, COLUMNS);
    shape.point(Math.max((cutAt(azimuth) * r) / SHELL_ROWS, MIN_POLAR), azimuth, 0, out);
  });
}

function rim(sheet: Sheet, shape: HelmetShape): void {
  sheet.grid(RIM_STEPS, COLUMNS, (r, c, out) => {
    const azimuth = azimuthAt(c, COLUMNS);
    const cut = cutAt(azimuth);
    const turn = (RIM_TURN * r) / (RIM_STEPS - 1);
    const along = -HELMET.rimM * Math.cos(turn);
    shape.point(
      cut + along / shape.radius(cut, azimuth),
      azimuth,
      HELMET.rimM * Math.sin(turn),
      out,
    );
  });
}

function skirt(sheet: Sheet, shape: HelmetShape): void {
  const h = HELMET;
  const edge: number[] = [];
  const ring = new Vector3();
  sheet.grid(SKIRT_ROWS, COLUMNS, (r, c, out) => {
    const azimuth = azimuthAt(c, COLUMNS);
    edge.length = 0;
    shape.point(cutAt(azimuth), azimuth, -h.rimM, edge);
    ring
      .set(Math.sin(azimuth), 0, Math.cos(azimuth))
      .multiplyScalar(h.neckRadiusM)
      .add(shape.centre)
      .add({ x: 0, y: -h.neckDropM, z: h.neckShiftM });
    const share = r / (SKIRT_ROWS - 1);
    for (let a = 0; a < AXES; a++) out.push(edge[a] + (ring.getComponent(a) - edge[a]) * share);
  });
}

function vent(lips: Sheet, slots: Sheet, shape: HelmetShape, at: Pad, base: number): void {
  const { ventLipM: lip, ventRimM: edge, ventFloorM: floor } = HELMET;
  pad(lips, shape, at, [
    [0, base],
    [0, base + lip * HALF],
    [edge * HALF, base + lip],
    [edge, base + lip * HALF],
    [edge, base + floor],
  ]);
  pad(slots, shape, at, [
    [edge, base + floor],
    [at.tall * shape.radius(at.polar, at.azimuth), base + floor],
  ]);
}

function goggles(frame: Sheet, lens: Sheet, strap: Sheet, shape: HelmetShape): void {
  const h = HELMET;
  const at: Pad = {
    polar: h.eyeRad,
    azimuth: 0,
    wide: h.goggleWideRad,
    tall: h.goggleTallRad,
    power: h.gogglePower,
    notch: h.noseNotchRad,
  };
  const f = h.frameWideM;
  pad(frame, shape, at, [
    ...FRAME_SHAPE.map(([inset, height]): [number, number] => [inset * f, height * h.frameM]),
    [f, h.lensM],
  ]);
  const closing = h.goggleTallRad * shape.radius(at.polar, at.azimuth);
  const rows = Array.from({ length: LENS_ROWS + 1 }, (_, k): [number, number] => {
    const share = k / LENS_ROWS;
    return [f + (closing - f) * share, h.lensM + h.lensBulgeM * (1 - (1 - share) ** 2)];
  });
  pad(lens, shape, at, rows);
  pad(
    strap,
    shape,
    {
      ...at,
      azimuth: Math.PI,
      wide: Math.PI - h.goggleWideRad + h.strapOverlapRad,
      tall: h.strapTallRad,
      power: STRAP_POWER,
      notch: 0,
    },
    [
      [0, 0],
      [0, h.strapM],
      [h.strapTallRad * shape.radius(h.eyeRad, Math.PI), h.strapM],
    ],
  );
}

function chin(guard: Sheet, slots: Sheet, shape: HelmetShape): void {
  const h = HELMET;
  const at: Pad = {
    polar: h.chinRad,
    azimuth: 0,
    wide: h.chinWideRad,
    tall: h.chinTallRad,
    power: h.chinPower,
    floor: h.chinFloorRad,
  };
  const closing = h.chinTallRad * shape.radius(at.polar, at.azimuth);
  pad(guard, shape, at, [
    ...CHIN_SHAPE.map(([inset, height]): [number, number] => [inset * h.chinM, height * h.chinM]),
    [closing, h.chinM],
  ]);
  [-1, 0, 1].forEach((k) =>
    vent(
      guard,
      slots,
      shape,
      {
        polar: h.chinRad,
        azimuth: k * h.mouthSpreadRad,
        wide: h.mouthWideRad,
        tall: h.mouthTallRad,
        power: h.ventPower,
      },
      h.chinM,
    ),
  );
}

export interface HelmetGeometries {
  readonly helmet: BufferGeometry;
  readonly trim: BufferGeometry;
  readonly lens: BufferGeometry;
  readonly strap: BufferGeometry;
}

export function helmetGeometries(shape: HelmetShape): HelmetGeometries {
  const body = new Sheet();
  const trim = new Sheet();
  const lens = new Sheet();
  const strap = new Sheet();
  shell(body, shape);
  const shellCount = body.points.length / AXES;
  rim(trim, shape);
  skirt(body, shape);
  chin(body, trim, shape);
  [-1, 0, 1].forEach((side) =>
    vent(
      body,
      trim,
      shape,
      {
        polar: HELMET.ventRad,
        azimuth: side * HELMET.ventSpreadRad,
        wide: HELMET.ventWideRad / Math.sin(HELMET.ventRad),
        tall: HELMET.ventTallRad,
        power: HELMET.ventPower,
      },
      0,
    ),
  );
  goggles(trim, lens, strap, shape);
  const helmet = body.geometry();
  const normals = helmet.getAttribute('normal');
  const point = new Vector3();
  const normal = new Vector3();
  for (let v = 0; v < shellCount; v++) {
    shape.normal(point.fromArray(body.points, v * AXES), normal);
    normals.setXYZ(v, normal.x, normal.y, normal.z);
  }
  return { helmet, trim: trim.geometry(), lens: lens.geometry(), strap: strap.geometry() };
}
