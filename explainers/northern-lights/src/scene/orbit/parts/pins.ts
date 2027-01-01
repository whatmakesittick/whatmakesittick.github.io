import { Color, DoubleSide } from 'three';
import type { Mesh, InstancedBufferAttribute } from 'three';
import { CITY_IDS, CITY_PINS } from '../../../ids';
import type { CityId, PartId, Site } from '../../../ids';
import { CITIES, GILLAM, RANKIN } from '../../../model';
import { NIGHT_EARTH } from '../../../theme';
import { drawn, geometryOf, instancedOf, shaded } from '../../field/context';
import { siteOn } from '../../stage';
import { LAYERS } from '../constants';
import type { OrbitContext } from '../context';
import { PIN_FRAGMENT, PIN_VERTEX } from '../shaders/pins';

export const PIN_SITES: readonly (readonly [part: PartId, site: Site])[] = [
  ...CITY_IDS.map((city) => [CITY_PINS[city], CITIES[city]] as const),
  ['pinGillam', GILLAM],
  ['pinRankin', RANKIN],
];

const KINDS = [0, 1, 2] as const;
const CORNERS = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1],
] as const;
const FACES = [0, 1, 2, 0, 2, 3] as const;
const LOOK = 3;
const POWER = { chosen: 1, city: 0.45, station: 0.7 } as const;

export interface Pins {
  readonly mesh: Mesh;
  show(city: CityId, isNear: boolean): void;
}

export function buildPins(context: OrbitContext): Pins {
  const corners = KINDS.flatMap((kind) => CORNERS.flatMap(([x, y]) => [x, y, kind]));
  const plain = geometryOf(
    { position: [3, corners] },
    KINDS.flatMap((kind) => FACES.map((corner) => kind * CORNERS.length + corner)),
  );
  const geometry = instancedOf(plain, {
    aAt: [3, PIN_SITES.flatMap(([, site]) => [...siteOn(site)])],
    aLook: [LOOK, new Float32Array(PIN_SITES.length * LOOK)],
  });
  const looks = geometry.getAttribute('aLook') as InstancedBufferAttribute;
  const material = shaded(
    context,
    { uTone: { value: new Color(NIGHT_EARTH.pin) } },
    {
      vertexShader: PIN_VERTEX,
      fragmentShader: PIN_FRAGMENT,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      side: DoubleSide,
    },
  );
  return {
    mesh: drawn(context, geometry, material, 'pins', LAYERS.pins),
    show(city, isNear) {
      PIN_SITES.forEach(([part], index) => {
        const isOpen = index >= CITY_IDS.length;
        const isChosen = part === CITY_PINS[city];
        const power = isOpen ? (isNear ? POWER.station : 0) : isChosen ? POWER.chosen : POWER.city;
        looks.setXYZ(index, isOpen ? 1 : 0, power, 0);
      });
      looks.needsUpdate = true;
    },
  };
}
