import { BufferAttribute, BufferGeometry } from 'three';
import { FULL_TURN, lerp, smoothstep, toDegrees, toRadians, wrapInto } from '@core/math';
import { seededRandom } from '@core/random';
import type { Steps } from '@core/scene/pacing';
import { curveDropM, heightAngleDeg, STANDPOINT } from '../../../model';
import type { StraitGrid } from '../../geometry/straitData';
import { TOWER_AT } from '../shaders/shade';
import type { Noise } from './noise';

const AXES = 3;
const FAR_FROM_M = 640;
const HORIZON_DEG = -0.115;
const HIDDEN_BY_DEG = 0.02;
const RELIEF_BOOST = 1.5;

function reliefOf(
  places: readonly number[],
  heights: readonly number[],
  index: readonly number[],
  normals?: readonly number[],
): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(places), AXES));
  geometry.setAttribute('aHeight', new BufferAttribute(new Float32Array(heights), 1));
  geometry.setIndex([...index]);
  if (normals)
    geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normals), AXES));
  else geometry.computeVertexNormals();
  return geometry;
}

export function* farLand(grid: StraitGrid, step: number): Steps<BufferGeometry> {
  const { azimuths, rings, heights, distanceOf, azimuthOf } = grid;
  const columns = azimuths / step;
  const at = (ring: number, column: number) =>
    heights[ring * azimuths + wrapInto(column, columns) * step];
  const covered = new Float32Array(columns).fill(HORIZON_DEG);
  const seen = new Map<number, number>();
  const [places, tops, normals, index]: number[][] = [[], [], [], []];
  const vertex = (ring: number, column: number) => {
    const key = ring * columns + wrapInto(column, columns);
    const known = seen.get(key);
    if (known !== undefined) return known;
    const distance = distanceOf(ring);
    const azimuth = azimuthOf(wrapInto(column, columns) * step);
    const [sin, cos] = [Math.sin(azimuth), Math.cos(azimuth)];
    const height = at(ring, column);
    places.push(distance * sin, height - curveDropM(distance), -distance * cos);
    tops.push(height);
    const [near, far] = [Math.max(ring - 1, 0), Math.min(ring + 1, rings - 1)];
    const away =
      (RELIEF_BOOST * (at(far, column) - at(near, column))) / (distanceOf(far) - distanceOf(near));
    const wide = (2 * FULL_TURN * distance) / columns;
    const aside = (RELIEF_BOOST * (at(ring, column + 1) - at(ring, column - 1))) / wide;
    const size = Math.hypot(away, aside, 1);
    normals.push((-away * sin - aside * cos) / size, 1 / size, (away * cos - aside * sin) / size);
    seen.set(key, tops.length - 1);
    return tops.length - 1;
  };
  for (let ring = 1; ring < rings; ring += 1) {
    if (distanceOf(ring - 1) < FAR_FROM_M) continue;
    const angles = Float32Array.from({ length: columns }, (_, column) => {
      const height = at(ring, column);
      if (height <= 0) return HORIZON_DEG;
      return heightAngleDeg(height, distanceOf(ring), STANDPOINT.eyeM);
    });
    for (let column = 0; column < columns; column += 1) {
      const next = (column + 1) % columns;
      const highest = Math.max(angles[column], angles[next]);
      const shut = Math.min(covered[column], covered[next]);
      if (highest <= shut - HIDDEN_BY_DEG || highest <= HORIZON_DEG) continue;
      const [a, b] = [vertex(ring - 1, column), vertex(ring - 1, column + 1)];
      const [c, d] = [vertex(ring, column), vertex(ring, column + 1)];
      index.push(a, b, c, b, d, c);
    }
    angles.forEach((angle, column) => {
      covered[column] = Math.max(covered[column], angle);
    });
    if (ring % 8 === 0) yield;
  }
  return reliefOf(places, tops, index, normals);
}

const SHORE: readonly (readonly [azimuthDeg: number, metres: number])[] = [
  [0, 330],
  [22, 290],
  [42, 170],
  [54, 84],
  [66, 62],
  [82, 60],
  [90, 72],
  [95, 118],
  [98, 172],
  [106, 188],
  [116, 190],
  [127, 178],
  [138, 140],
  [155, 112],
  [180, 96],
  [215, 92],
  [245, 104],
  [275, 140],
  [305, 220],
  [335, 310],
  [360, 330],
];

export function shoreAt(azimuthDeg: number): number {
  const wrapped = wrapInto(azimuthDeg, 360);
  const next = SHORE.findIndex(([edge]) => edge > wrapped);
  const [[from, low], [to, high]] = [SHORE[next - 1], SHORE[next]];
  return lerp(low, high, smoothstep(wrapped, from, to));
}

export const GROUND = { near: 11.3, far: 7.6, nearM: 9, farM: 95, bed: -2.4 } as const;
const MOUND = { reach: 30, soft: 22 } as const;
const [TOWER_X, TOWER_Y, TOWER_Z] = TOWER_AT;

