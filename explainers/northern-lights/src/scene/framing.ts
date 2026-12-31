import { Box3, Vector3 } from 'three';
import { toDegrees, toRadians } from '@core/math';
import { frameBox } from '@core/scene/frameBox';
import type { CameraPose } from '@core/scene/frameBox';
import { framingSlopes, lensSlope } from '@core/scene/lens';
import type { FramingSlopes, ViewportSize } from '@core/scene/lens';
import type { AssemblyState, CameraView, RingReading, Site } from '../ids';
import { CITIES, EYE_M, FLARE, KM_PER_DEGREE, STAND_RANGE, smoothCurve } from '../model';
import type { Curve } from '../model';
import { azel, radiiAt, siteOn } from './stage';

export interface ViewArea {
  readonly slopes: FramingSlopes;
  readonly small: boolean;
}

export interface ViewPose extends CameraPose {
  readonly zoom: number;
  readonly near: number;
  readonly far: number;
}

export interface Reach {
  readonly least: number;
  readonly most: number;
}

export const FIELD_DEG = 34;

const SMALL_AREA_PX = 400;

export function isSmall({ width, height, safe }: ViewportSize): boolean {
  const [across, down] = [width - safe.left - safe.right, height - safe.top - safe.bottom];
  return Math.min(across, down) <= SMALL_AREA_PX;
}

export function areaOf(size: ViewportSize): ViewArea {
  return { slopes: framingSlopes(size, lensSlope(FIELD_DEG)), small: isSmall(size) };
}

export const PLANES = {
  ground: { near: 0.2, far: 20_000 },
  orbit: { near: 0.004, far: 40 },
  field: { near: 0.5, far: 600 },
} as const;

const FIXED: Reach = { least: 1, most: 1 };
const LOOSE: Reach = { least: 0.5, most: 2 };

export const REACH: Readonly<Record<CameraView, Reach>> = {
  sky: FIXED,
  bay: { least: 0.6, most: 2.5 },
  ring: { least: 0.6, most: 1.6 },
  curtain: { least: 0.6, most: 1.8 },
  whole: LOOSE,
  tail: LOOSE,
};

interface Half {
  readonly high: number;
  readonly wide: number;
}

interface Lens {
  readonly zoom: number;
  readonly highDeg: number;
}

function lensFor({ horizontal, vertical }: FramingSlopes, { high, wide }: Half): Lens {
  const zoom = Math.min(
    vertical / Math.tan(toRadians(high)),
    horizontal / Math.tan(toRadians(wide)),
  );
  return { zoom, highDeg: toDegrees(Math.atan(vertical / zoom)) };
}

const STAND_KM = [STAND_RANGE.min, 40, 82, 300, STAND_RANGE.max] as const;

function overTheWalk(values: readonly number[]): Curve {
  return smoothCurve(STAND_KM.map((km, index) => [km, values[index]] as const));
}

export const SKY_LOOK = {
  azimuthDeg: 18,
  small: { height: overTheWalk([72, 52, 26, 20, 15]), high: overTheWalk([43, 40, 35, 27, 21]) },
  wide: { height: overTheWalk([74, 56, 31, 24, 17]), high: overTheWalk([46, 44, 40, 32, 25]) },
  leastWide: 22,
} as const;

function skyPose(standKm: number, { slopes, small }: ViewArea): ViewPose {
  const look = small ? SKY_LOOK.small : SKY_LOOK.wide;
  const high = look.high(standKm);
  const { zoom, highDeg } = lensFor(slopes, { high, wide: SKY_LOOK.leastWide });
  const position = new Vector3(0, EYE_M, 0);
  const middle = look.height(standKm) + highDeg - high;
  const target = position.clone().add(azel(SKY_LOOK.azimuthDeg, middle));
  return { position, target, zoom, ...PLANES.ground };
}

interface OrbitLook {
  readonly from: Site & { readonly heightKm: number };
  readonly to: Site & { readonly heightKm: number };
  readonly half: Readonly<Record<'small' | 'wide', Half>>;
}

