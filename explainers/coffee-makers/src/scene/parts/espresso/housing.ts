import { CircleGeometry, CylinderGeometry, SphereGeometry, Vector2 } from 'three';
import type { BufferGeometry } from 'three';
import { ESPRESSO_GEOMETRY } from '../../../model/layout';
import { PALETTE } from '../../finishes';
import { mergeGeometries } from '../../geometry/merge';
import type { StaticParts } from '../context';
import { bakedShade } from './interior';
import { tube } from './plumbing';
import { outline, prism, rectangle } from './prism';
import type { Corner } from './prism';
import type { Span } from './profiles';

const { footprint, dripTray, tank } = ESPRESSO_GEOMETRY;
const MACHINE = 'espressoMachine';
const DEPTH = footprint.depth / 2;
const WIDTH = footprint.width / 2;
const HEIGHT = footprint.height;
const HEAD_Y = ESPRESSO_GEOMETRY.group.topY;
const WALL = 0.002;
const ROUNDING = { top: 0.012, head: 0.005, foot: 0.003, tray: 0.009 } as const;
const BEVEL = { housing: 0.005, tray: 0.004, plate: 0.0012 } as const;
const FOOT = { height: 0.006, radius: 0.0075, inset: 0.014, sides: 16 } as const;
const FLAT = -Math.PI / 2;

const TRAY = { top: 0.032, width: 0.097 } as const;
const GRID = { x: [-0.152, -0.003], z: 0.092, holeRadius: 0.0026, pitch: 0.0105 } as const;
const HOLE_SEGMENTS = 8;
const HOLES = { x: [-0.145, -0.012], z: 0.084 } as const;
const WARMER = { x: [-0.127, 0.066], y: [HEIGHT - 0.001, HEIGHT + 0.003], z: 0.09 } as const;
const SLOTS = {
  x: [-0.114, 0.054],
  width: 0.0036,
  pitch: 0.0118,
  count: 13,
  depth: 0.0003,
} as const;
const LID = { x: [0.072, 0.13], y: [HEIGHT - 0.001, HEIGHT + 0.0025], z: 0.078 } as const;
const BADGE = { x: [-0.1362, -0.134], y: [0.262, 0.274], z: 0.024 } as const;

const SWITCH = { x: [-0.1372, -0.1345], y: [0.301, 0.321], halfWidth: 0.0085 } as const;
const SWITCH_Z = [-0.03, 0, 0.03] as const;
const ROCKER = {
  back: -0.1368,
  low: [-0.1379, 0.3032],
  high: [-0.1405, 0.3188],
  halfWidth: 0.0068,
};

const KNOB = { x: -0.103, y: 0.31, radius: 0.0115, depth: 0.017, taper: 0.92, sides: 24 } as const;
const KNOB_CAP = { radius: 0.0072, depth: 0.0016 } as const;
const WAND = { x: -0.112, y: 0.224, z: 0.109, ball: 0.0068, radius: 0.0038 } as const;
const WAND_PATH = [
  [WAND.x, WAND.y, WAND.z],
  [-0.1155, 0.2, WAND.z],
  [-0.1225, 0.078, WAND.z],
  [-0.1245, 0.06, WAND.z],
] as const;
const WAND_GRIP = [
  [-0.1135, 0.212, WAND.z],
  [-0.1168, 0.168, WAND.z],
] as const;
const GRIP_RADIUS = 0.0066;
const WAND_BEND = 0.03;

function housingCorners(inset: number): Corner[] {
  const bottom = FOOT.height + inset;
  return [
    [inset, bottom],
    [DEPTH - inset, bottom, ROUNDING.foot - inset],
    [DEPTH - inset, HEIGHT - inset, ROUNDING.top - inset],
    [-DEPTH + inset, HEIGHT - inset, ROUNDING.top - inset],
    [-DEPTH + inset, HEAD_Y + inset, ROUNDING.head - inset],
    [inset, HEAD_Y + inset],
  ];
}

function trayCorners(inset: number): Corner[] {
  const bottom = FOOT.height + inset;
  return [
    [dripTray.x[0] + inset, bottom, ROUNDING.tray - inset],
    [dripTray.x[1] - inset, bottom],
    [dripTray.x[1] - inset, TRAY.top - inset],
    [dripTray.x[0] + inset, TRAY.top - inset, ROUNDING.tray - inset],
  ];
}

interface Skin {
  readonly corners: (inset: number) => Corner[];
  readonly width: number;
  readonly bevel: number;
  readonly finish: 'steel' | 'plasticDark';
}

const INNER_TONES = { steel: 'steel', plasticDark: 'plasticMid' } as const;

const SKINS: readonly Skin[] = [
  { corners: housingCorners, width: WIDTH, bevel: BEVEL.housing, finish: 'steel' },
  { corners: trayCorners, width: TRAY.width, bevel: BEVEL.tray, finish: 'plasticDark' },
];

function outerSkin({ corners, width, bevel }: Skin): BufferGeometry {
  return prism(outline(corners(0)), [-width, width], { bevel });
}

function innerSkin({ corners, width, bevel, finish }: Skin): BufferGeometry {
  const inner = prism(outline(corners(WALL)), [-width + WALL, width - WALL], {
    inward: true,
    bevel: bevel - WALL,
  });
  return bakedShade(inner, PALETTE[INNER_TONES[finish]], HEIGHT);
}

export function unlitParts(): BufferGeometry {
  const rubber = feet().map((foot) => bakedShade(foot, PALETTE.rubber, HEIGHT));
  return mergeGeometries([...SKINS.map(innerSkin), ...rubber]);
}

