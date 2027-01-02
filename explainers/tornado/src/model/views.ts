import { lerp, smoothstep } from '@core/math';
import type { FramingSlopes } from '@core/scene/lens';
import type {
  AreaShape,
  AssemblyState,
  CameraView,
  LandAt,
  PaceReading,
  Plan,
  Pose,
  PresetId,
  RegionBox,
  TornadoInputs,
} from '../ids';
import { minutesAt } from './clock';
import { funnelAxisAt, headHeightM, touchesGround, wallDropM } from './funnel';
import { HOUSE_AT, RING_FROM, ROADSIDE_AT } from './layout';
import { framePose, overHills, standingPose } from './pose';
import { dayTornado } from './tornado';

type Seen = Pick<AssemblyState, 'view' | 'storm' | 'tornado' | 'house' | 'radar'>;

interface From {
  readonly deg: number;
  readonly rise: number;
}

interface View {
  readonly wide: RegionBox;
  readonly tall: RegionBox;
  readonly from: From | Plan;
  readonly eyeM: number;
  readonly ground?: Readonly<Record<AreaShape, number>>;
  readonly reach: Readonly<Record<'least' | 'most', number>>;
}

const MARGIN = 1.03;
const USUAL_REACH = { least: 0.45, most: 2.2 } as const;
const FAR_REACH = { least: 0.2, most: 1.5 } as const;
const DOWN_TO_THE_TORNADO = { least: 0.08, most: 1.5 } as const;
const HOUSE_REACH = { least: 0.6, most: 4 } as const;

const [HOUSE_X, HOUSE_Z] = HOUSE_AT;
const VIEWS: Readonly<Record<Exclude<CameraView, 'inside'>, View>> = {
  whole: {
    wide: { x: [-9000, 21_000], y: [0, 14_200], z: [-9000, 5000] },
    tall: { x: [-7000, 12_500], y: [0, 15_000], z: [-6500, 3500] },
    from: { deg: 140, rise: 0 },
    eyeM: 140,
    ground: { wide: 0.1, tall: 0.18 },
    reach: DOWN_TO_THE_TORNADO,
  },
  ring: {
    wide: { x: [-1000, 1000], y: [60, 2760], z: [-1000, 1000] },
    tall: { x: [-1000, 1000], y: [-360, 3340], z: [-1000, 1000] },
    from: RING_FROM,
    eyeM: 3240,
    reach: USUAL_REACH,
  },
  funnel: {
    wide: { x: [-300, 300], y: [-160, 1150], z: [-400, 400] },
    tall: { x: [-280, 280], y: [-250, 1180], z: [-340, 340] },
    from: { deg: 85, rise: 0 },
    eyeM: 3.2,
    reach: USUAL_REACH,
  },
  beside: {
    wide: { x: [-430, 210], y: [-110, 700], z: [-120, 320] },
    tall: { x: [-420, 200], y: [-180, 780], z: [-120, 320] },
    from: ROADSIDE_AT,
    eyeM: 1.75,
    reach: USUAL_REACH,
  },
  giant: {
    wide: { x: [-2500, 2300], y: [0, 1400], z: [-500, 500] },
    tall: { x: [-2400, 2200], y: [0, 1400], z: [-500, 500] },
    from: { deg: 165, rise: 0 },
    eyeM: 24,
    ground: { wide: 0.14, tall: 0.18 },
    reach: USUAL_REACH,
  },
  house: {
    wide: { x: [HOUSE_X - 7, HOUSE_X + 8.5], y: [0, 6], z: [HOUSE_Z - 6, HOUSE_Z + 6] },
    tall: { x: [HOUSE_X - 7, HOUSE_X + 8], y: [0, 6], z: [HOUSE_Z - 6, HOUSE_Z + 6] },
    from: { deg: 124, rise: 0 },
    eyeM: 2.3,
    ground: { wide: 0.16, tall: 0.2 },
    reach: HOUSE_REACH,
  },
  rope: {
    wide: { x: [-480, 100], y: [-130, 960], z: [-260, 640] },
    tall: { x: [-480, 100], y: [-240, 1000], z: [-180, 630] },
    from: { deg: 270, rise: 0 },
    eyeM: 2.6,
    reach: USUAL_REACH,
  },
  radar: {
    wide: { x: [-12_500, 22_000], y: [-1200, 9500], z: [-25_000, 8500] },
    tall: { x: [-12_000, 21_000], y: [-2000, 9500], z: [-26_000, 8500] },
    from: { deg: 188, rise: 0.62 },
    eyeM: 200,
    reach: FAR_REACH,
  },
};

const OVER_THE_RADAR: View = {
  wide: { x: [-9000, 24_000], y: [-1500, 13_500], z: [-16_000, 9000] },
  tall: { x: [-8000, 21_000], y: [-2500, 14_000], z: [-14_000, 8000] },
  from: { deg: 150, rise: 0.36 },
  eyeM: 140,
  reach: FAR_REACH,
};

const INSIDE = {
  eyeM: 42,
  asideShare: 0.25,
  aimM: 760,
  underHeadM: 20,
  zoom: { wide: 0.5, tall: 0.46 },
  reach: { least: 0.85, most: 1.05 },
} as const;

const OVER_THE_SLAB = { eyeM: 6, from: 195, to: 220 } as const;
const BASE_ROOM_M = 150;
const LEAST_ACROSS = 0.55;
const SEES_THE_TORNADO: ReadonlySet<CameraView> = new Set([
  'whole',
  'funnel',
  'beside',
  'giant',
  'rope',
]);

const PACES: Readonly<Record<CameraView, number>> = {
  whole: 30,
  ring: 10,
  funnel: 1,
  inside: 1,
  beside: 1,
  giant: 1,
  house: 1,
  rope: 1,
  radar: 30,
};