export function islandHeight(x: number, z: number, noise: Noise): number {
  const away = Math.hypot(x, z);
  const bay = shoreAt(toDegrees(Math.atan2(x, -z)));
  const rough = noise.at(x * 1.9 + 40, z * 1.9);
  const crag = 1 - Math.abs(noise.at(x * 4.3, z * 4.3 + 90)) * 5;
  const hill = noise.at(x * 0.45, z * 0.45);
  const edge = bay + rough * 34;
  const soil = lerp(GROUND.near, GROUND.far, smoothstep(away, GROUND.nearM, GROUND.farM));
  const inland = soil + hill * 3.2 * smoothstep(away, 12, 40) + rough * 0.7;
  const rocks = 3.1 + crag * 1.5 + rough * 3;
  const beach = smoothstep(away, edge * 0.74, edge * 0.87);
  const drop = smoothstep(away, edge * 0.93, edge * 1.05);
  const free = lerp(lerp(inland, rocks, beach), GROUND.bed, drop);
  const toTower = Math.hypot(x - TOWER_X, z - TOWER_Z + 10);
  const flat = 1 - smoothstep(toTower, MOUND.reach, MOUND.reach + MOUND.soft);
  const near = 1 - smoothstep(away, GROUND.nearM + 1, GROUND.nearM + 6);
  return lerp(lerp(free, TOWER_Y + rough * 0.4, flat), GROUND.near, near);
}

const ISLAND = { rings: 92, first: 5.5, past: 1.16, front: [38, 150], share: 0.66 } as const;

function* pushGrid(
  columns: number,
  rows: number,
  at: (column: number, row: number) => readonly [number, number, number],
  into: { places: number[]; heights: number[]; index: number[] },
): Steps<void> {
  const start = into.heights.length;
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const place = at(column, row);
      into.places.push(...place);
      into.heights.push(place[1]);
      if (row === 0) continue;
      const next = (column + 1) % columns;
      const [low, high] = [start + (row - 1) * columns, start + row * columns];
      into.index.push(low + column, low + next, high + column);
      into.index.push(high + column, low + next, high + next);
    }
    if (row % 6 === 0) yield;
  }
}

function columnAzimuth(share: number): number {
  const [from, to] = ISLAND.front;
  const width = to - from;
  if (share < ISLAND.share) return from + (width * share) / ISLAND.share;
  return to + ((360 - width) * (share - ISLAND.share)) / (1 - ISLAND.share);
}

const BOULDERS = { count: 90, sides: 9, rows: 6, seed: 1588 } as const;
const REEFS: readonly (readonly [azimuthDeg: number, metres: number, size: number])[] = [
  [73.5, 176, 5.4],
  [75.2, 181, 3.4],
  [71.8, 190, 4.4],
  [85, 212, 2.8],
  [139, 158, 6],
  [64, 128, 3.6],
];

export function* island(noise: Noise, columns: number): Steps<BufferGeometry> {
  const into = { places: [] as number[], heights: [] as number[], index: [] as number[] };
  yield* pushGrid(
    columns,
    ISLAND.rings,
    (column, row) => {
      const degrees = columnAzimuth(column / columns);
      const [sin, cos] = [Math.sin(toRadians(degrees)), Math.cos(toRadians(degrees))];
      const last = shoreAt(degrees) * ISLAND.past;
      const away = ISLAND.first * (last / ISLAND.first) ** ((row / (ISLAND.rings - 1)) ** 0.8);
      const [x, z] = [away * sin, -away * cos];
      return [x, islandHeight(x, z, noise), z];
    },
    into,
  );
  const random = seededRandom(BOULDERS.seed);
  const boulder = (x: number, y: number, z: number, size: number) =>
    pushGrid(
      BOULDERS.sides,
      BOULDERS.rows,
      (column, row) => {
        const turn = (FULL_TURN * column) / BOULDERS.sides;
        const rise = ((1 - row / (BOULDERS.rows - 1)) * Math.PI) / 2;
        const lump = 0.75 + 1.3 * noise.at(x + column * 19, z + row * 23 + size);
        const flat = Math.cos(rise) * size * lump;
        return [
          x + Math.cos(turn) * flat,
          y + Math.sin(rise) * size * 0.62 * lump,
          z + Math.sin(turn) * flat,
        ];
      },
      into,
    );
  for (let count = 0; count < BOULDERS.count; count += 1) {
    const degrees = 40 + random() * 120;
    const away = shoreAt(degrees) * (0.86 + 0.22 * random());
    const [x, z] = [away * Math.sin(toRadians(degrees)), -away * Math.cos(toRadians(degrees))];
    const size = 0.5 + 2.3 * random() ** 2.4;
    yield* boulder(x, Math.max(islandHeight(x, z, noise), -0.2) - size * 0.2, z, size);
  }
  for (const [degrees, away, size] of REEFS) {
    const [x, z] = [away * Math.sin(toRadians(degrees)), -away * Math.cos(toRadians(degrees))];
    yield* boulder(x, -size * 0.2, z, size);
    yield* boulder(x + size * 1.1, -size * 0.2, z + size * 0.5, size * 0.6);
  }
  yield;
  return reliefOf(into.places, into.heights, into.index);
}
