import type { Vector3 } from 'three';
import { BufferGeometry, Float32BufferAttribute } from 'three';
import { FULL_TURN } from '@core/math';

export interface CutPipeSpec {
  readonly radius: number;
  readonly wall: number;
  readonly openToward: Vector3;
  readonly opening: number;
}

export interface CutPipe {
  readonly shell: BufferGeometry;
  readonly cutFaces: BufferGeometry;
}

interface Corner {
  readonly place: Vector3;
  readonly normal: Vector3;
}

const COLS = 14;

function facing([a, b, c]: readonly Corner[]): boolean {
  const across = b.place.clone().sub(a.place).cross(c.place.clone().sub(a.place));
  return across.dot(a.normal) >= 0;
}

function skin(sheets: readonly (readonly (readonly Corner[])[])[]): BufferGeometry {
  const position: number[] = [];
  const normal: number[] = [];
  const index: number[] = [];
  sheets.forEach((rows) => {
    const base = position.length / 3;
    const cols = rows[0].length;
    const isStraight = facing([rows[0][0], rows[0][1], rows[1][0]]);
    rows.flat().forEach((corner) => {
      position.push(...corner.place.toArray());
      normal.push(...corner.normal.toArray());
    });
    for (let row = 0; row < rows.length - 1; row += 1)
      for (let col = 0; col < cols - 1; col += 1) {
        const a = base + row * cols + col;
        const [b, c, d] = [a + 1, a + cols, a + cols + 1];
        index.push(...(isStraight ? [a, b, c, b, d, c] : [a, c, b, b, c, d]));
      }
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(normal, 3));
  geometry.setIndex(index);
  return geometry;
}

interface Station {
  readonly centre: Vector3;
  readonly up: Vector3;
  readonly side: Vector3;
}

function stations(route: readonly Vector3[], toward: Vector3): Station[] {
  let up = toward.clone();
  return route.map((centre, i) => {
    const from = route[Math.max(i - 1, 0)];
    const to = route[Math.min(i + 1, route.length - 1)];
    const along = to.clone().sub(from).normalize();
    const wanted = toward.clone().addScaledVector(along, -toward.dot(along));
    const kept = up.clone().multiplyScalar(1 - wanted.length());
    up = wanted.add(kept);
    up.addScaledVector(along, -up.dot(along)).normalize();
    return { centre, up, side: along.cross(up) };
  });
}

export function cutPipe(route: readonly Vector3[], spec: CutPipeSpec): CutPipe {
  const { radius, wall, openToward, opening } = spec;
  const from = opening / 2;
  const angles = Array.from(
    { length: COLS + 1 },
    (_, col) => from + ((FULL_TURN - opening) * col) / COLS,
  );
  const path = stations(route, openToward.clone().normalize());
  const ray = ({ up, side }: Station, angle: number) =>
    up.clone().multiplyScalar(Math.cos(angle)).addScaledVector(side, Math.sin(angle));
  const corner = (station: Station, angle: number, reach: number, normal: Vector3): Corner => ({
    place: station.centre.clone().addScaledVector(ray(station, angle), reach),
    normal,
  });
  const round = (reach: number, sign: number) =>
    path.map((station) =>
      angles.map((angle) =>
        corner(station, angle, reach, ray(station, angle).multiplyScalar(sign)),
      ),
    );
  const face = (angle: number, sign: number) =>
    path.map((station) => {
      const normal = ray(station, angle + (sign * FULL_TURN) / 4);
      return [radius - wall, radius].map((reach) => corner(station, angle, reach, normal));
    });
  return {
    shell: skin([round(radius, 1), round(radius - wall, -1)]),
    cutFaces: skin([face(from, -1), face(FULL_TURN - from, 1)]),
  };
}
