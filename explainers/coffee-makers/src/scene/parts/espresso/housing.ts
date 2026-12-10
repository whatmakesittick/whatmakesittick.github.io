import {
  CircleGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  MeshBasicMaterial,
  SphereGeometry,
  Vector2,
  Vector3,
} from 'three';
import type { BufferGeometry, ColorRepresentation, Mesh } from 'three';
import { ESPRESSO_GEOMETRY } from '../../../model/layout';
import { PALETTE } from '../../finishes';
import { COFFEE_LIGHTS } from '../../lighting';
import { mergeGeometries } from '../../geometry/merge';
import { applyCut } from '../cut';
import { registered, trackedMesh } from '../context';
import type { PartContext, StaticParts } from '../context';
import { HOUSING } from './espressoLooks';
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
const PANEL = { inset: 0.012, raise: 0.0014, bevel: 0.0012, edge: 0.0075, screw: 0.0022 } as const;
const SHADE = { ambient: 0.62, key: 0.34 } as const;
const KEY = new Vector3(...COFFEE_LIGHTS.key.direction).normalize();
const normal = new Vector3();

const TRAY = { top: 0.032, width: 0.097 } as const;
const GRID = { x: [-0.152, -0.003], z: 0.092, holeRadius: 0.0026, pitch: 0.0105 } as const;
const HOLE_SEGMENTS = 8;
const HOLES = { x: [-0.145, -0.012], z: 0.084 } as const;
const WARMER = { x: [-0.127, 0.066], y: [HEIGHT - 0.001, HEIGHT + 0.003], z: 0.09 } as const;
const SLOTS = { x: [-0.114, 0.054], width: 0.0036, pitch: 0.0118, count: 13, depth: 3e-4 } as const;
const LID = { x: [0.072, 0.13], y: [HEIGHT - 0.001, HEIGHT + 0.0025], z: 0.078 } as const;
const BADGE = { x: [-0.1362, -0.134], y: [0.262, 0.274], z: 0.024 } as const;

const SWITCH = { x: [-0.1372, -0.1345], y: [0.301, 0.321], halfWidth: 0.0085 } as const;
const SWITCH_Z = [-0.03, 0, 0.03] as const;
const ROCKER_SIDE = [
  [-0.1379, 0.3032],
  [-0.1368, 0.3032],
  [-0.1368, 0.3188],
  [-0.1405, 0.3188],
] as const;
const ROCKER_HALF = 0.0068;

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

type Skin = readonly [corners: (inset: number) => Corner[], width: number, bevel: number];
const BODY: Skin = [housingCorners, WIDTH, BEVEL.housing];
const BASE: Skin = [trayCorners, TRAY.width, BEVEL.tray];

function skin([corners, width, bevel]: Skin, inset = 0): BufferGeometry {
  const options = { inward: inset > 0, bevel: bevel - inset };
  return prism(outline(corners(inset)), [inset - width, width - inset], options);
}

function bakedShade(geometry: BufferGeometry, base: ColorRepresentation): BufferGeometry {
  const tone = new Color(base);
  const normals = geometry.getAttribute('normal');
  const colors: number[] = [];
  for (let index = 0; index < normals.count; index += 1) {
    normal.fromBufferAttribute(normals, index);
    const shade = SHADE.ambient + SHADE.key * Math.max(0, normal.dot(KEY));
    colors.push(tone.r * shade, tone.g * shade, tone.b * shade);
  }
  return geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
}

export function interior(context: PartContext): Mesh {
  const rubber = feet().map((foot) => bakedShade(foot, PALETTE.rubber));
  const walls = [
    bakedShade(skin(BODY, WALL), PALETTE.steel),
    bakedShade(skin(BASE, WALL), PALETTE.plasticMid),
  ];
  const geometry = mergeGeometries([...walls, ...rubber]);
  const material = new MeshBasicMaterial({ vertexColors: true, side: DoubleSide });
  applyCut(registered(context, MACHINE, material), 'shell');
  return trackedMesh(context, geometry, material);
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

export function rocker(z: number): BufferGeometry {
  const side = ROCKER_SIDE.map(([x, y]) => new Vector2(x, y));
  return prism(side, [z - ROCKER_HALF, z + ROCKER_HALF]);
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

function sideways(top: number, bottom: number, depth: number, at: number): CylinderGeometry {
  return new CylinderGeometry(top, bottom, depth, KNOB.sides)
    .rotateX(Math.PI / 2)
    .translate(KNOB.x, KNOB.y, at + depth / 2);
}

function panels(): BufferGeometry[] {
  const { inset, raise, bevel } = PANEL;
  const face = outline(housingCorners(inset));
  const sides = [-WIDTH, WIDTH].map((z) => prism(face, [z - raise, z + raise], { bevel }));
  const back = slab(
    [DEPTH - raise, DEPTH + raise],
    [FOOT.height + inset, HEIGHT - inset],
    WIDTH - inset,
    bevel,
  );
  return [...sides, back];
}

function screws(): BufferGeometry[] {
  const { edge } = PANEL;
  const [low, high, back] = [FOOT.height + edge, HEIGHT - edge, DEPTH - edge];
  const spots = [-1, 1].flatMap((side) => [
    [edge, low, side * WIDTH],
    [back, low, side * WIDTH],
    [back, high, side * WIDTH],
    [edge - DEPTH, high, side * WIDTH],
    [DEPTH, low + edge, side * (WIDTH - edge)],
    [DEPTH, high - edge, side * (WIDTH - edge)],
  ]);
  return spots.map(([x, y, z]) => new SphereGeometry(PANEL.screw, 8, 4).translate(x, y, z));
}

function wand(): BufferGeometry[] {
  const ball = new SphereGeometry(WAND.ball, 14, 10).translate(WAND.x, WAND.y, WAND.z);
  const stub = new CylinderGeometry(WAND.radius, WAND.radius, WAND.z - WIDTH, 12)
    .rotateX(Math.PI / 2)
    .translate(WAND.x, WAND.y, (WAND.z + WIDTH) / 2);
  return [ball, stub, tube(WAND_PATH, WAND.radius, WAND_BEND)];
}

export function addHousing(parts: StaticParts): void {
  const steel = [
    skin(BODY),
    ...panels(),
    slab(GRID.x, [TRAY.top, dripTray.topY], GRID.z),
    slab(WARMER.x, WARMER.y, WARMER.z),
  ];
  const dark = [
    skin(BASE),
    ...holes(),
    ...warmerSlots(),
    slab(LID.x, LID.y, LID.z),
    ...SWITCH_Z.map((z) => slab(SWITCH.x, SWITCH.y, SWITCH.halfWidth).translate(0, 0, z)),
    ...SWITCH_Z.slice(1).map(rocker),
    sideways(KNOB.radius * KNOB.taper, KNOB.radius, KNOB.depth, WIDTH),
    tube(WAND_GRIP, GRIP_RADIUS),
    ...screws(),
  ];
  const chrome = [
    slab(BADGE.x, BADGE.y, BADGE.z),
    sideways(KNOB_CAP.radius, KNOB_CAP.radius, KNOB_CAP.depth, WIDTH + KNOB.depth),
    ...wand(),
  ];
  steel.forEach((part) => parts.add(MACHINE, HOUSING, part, 'glass'));
  dark.forEach((part) => parts.add(MACHINE, 'plasticDark', part, 'glass'));
  chrome.forEach((part) => parts.add(MACHINE, 'chrome', part));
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
