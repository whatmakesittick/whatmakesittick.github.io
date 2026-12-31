import { Object3D } from 'three';
import type { Group, Vector3 } from 'three';
import { CITY_PINS, WORLD_PARTS } from '../../ids';
import type { AssemblyState, PartId } from '../../ids';
import { HEIGHT_MARKS_KM, POLE, placeAt, ringAt, ringPlace, stopKm } from '../../model';
import type { MagneticPlace } from '../../model';
import { auroraPlace, radiiAt, siteOn } from '../stage';
import { AIRGLOW_KM, LIFT_KM, PIN_HEAD_RADII } from './constants';
import { HEIGHT_SPOTS } from './parts/heights';
import { PIN_SITES } from './parts/pins';

const RED_KM = 235;
const PINK_BELOW_KM = 105;
const FITTED_KEV = 5;
const OVAL_OVER_THE_BAY = auroraPlace(190, 20, 170);
const OVAL_HOURS = [0.8, -1.1, 1.3] as const;
const TRUSTED_KP = 5;
const UNNAMED = 14;
const NEAR_AIRGLOW = { latitude: 65.1, longitude: -77.5 } as const;
const FAR_AIRGLOW = { latitude: -17, east: 38 } as const;

const isStation = (part: PartId) => part === 'pinGillam' || part === 'pinRankin';

export function freeHour({ ring }: Pick<AssemblyState, 'ring'>): number {
  const { edge, poleward } = ringAt({ kp: TRUSTED_KP, city: ring.city, turned: ring.turned });
  const steady = { edge, poleward, midnightTurnDeg: ring.midnightTurnDeg };
  const room = (hour: number): number => {
    const spot = siteOn(placeAt(ringPlace(steady, 0.5, hour)));
    return Math.min(
      ...PIN_SITES.map(([part, site]) => {
        const isNamed = part === CITY_PINS[ring.city];
        return siteOn(site).distanceTo(spot) * (isNamed ? 1 : UNNAMED);
      }),
    );
  };
  return OVAL_HOURS.reduce((best, hour) => (room(hour) > room(best) ? hour : best));
}

export function buildAnchors(root: Group) {
  const map = new Map<PartId, Object3D>(
    WORLD_PARTS.orbit.map((part) => {
      const anchor = new Object3D();
      root.add(anchor);
      return [part, anchor];
    }),
  );
  const put = (part: PartId, place: Vector3) => map.get(part)?.position.copy(place);
  put('pole', siteOn(POLE));
  put('airliner', HEIGHT_SPOTS.airliner);
  put('station', HEIGHT_SPOTS.station);
  HEIGHT_MARKS_KM.forEach((km) => put(`height${km}`, HEIGHT_SPOTS.mark(km)));
  const onTheRing = (place: MagneticPlace) => siteOn(placeAt(place), radiiAt(LIFT_KM));
  return {
    map: map as ReadonlyMap<PartId, Object3D>,
    place(state: AssemblyState): void {
      const { ring, view, light, arcs } = state;
      const isFar = view === 'ring';
      const head = 1 + PIN_HEAD_RADII[view === 'ring' ? 'ring' : 'bay'];
      PIN_SITES.forEach(([part, site]) => put(part, siteOn(site, isStation(part) ? 1 : head)));
      put('oval', isFar ? onTheRing(ringPlace(ring, 0.5, freeHour(state))) : OVAL_OVER_THE_BAY);
      const glowing = isFar
        ? { latitude: FAR_AIRGLOW.latitude, longitude: ring.midnightDeg + FAR_AIRGLOW.east }
        : NEAR_AIRGLOW;
      put('airglow', siteOn(glowing, radiiAt(AIRGLOW_KM)));
      const stop = stopKm(light.energyKeV ?? FITTED_KEV);
      const north = arcs[0].northKm;
      put('green', auroraPlace(70, north, stop + 8));
      put('violet', auroraPlace(-60, north, stop));
      put('pinkHem', auroraPlace(20, north, Math.min(stop, PINK_BELOW_KM) - 8));
      put('red', auroraPlace(30, north, RED_KM));
    },
  };
}
