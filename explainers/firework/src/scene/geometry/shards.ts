import type { BufferGeometry } from 'three';
import { IcosahedronGeometry, Vector3 } from 'three';
import { FULL_TURN, lerp } from '@core/math';
import { seededRandom } from '@core/random';
import { shaped } from './attributes';
import { onSphere } from './sphere';

const DETAIL = 9;
const PIECES_PER_HALF = 19;
const CORNERS = [0, 1, 2] as const;
const NUDGE = 0.022;
const EQUATOR = 0.02;

function nudge(corner: Vector3): Vector3 {
  const { x, y, z } = corner;
  const wave = (a: number, b: number, c: number) =>
    (Math.sin(x * a + y * b + z * c) + Math.sin(x * b * 1.7 - y * c * 1.3 + z * a * 1.9)) * NUDGE;
  const flat = Math.abs(y) < EQUATOR ? 0 : 1;
  return corner
    .set(x + wave(53, 37, 71), y + wave(67, 43, 59) * flat, z + wave(41, 73, 47))
    .normalize();
}

export function shards(radius: number): BufferGeometry {
  const random = seededRandom(29);
  const pieces = [1, -1].map((up) =>
    Array.from({ length: PIECES_PER_HALF }, () => ({
      middle: onSphere(random, up * lerp(0.08, 0.98, random())),
      axis: onSphere(random),
      pace: lerp(0.86, 1.24, random()),
    })),
  );
  const source = new IcosahedronGeometry(1, DETAIL).getAttribute('position');
  const position: number[] = [];
  const middle: number[] = [];
  const axis: number[] = [];
  const uv: number[] = [];
  const turnOf = ({ x, z }: Vector3) => Math.atan2(z, -x) / FULL_TURN;
  for (let index = 0; index < source.count; index += CORNERS.length) {
    const corners = CORNERS.map((at) =>
      nudge(new Vector3().fromBufferAttribute(source, index + at)),
    );
    const centre = corners.reduce((sum, corner) => sum.add(corner), new Vector3()).normalize();
    const piece = pieces[centre.y >= 0 ? 0 : 1].reduce((best, other) =>
      other.middle.distanceTo(centre) < best.middle.distanceTo(centre) ? other : best,
    );
    corners.forEach((corner) => {
      const raw = turnOf(corner);
      position.push(corner.x * radius, corner.y * radius, corner.z * radius);
      middle.push(...piece.middle.toArray(), piece.pace);
      axis.push(...piece.axis.toArray());
      uv.push(raw - Math.round(raw - turnOf(centre)), 1 - Math.acos(corner.y) / Math.PI);
    });
  }
  return shaped({ position: [position, 3], middle: [middle, 4], axis: [axis, 3], uv: [uv, 2] });
}