export const CURTAIN_KM = { south: 700, up: 200, middle: 185 } as const;

const ORBIT_LOOKS: Readonly<Record<'bay' | 'curtain', OrbitLook>> = {
  bay: {
    from: { latitude: 50.4, longitude: -96.8, heightKm: 420 },
    to: { latitude: 59.6, longitude: -92.6, heightKm: 100 },
    half: { small: { high: 13, wide: 17 }, wide: { high: 17, wide: 15 } },
  },
  curtain: {
    from: {
      latitude: FLARE.latitude - CURTAIN_KM.south / KM_PER_DEGREE,
      longitude: FLARE.longitude,
      heightKm: CURTAIN_KM.up,
    },
    to: { ...FLARE, heightKm: CURTAIN_KM.middle },
    half: { small: { high: 20, wide: 17 }, wide: { high: 22, wide: 17 } },
  },
};

const RING_LOOK = {
  latitude: 40,
  south: 5,
  radii: 2.6,
  small: { to: { latitude: 70, radii: 0.76 }, half: { high: 12, wide: 19.9 } },
  wide: { to: { latitude: 56, radii: 0.4 }, half: { high: 21, wide: 19.6 } },
} as const;

function orbitPose(view: 'bay' | 'curtain', { slopes, small }: ViewArea): ViewPose {
  const { from, to, half } = ORBIT_LOOKS[view];
  return {
    position: siteOn(from, radiiAt(from.heightKm)),
    target: siteOn(to, radiiAt(to.heightKm)),
    zoom: lensFor(slopes, half[small ? 'small' : 'wide']).zoom,
    ...PLANES.orbit,
  };
}

function ringPose({ midnightDeg, city, turned }: RingReading, area: ViewArea): ViewPose {
  const { to, half } = RING_LOOK[area.small ? 'small' : 'wide'];
  const lowest = turned ? CITIES[city].latitude - RING_LOOK.south : RING_LOOK.latitude;
  const latitude = Math.min(RING_LOOK.latitude, lowest);
  return {
    position: siteOn({ latitude, longitude: midnightDeg }, RING_LOOK.radii),
    target: siteOn({ latitude: to.latitude, longitude: midnightDeg }, to.radii),
    zoom: lensFor(area.slopes, half).zoom,
    ...PLANES.orbit,
  };
}

interface FieldLook {
  readonly left: number;
  readonly right: Readonly<Record<'small' | 'wide', number>>;
  readonly low: number;
  readonly high: number;
  readonly from: Vector3;
}

const FIELD_LOOKS: Readonly<Record<'whole' | 'tail', FieldLook>> = {
  whole: {
    left: -18,
    right: { small: 34, wide: 30 },
    low: -14,
    high: 14,
    from: new Vector3(-0.12, 0.2, 1).normalize(),
  },
  tail: {
    left: -1.6,
    right: { small: 31, wide: 27 },
    low: -8,
    high: 4,
    from: new Vector3(0.1, 0.14, 1).normalize(),
  },
};

const FIELD_MARGIN = 1.02;

function fieldPose(view: 'whole' | 'tail', { slopes, small }: ViewArea): ViewPose {
  const { left, right, low, high, from } = FIELD_LOOKS[view];
  const box = new Box3(
    new Vector3(left, low, -1),
    new Vector3(right[small ? 'small' : 'wide'], high, 1),
  );
  return { ...frameBox(box, from, slopes, FIELD_MARGIN), zoom: 1, ...PLANES.field };
}

export function poseOf({ view, place, ring }: AssemblyState, area: ViewArea): ViewPose {
  switch (view) {
    case 'sky':
      return skyPose(place.standKm, area);
    case 'bay':
    case 'curtain':
      return orbitPose(view, area);
    case 'ring':
      return ringPose(ring, area);
    case 'whole':
    case 'tail':
      return fieldPose(view, area);
  }
}
