import { BufferAttribute, BufferGeometry, IcosahedronGeometry, Vector3 } from 'three';
import { FULL_TURN, lerp } from '@core/math';
import { seededRandom } from '@core/random';

const DETAIL = 9;
const PIECES_PER_HALF = 19;
const RAGGED = 0.06;
const CORNERS = 3;
const NUDGE = 0.022;
const EQUATOR = 0.02;

interface Piece {
  readonly middle: Vector3;
  readonly axis: Vector3;
  readonly pace: number;
}

function nudge(corner: Vector3): Vector3 {
  const { x, y, z } = corner;
  const wave = (a: number, b: number, c: number) =>
    Math.sin(x * a + y * b + z * c) + Math.sin(x * b * 1.7 - y * c * 1.3 + z * a * 1.9);
  const flat = Math.abs(y) < EQUATOR ? 0 : 1;
  return corner
    .set(
      x + wave(53, 37, 71) * NUDGE,
      y + wave(67, 43, 59) * NUDGE * flat,
      z + wave(41, 73, 47) * NUDGE,
    )
    .normalize();
}

export function shards(radius: number): BufferGeometry {
  const random = seededRandom(29);
  const direction = (up: number) => {
    const y = up * lerp(0.08, 0.98, random());
    const turn = random() * FULL_TURN;
    const flat = Math.sqrt(1 - y * y);
    return new Vector3(Math.cos(turn) * flat, y, Math.sin(turn) * flat);
  };
  const pieces: Piece[] = [1, -1].flatMap((up) =>
    Array.from({ length: PIECES_PER_HALF }, () => ({
      middle: direction(up),
      axis: direction(random() * 2 - 1),
      pace: lerp(0.86, 1.24, random()),
    })),
  );
  const source = new IcosahedronGeometry(1, DETAIL).getAttribute('position');
  const count = source.count;
  const position = new Float32Array(count * 3);
  const middle = new Float32Array(count * 4);
  const axis = new Float32Array(count * 3);
  const uv = new Float32Array(count * 2);
  const corners = Array.from({ length: CORNERS }, () => new Vector3());
  const centre = new Vector3();
  for (let index = 0; index < count; index += CORNERS) {
    corners.forEach((corner, at) => nudge(corner.fromBufferAttribute(source, index + at)));
    centre.set(0, 0, 0);
    corners.forEach((corner) => centre.add(corner));
    centre.normalize();
    const half = centre.y >= 0 ? 0 : PIECES_PER_HALF;
    let nearest = pieces[half];
    let least = Infinity;
    pieces.slice(half, half + PIECES_PER_HALF).forEach((piece) => {
      const far = piece.middle.distanceTo(centre) + random() * RAGGED;
      if (far >= least) return;
      least = far;
      nearest = piece;
    });
    const beside = Math.atan2(centre.z, -centre.x) / FULL_TURN;
    corners.forEach((corner, at) => {
      const vertex = index + at;
      corner.toArray(position, vertex * 3);
      nearest.middle.toArray(middle, vertex * 4);
      middle[vertex * 4 + 3] = nearest.pace;
      nearest.axis.toArray(axis, vertex * 3);
      const raw = Math.atan2(corner.z, -corner.x) / FULL_TURN;
      uv[vertex * 2] = raw - Math.round(raw - beside);
      uv[vertex * 2 + 1] = 1 - Math.acos(corner.y) / Math.PI;
    });
  }
  position.forEach((value, index) => (position[index] = value * radius));
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(position, 3));
  geometry.setAttribute('middle', new BufferAttribute(middle, 4));
  geometry.setAttribute('axis', new BufferAttribute(axis, 3));
  geometry.setAttribute('uv', new BufferAttribute(uv, 2));
  return geometry;
}
