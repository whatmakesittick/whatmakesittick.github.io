import type { BufferGeometry } from 'three';
import { halfSolid, revolve } from '../../geometry/revolve';
import type { Profile, RevolveOptions } from '../../geometry/revolve';
import { BAND_SIDES, COIL_SIDES, ROUND_SIDES, SMALL_SIDES } from './profiles';
import type { Band, CoilSpec, Span } from './profiles';

export const ROUND: RevolveOptions = { sides: ROUND_SIDES };
export const SMALL: RevolveOptions = { sides: SMALL_SIDES };
export const BANDS: RevolveOptions = { sides: BAND_SIDES };
export const HEX: RevolveOptions = { sides: 6, facets: true };
const COIL: RevolveOptions = { sides: COIL_SIDES };

export function around(profile: Profile, axis: number, options = ROUND): BufferGeometry {
  return revolve(profile, options).translate(axis, 0, 0);
}

export function ring(profile: Profile, axis: number, options = ROUND): BufferGeometry {
  return around(profile, axis, { ...options, closed: true });
}

export function halfAround(profile: Profile, axis: number, options = ROUND): BufferGeometry {
  return halfSolid(profile, options).translate(axis, 0, 0);
}

function disc(inner: number, outer: number, [bottom, top]: Span): Profile {
  return [
    [inner, bottom],
    [outer, bottom],
    [outer, top],
    [inner, top],
  ];
}

export function coil({ radii, span, turns, gap }: CoilSpec, axis: number): BufferGeometry[] {
  const pitch = (span[1] - span[0]) / turns;
  return Array.from({ length: turns }, (_, turn) => {
    const bottom = span[0] + turn * pitch;
    return ring(disc(radii[0], radii[1], [bottom, bottom + pitch - gap]), axis, COIL);
  });
}

export function perforated(bands: readonly Band[], span: Span, axis: number): BufferGeometry[] {
  return bands.map(([inner, outer]) =>
    inner === 0
      ? around(disc(0, outer, span), axis, SMALL)
      : ring(disc(inner, outer, span), axis, BANDS),
  );
}
