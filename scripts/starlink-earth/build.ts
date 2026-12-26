import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { format, resolveConfig } from 'prettier';

const [, , atlasFile, placesFile] = process.argv;
const OUTPUT_FILE = 'explainers/starlink/src/scene/geometry/earth.data.ts';

const DEGREES_PER_HALF_TURN = 180;
const DETAIL = { west: -82, east: 16, south: 26, north: 67 } as const;
const TOLERANCE_DEG = { inside: 0.06, outside: 0.3 } as const;
const SMALLEST_ISLAND_DEG2 = { inside: 0.012, outside: 0.25 } as const;
const FEWEST_POINTS = 4;
const COAST_STEP_DEG = 0.04;

const CITY_COUNT = 2500;
const CITY_STEPS_PER_DEGREE = 10;
const LEAST_POPULATION = 1e4;
const STEPS_PER_DECADE = 4;
const LARGEST_STEP = 15;

const VARINT_LIMIT = 0x7f;
const VARINT_BITS = 7;
const VARINT_MORE = 0x80;

type Position = readonly [lonE: number, latN: number];
type Ring = readonly Position[];

interface Topology {
  readonly transform: { readonly scale: Position; readonly translate: Position };
  readonly arcs: readonly (readonly Position[])[];
  readonly objects: {
    readonly land: {
      readonly geometries: readonly {
        readonly type: 'Polygon' | 'MultiPolygon';
        readonly arcs: readonly (readonly number[])[] | readonly (readonly (readonly number[])[])[];
      }[];
    };
  };
}

type City = Readonly<Record<'lonE' | 'latN' | 'population', number>>;

interface PlaceCollection {
  readonly features: readonly {
    readonly properties: { longitude: number; latitude: number; pop_max: number };
  }[];
}

if (!atlasFile || !placesFile) {
  throw new Error('usage: node scripts/starlink-earth/build.ts <land-50m.json> <places.geojson>');
}

function readJson<T>(file: string): T {
  return JSON.parse(readFileSync(file, 'utf8')) as T;
}

function squeeze(latN: number): number {
  return Math.cos((latN * Math.PI) / DEGREES_PER_HALF_TURN);
}

function isDetailed([lonE, latN]: Position): boolean {
  const { west, east, south, north } = DETAIL;
  return lonE > west && lonE < east && latN > south && latN < north;
}

function placeOf(position: Position): 'inside' | 'outside' {
  return isDetailed(position) ? 'inside' : 'outside';
}

function arcsOf({ transform, arcs }: Topology): Position[][] {
  const { scale, translate } = transform;
  return arcs.map((arc) => {
    let [x, y] = [0, 0];
    return arc.map(([stepX, stepY]): Position => {
      x += stepX;
      y += stepY;
      return [x * scale[0] + translate[0], y * scale[1] + translate[1]];
    });
  });
}

function ringsOf(topology: Topology): Position[][] {
  const arcs = arcsOf(topology);
  const arcOf = (index: number) => (index < 0 ? arcs[~index].toReversed() : arcs[index]);
  const join = (indices: readonly number[]) =>
    indices.flatMap((index, order) => arcOf(index).slice(order === 0 ? 0 : 1));
  return topology.objects.land.geometries.flatMap(({ type, arcs: shape }) => {
    const polygons = (type === 'Polygon' ? [shape] : shape) as readonly (readonly number[][])[];
    return polygons.flatMap((polygon) => polygon.map(join));
  });
}

function offLine(point: Position, from: Position, to: Position): number {
  const narrow = squeeze((from[1] + to[1]) / 2);
  const [alongX, alongY] = [(to[0] - from[0]) * narrow, to[1] - from[1]];
  const [x, y] = [(point[0] - from[0]) * narrow, point[1] - from[1]];
  const length = alongX * alongX + alongY * alongY;
  const share = length === 0 ? 0 : Math.min(1, Math.max(0, (x * alongX + y * alongY) / length));
  return Math.hypot(x - share * alongX, y - share * alongY) / TOLERANCE_DEG[placeOf(point)];
}

function simplify(points: Ring): Position[] {
  if (points.length <= 2) return [...points];
  const [from, to] = [points[0], points[points.length - 1]];
  let farthest = 0;
  let split = 0;
  points.slice(1, -1).forEach((point, index) => {
    const distance = offLine(point, from, to);
    if (distance > farthest) [farthest, split] = [distance, index + 1];
  });
  if (farthest <= 1) return [from, to];
  return [...simplify(points.slice(0, split + 1)), ...simplify(points.slice(split)).slice(1)];
}