const HELD_VIEWS: Readonly<Record<Exclude<PresetId, 'inside'>, CameraView>> = {
  storm: 'whole',
  spin: 'ring',
  funnel: 'funnel',
  house: 'house',
  end: 'rope',
  radar: 'radar',
};

const EVERY_TIME: readonly PresetId[] = ['funnel', 'end', 'radar'];
const STAND_VIEWS = { inside: 'inside', outside: 'beside', compare: 'giant' } as const;

export function viewOf(
  { preset, held, stand }: Pick<TornadoInputs, 'preset' | 'held' | 'stand'>,
  unit: number,
): CameraView {
  if (preset === 'inside') {
    const stands = held || touchesGround(dayTornado(minutesAt(unit)));
    return stands ? STAND_VIEWS[held || stand !== 'compare' ? stand : 'outside'] : 'funnel';
  }
  return held || EVERY_TIME.includes(preset) ? HELD_VIEWS[preset] : 'funnel';
}

export function paceOf(view: CameraView): PaceReading {
  return { storm: PACES[view], tornado: 1 };
}

export function shapeOf({ horizontal, vertical }: FramingSlopes): AreaShape {
  return horizontal >= vertical ? 'wide' : 'tall';
}

export function reachOf(view: CameraView): View['reach'] {
  return view === 'inside' ? INSIDE.reach : VIEWS[view].reach;
}

function onLand(box: RegionBox, landM: number): RegionBox {
  return { ...box, y: [box.y[0] + landM, box.y[1] + landM] };
}

export function isOverTheRadar({ view, radar }: Pick<Seen, 'view' | 'radar'>): boolean {
  return view === 'whole' && radar.ground;
}

function shotOf(view: Exclude<CameraView, 'inside'>, { radar }: Pick<Seen, 'radar'>): View {
  return isOverTheRadar({ view, radar }) ? OVER_THE_RADAR : VIEWS[view];
}

export function regionBox(
  { view, storm, tornado, radar }: Seen,
  shape: AreaShape,
  landAt: LandAt,
): RegionBox {
  if (view === 'inside') {
    const [x, z] = tornado.foot;
    const half = Math.max(tornado.footM, tornado.headM) / 2;
    return { x: [x - half, x + half], y: [0, storm.baseM], z: [z - half, z + half] };
  }
  const box = shotOf(view, { radar })[shape];
  if (view === 'house') return onLand(box, landAt(...HOUSE_AT));
  if (view !== 'funnel') return box;
  return { ...box, y: [box.y[0], Math.max(box.y[1], storm.baseM + BASE_ROOM_M)] };
}

function insidePose({ storm, tornado }: Seen, shape: AreaShape, landAt: LandAt): Pose {
  const aimM = Math.min(INSIDE.aimM, headHeightM(storm.baseM) - INSIDE.underHeadM);
  const [footX, footZ] = funnelAxisAt(tornado, storm.baseM, INSIDE.eyeM);
  const [aimX, aimZ] = funnelAxisAt(tornado, storm.baseM, aimM);
  const away = Math.hypot(footX - aimX, footZ - aimZ) || 1;
  const aside = (tornado.footM / 2) * INSIDE.asideShare;
  const x = footX + ((footX - aimX) / away) * aside;
  const z = footZ + ((footZ - aimZ) / away) * aside;
  return {
    position: [x, landAt(x, z) + INSIDE.eyeM, z],
    target: [aimX, aimM, aimZ],
    zoom: INSIDE.zoom[shape],
  };
}

function eyeOver(eyeM: number, house: Seen['house']): number {
  if (!house) return eyeM;
  const { from, to } = OVER_THE_SLAB;
  return lerp(eyeM, OVER_THE_SLAB.eyeM, smoothstep(house.gustKmh, from, to));
}

function isPlace(from: From | Plan): from is Plan {
  return Array.isArray(from);
}

export function viewPose(seen: Seen, slopes: FramingSlopes, landAt: LandAt): Pose {
  const shape = shapeOf(slopes);
  if (seen.view === 'inside') return insidePose(seen, shape, landAt);
  const { from, ground, eyeM: usualM } = shotOf(seen.view, seen);
  const eyeM = eyeOver(usualM, seen.house);
  const box = regionBox(seen, shape, landAt);
  const room = {
    horizontal: Math.max(slopes.horizontal, slopes.vertical * LEAST_ACROSS),
    vertical: slopes.vertical,
  };
  const pose = isPlace(from)
    ? standingPose({ box, at: from, eyeM, margin: MARGIN }, room, landAt)
    : framePose(
        {
          box,
          fromDeg: from.deg,
          rise: from.rise,
          eyeM,
          margin: MARGIN,
          ground: ground?.[shape],
        },
        room,
        landAt,
      );
  return SEES_THE_TORNADO.has(seen.view) ? overHills(pose, seen.tornado.foot, landAt) : pose;
}

export function coverBox({ view, storm, tornado }: Seen, landAt: LandAt): RegionBox | null {
  if (view === 'house') {
    const walls: RegionBox = {
      x: [HOUSE_X - 6, HOUSE_X + 6],
      y: [0, 5.5],
      z: [HOUSE_Z - 5, HOUSE_Z + 5],
    };
    return onLand(walls, landAt(...HOUSE_AT));
  }
  if (view !== 'funnel' && view !== 'beside' && view !== 'rope') return null;
  const [x, z] = tornado.foot;
  const half = Math.max(tornado.footM, wallDropM(storm.baseM)) / 2;
  return {
    x: [Math.min(x, 0) - half, Math.max(x, 0) + half],
    y: [Math.max(0, tornado.tipM), headHeightM(storm.baseM)],
    z: [Math.min(z, 0) - half, Math.max(z, 0) + half],
  };
}