function slab(x: Span, y: Span, halfWidth: number, bevel: number = BEVEL.plate): BufferGeometry {
  return prism(rectangle(x, y), [-halfWidth, halfWidth], { bevel });
}

function holes(): BufferGeometry[] {
  const geometries: BufferGeometry[] = [];
  for (let x = HOLES.x[0]; x <= HOLES.x[1]; x += GRID.pitch) {
    for (let z = -HOLES.z; z <= HOLES.z + 1e-6; z += GRID.pitch) {
      const hole = new CircleGeometry(GRID.holeRadius, HOLE_SEGMENTS);
      geometries.push(hole.rotateX(FLAT).translate(x, dripTray.topY + 0.0002, z));
    }
  }
  return geometries;
}

function warmerSlots(): BufferGeometry[] {
  const first = (-(SLOTS.count - 1) / 2) * SLOTS.pitch;
  const half = SLOTS.width / 2;
  return Array.from({ length: SLOTS.count }, (_, index) => {
    const z = first + index * SLOTS.pitch;
    const top = WARMER.y[1];
    return prism(rectangle(SLOTS.x, [z - half, z + half]), [top, top + SLOTS.depth]).rotateX(FLAT);
  });
}

function bezels(): BufferGeometry[] {
  return SWITCH_Z.map((z) =>
    prism(rectangle(SWITCH.x, SWITCH.y), [z - SWITCH.halfWidth, z + SWITCH.halfWidth], {
      bevel: BEVEL.plate,
    }),
  );
}

export function rocker(z: number): BufferGeometry {
  const [lowX, lowY] = ROCKER.low;
  const [highX, highY] = ROCKER.high;
  const side = [
    new Vector2(lowX, lowY),
    new Vector2(ROCKER.back, lowY),
    new Vector2(ROCKER.back, highY),
    new Vector2(highX, highY),
  ];
  return prism(side, [z - ROCKER.halfWidth, z + ROCKER.halfWidth]);
}

export const LAMP_Z = SWITCH_Z[0];

function feet(): BufferGeometry[] {
  const xs = [dripTray.x[0] + FOOT.inset, DEPTH - FOOT.inset];
  const zs = [-WIDTH + FOOT.inset, WIDTH - FOOT.inset];
  return xs.flatMap((x) =>
    zs.map((z) =>
      new CylinderGeometry(FOOT.radius, FOOT.radius * 1.1, FOOT.height, FOOT.sides).translate(
        x,
        FOOT.height / 2,
        z,
      ),
    ),
  );
}

function knob(): BufferGeometry[] {
  const body = new CylinderGeometry(KNOB.radius * KNOB.taper, KNOB.radius, KNOB.depth, KNOB.sides)
    .rotateX(Math.PI / 2)
    .translate(KNOB.x, KNOB.y, WIDTH + KNOB.depth / 2);
  const cap = new CylinderGeometry(KNOB_CAP.radius, KNOB_CAP.radius, KNOB_CAP.depth, KNOB.sides)
    .rotateX(Math.PI / 2)
    .translate(KNOB.x, KNOB.y, WIDTH + KNOB.depth + KNOB_CAP.depth / 2);
  return [body, cap];
}

export function addHousing(parts: StaticParts): void {
  const steel = [
    slab(GRID.x, [TRAY.top, dripTray.topY], GRID.z),
    slab(WARMER.x, WARMER.y, WARMER.z),
  ];
  const [body, cap] = knob();
  const dark = [
    ...holes(),
    ...warmerSlots(),
    slab(LID.x, LID.y, LID.z),
    ...bezels(),
    ...SWITCH_Z.slice(1).map(rocker),
    body,
    tube(WAND_GRIP, GRIP_RADIUS),
  ];
  SKINS.forEach((skin) => parts.add(MACHINE, skin.finish, outerSkin(skin), 'glass'));
  steel.forEach((part) => parts.add(MACHINE, 'steel', part, 'glass'));
  dark.forEach((part) => parts.add(MACHINE, 'plasticDark', part, 'glass'));
  parts.add(MACHINE, 'chrome', slab(BADGE.x, BADGE.y, BADGE.z));
  parts.add(MACHINE, 'chrome', cap);
  addWand(parts);
}

function addWand(parts: StaticParts): void {
  const ball = new SphereGeometry(WAND.ball, 14, 10).translate(WAND.x, WAND.y, WAND.z);
  const stub = new CylinderGeometry(WAND.radius, WAND.radius, WAND.z - WIDTH, 12)
    .rotateX(Math.PI / 2)
    .translate(WAND.x, WAND.y, (WAND.z + WIDTH) / 2);
  parts.add(MACHINE, 'chrome', ball);
  parts.add(MACHINE, 'chrome', stub);
  parts.add(MACHINE, 'chrome', tube(WAND_PATH, WAND.radius, WAND_BEND));
}

function tankBox(inset: number, z: Span, top = tank.y[1] - inset, inward = false) {
  return prism(
    rectangle([tank.x[0] + inset, tank.x[1] - inset], [tank.y[0] + inset, top]),
    [z[0] + inset, z[1] - inset],
    { inward },
  );
}

export function addTank(parts: StaticParts): void {
  parts.add('espressoTank', 'tank', tankBox(0, tank.z), 'glass');
  parts.add('espressoTank', 'tank', tankBox(WALL, tank.z, undefined, true), 'glass');
}

const WATER_INSET = WALL + 0.0002;

export const TANK_WATER_TOP = tank.y[0] + tank.fillShare * (tank.y[1] - tank.y[0]);

export function tankWater(full: boolean): BufferGeometry {
  return tankBox(WATER_INSET, [tank.z[0], full ? tank.z[1] : WATER_INSET], TANK_WATER_TOP);
}
