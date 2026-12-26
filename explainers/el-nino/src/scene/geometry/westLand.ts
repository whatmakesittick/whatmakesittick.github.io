import { clamp, lerp, smoothstep } from '@core/math';
import { ISLANDS, SLAB, westCoastX } from '../../model/layout';
import { altitudeToY, latToZ, lonToX, zToLat } from '../../model/scale';
import { hills, ridges } from './noise';

const SHORE = {
  below: -0.34,
  brink: 0.09,
  top: 0.31,
  climb: 0.2,
  outer: -0.17,
  shelf: 0.5,
} as const;
const BORNEO = { km: 1.7, far: 1.1, lowKm: 0.18 } as const;
const COAST_WOBBLE = 0.07;
const BEHIND_GLASS = { from: -0.26, sinks: 2 } as const;
const ISLAND_WOBBLE = 0.3;
const ISLAND_HEIGHT = 0.27;
const ISLAND_SPREAD = { x: 1.5, z: 1.25 } as const;

const PLACES = ISLANDS.map(({ lonE, latN, halfLon, halfLat, heightKm }) => ({
  x: lonToX(lonE),
  z: latToZ(latN),
  halfX: (lonToX(lonE + halfLon) - lonToX(lonE)) * ISLAND_SPREAD.x,
  halfZ: (latToZ(latN) - latToZ(latN + halfLat)) * ISLAND_SPREAD.z,
  heightKm,
}));

function shoreY(inland: number): number {
  const { below, brink, top, climb, outer, shelf } = SHORE;
  if (inland < outer) {
    return lerp(below, SLAB.floor, clamp((outer - inland) / shelf, 0, 1) ** 0.72);
  }
  if (inland < 0) return lerp(below, brink, 1 - inland / outer);
  return lerp(brink, top, smoothstep(inland, 0, climb));
}

function mainland(x: number, z: number): readonly [inland: number, km: number] {
  const wobble = (hills(z * 2.4, 11.2, 3) - 0.5) * 2 * COAST_WOBBLE;
  const inland = westCoastX(zToLat(z)) - x + wobble;
  const rises = smoothstep(inland, 0.03, BORNEO.far);
  const rough = ridges(x * 1.5, z * 1.2, 4);
  return [inland, BORNEO.km * rises * (0.3 + rough) + BORNEO.lowKm * smoothstep(inland, 0, 0.2)];
}

function island(
  x: number,
  z: number,
  place: (typeof PLACES)[number],
): readonly [inland: number, km: number] {
  const { halfX, halfZ, heightKm } = place;
  const bent = z + Math.sin((x - place.x) * 5.2) * halfZ * 0.3;
  const off = Math.hypot((x - place.x) / halfX, (bent - place.z) / halfZ);
  const wobble = (hills(x * 4.6 + place.z, z * 4.6, 4) - 0.5) * 2 * ISLAND_WOBBLE;
  const inside = 1 - off + wobble - BEHIND_GLASS.sinks * smoothstep(z, BEHIND_GLASS.from, 0);
  const inland = inside * Math.min(halfX, halfZ);
  const rough = 0.5 + 0.5 * ridges(x * 1.9 + place.x, z * 1.7, 4);
  const rises = 0.45 * smoothstep(inside, 0.05, 0.5) + 0.55 * smoothstep(inside, 0.15, 1.15);
  return [inland, heightKm * ISLAND_HEIGHT * rises * rough];
}

export function mainlandY(x: number, z: number): number {
  const [inland, km] = mainland(x, z);
  return shoreY(inland) + altitudeToY(km);
}

export function westLandY(x: number, z: number): number {
  return PLACES.reduce(
    (highest, place) => {
      const [inland, km] = island(x, z, place);
      return Math.max(highest, shoreY(inland) + altitudeToY(km));
    },
    mainlandY(x, z),
  );
}
