import { Float32BufferAttribute } from 'three';
import type { BufferGeometry } from 'three';
import { FULL_TURN, lerp } from '@core/math';
import { revolve } from '../../geometry/revolve';
import type { Profile } from '../../geometry/revolve';

export interface Dome {
  readonly bottom: number;
  readonly top: number;
  readonly radius: number;
  readonly edge: number;
  readonly crown: number;
}

export function pleated(profile: Profile, pleats: number, depth: number): BufferGeometry {
  const geometry = revolve(profile, { sides: pleats * 2 });
  const position = geometry.getAttribute('position');
  const reach = Math.max(...profile.map(([radius]) => radius));
  for (let index = 0; index < position.count; index += 1) {
    const x = position.getX(index);
    const z = position.getZ(index);
    const turn = (Math.atan2(z, x) / FULL_TURN) * pleats;
    const scale = 1 - (2 * depth * Math.abs(turn - Math.round(turn))) / reach;
    position.setXYZ(index, x * scale, position.getY(index), z * scale);
  }
  return geometry;
}

export function domeHeight(dome: Dome, reach: number): number {
  return dome.edge + dome.crown * Math.max(0, 1 - reach * reach);
}

export function withDome(geometry: BufferGeometry, dome: Dome, x: number): BufferGeometry {
  const position = geometry.getAttribute('position');
  const raised = new Float32Array(position.count * 3);
  for (let index = 0; index < position.count; index += 1) {
    const y = position.getY(index);
    const reach = Math.hypot(position.getX(index) - x, position.getZ(index)) / dome.radius;
    const height = (y - dome.bottom) / (dome.top - dome.bottom);
    const lift = height * domeHeight(dome, reach);
    raised.set([position.getX(index), y + lift, position.getZ(index)], index * 3);
  }
  geometry.morphAttributes.position = [new Float32BufferAttribute(raised, 3)];
  return geometry;
}

export function shiftAlong(geometry: BufferGeometry, offset: number): BufferGeometry {
  const along = geometry.getAttribute('along');
  for (let index = 0; index < along.count; index += 1) {
    along.setX(index, along.getX(index) + offset);
  }
  return geometry;
}

export function radiusAt(profile: Profile, y: number): number {
  const upper = profile.findIndex((point, index) => index > 0 && point[1] >= y);
  if (upper <= 0) return profile[profile.length - 2][0];
  const [r0, y0] = profile[upper - 1];
  const [r1, y1] = profile[upper];
  return lerp(r0, r1, y1 > y0 ? (y - y0) / (y1 - y0) : 0);
}