function simplifyRing(ring: Ring): Position[] {
  const reach = ring.map(([x, y]) => Math.hypot(x - ring[0][0], y - ring[0][1]));
  const opposite = reach.indexOf(Math.max(...reach));
  const back = simplify(ring.slice(opposite));
  return [...simplify(ring.slice(0, opposite + 1)), ...back.slice(1)];
}

function areaOf(ring: Ring): number {
  const doubled = ring.reduce((sum, [x, y], index) => {
    const [nextX, nextY] = ring[(index + 1) % ring.length];
    return sum + x * nextY - nextX * y;
  }, 0);
  return Math.abs(doubled / 2) * squeeze(ring[0][1]);
}

class Bytes {
  private readonly bytes: number[] = [];

  byte(value: number): void {
    this.bytes.push(value);
  }

  signed(value: number): void {
    let rest = ((value << 1) ^ (value >> 31)) >>> 0;
    while (rest > VARINT_LIMIT) {
      this.bytes.push((rest & VARINT_LIMIT) | VARINT_MORE);
      rest >>>= VARINT_BITS;
    }
    this.bytes.push(rest);
  }

  base64(): string {
    return Buffer.from(this.bytes).toString('base64');
  }
}

function packCoast(rings: readonly Ring[]): string {
  const bytes = new Bytes();
  rings.forEach((ring) => {
    const open = ring.slice(0, -1);
    bytes.signed(open.length);
    let previous = [0, 0];
    open.forEach((position) => {
      const next = position.map((degrees) => Math.round(degrees / COAST_STEP_DEG));
      next.forEach((value, axis) => bytes.signed(value - previous[axis]));
      previous = next;
    });
  });
  return bytes.base64();
}

function sizeStep(population: number): number {
  const decades = Math.log10(Math.max(population, LEAST_POPULATION) / LEAST_POPULATION);
  return Math.min(LARGEST_STEP, Math.round(decades * STEPS_PER_DECADE));
}

function packCities(cities: readonly City[]): string {
  const bytes = new Bytes();
  let previous = [0, 0];
  cities.forEach(({ lonE, latN, population }) => {
    const next = [lonE + DEGREES_PER_HALF_TURN, latN + DEGREES_PER_HALF_TURN / 2].map((degrees) =>
      Math.round(degrees * CITY_STEPS_PER_DEGREE),
    );
    next.forEach((value, axis) => bytes.signed(value - previous[axis]));
    bytes.byte(sizeStep(population));
    previous = next;
  });
  return bytes.base64();
}

function coastFrom(file: string): readonly Ring[] {
  return ringsOf(readJson<Topology>(file))
    .filter((ring) => areaOf(ring) > SMALLEST_ISLAND_DEG2[placeOf(ring[0])])
    .map(simplifyRing)
    .filter((ring) => ring.length >= FEWEST_POINTS);
}

function citiesFrom(file: string): readonly City[] {
  return readJson<PlaceCollection>(file)
    .features.map(({ properties }) => ({
      lonE: properties.longitude,
      latN: properties.latitude,
      population: properties.pop_max,
    }))
    .sort((a, b) => b.population - a.population)
    .slice(0, CITY_COUNT)
    .sort((a, b) => Math.floor(a.latN) - Math.floor(b.latN) || a.lonE - b.lonE);
}

const rings = coastFrom(atlasFile);
const cities = citiesFrom(placesFile);
const data = { coast: packCoast(rings), cities: packCities(cities) };
const text = `import type { EarthData } from '../../ids';\n\nexport const earthData: EarthData = ${JSON.stringify(data)};\n`;
const options = (await resolveConfig(OUTPUT_FILE)) ?? {};
writeFileSync(OUTPUT_FILE, await format(text, { ...options, filepath: OUTPUT_FILE }));

const points = rings.reduce((sum, ring) => sum + ring.length, 0);
console.log(`${rings.length} rings, ${points} points, ${gzipSync(data.coast).length} bytes gzip`);
console.log(`${cities.length} cities, ${gzipSync(data.cities).length} bytes gzip`);
console.log(`smallest city ${Math.min(...cities.map(({ population }) => population))} people`);
