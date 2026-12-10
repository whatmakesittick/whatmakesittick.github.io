import { CircleGeometry, CylinderGeometry, SphereGeometry } from 'three';
import type { BufferGeometry } from 'three';
import { box } from '@core/scene/geometry/box';
import { ESPRESSO_GEOMETRY } from '../../../model/layout';
import type { StaticParts } from '../context';
import { tube } from './plumbing';
import { outline, prism, rectangle } from './prism';
import type { Corner } from './prism';
import type { Span } from './profiles';

const { footprint, dripTray, tank } = ESPRESSO_GEOMETRY;
const MACHINE = 'espressoMachine';
const DEPTH = footprint.depth / 2;
const WIDTH = footprint.width / 2;
const HEAD_Y = ESPRESSO_GEOMETRY.group.topY;
const WALL = 0.002;
const ROUNDING = { top: 0.012, head: 0.005, foot: 0.003, tray: 0.009 } as const;

const TRAY = { top: 0.032, width: 0.097 } as const;
const GRID = { x: [-0.152, -0.003], z: 0.092, holeRadius: 0.0026, pitch: 0.0128 } as const;
const HOLES = { x: [-0.142, -0.016], z: 0.08 } as const;

const SWITCH = { x: [-0.1405, -0.1345], y: [0.301, 0.321], halfWidth: 0.0085 } as const;
const SWITCH_Z = [-0.03, 0, 0.03] as const;

const KNOB = { x: -0.103, y: 0.31, radius: 0.0115, depth: 0.017 } as const;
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
const LID = { x: [0.072, 0.133], z: 0.078, thickness: 0.0025 } as const;

function housingCorners(inset: number): Corner[] {
  return [
    [inset, inset],
    [DEPTH - inset, inset, ROUNDING.foot - inset],
    [DEPTH - inset, footprint.height - inset, ROUNDING.top - inset],
    [-DEPTH + inset, footprint.height - inset, ROUNDING.top - inset],
    [-DEPTH + inset, HEAD_Y + inset, ROUNDING.head - inset],
    [inset, HEAD_Y + inset],
  ];
}

function trayCorners(inset: number): Corner[] {
  return [
    [dripTray.x[0] + inset, inset, ROUNDING.tray - inset],
    [dripTray.x[1] - inset, inset],
    [dripTray.x[1] - inset, TRAY.top - inset],
    [dripTray.x[0] + inset, TRAY.top - inset, ROUNDING.tray - inset],
  ];
}

function hollow(parts: StaticParts, corners: (inset: number) => Corner[], width: number): void {
  parts.add(MACHINE, 'plasticDark', prism(outline(corners(0)), [-width, width]));
  parts.add(
    MACHINE,
    'plasticDark',
    prism(outline(corners(WALL)), [-width + WALL, width - WALL], true),
  );
}

function holes(): BufferGeometry[] {
  const geometries: BufferGeometry[] = [];
  for (let x = HOLES.x[0]; x <= HOLES.x[1]; x += GRID.pitch) {
    for (let z = -HOLES.z; z <= HOLES.z + 1e-6; z += GRID.pitch) {
      const hole = new CircleGeometry(GRID.holeRadius, 10);
      geometries.push(hole.rotateX(-Math.PI / 2).translate(x, dripTray.topY + 0.0002, z));
    }
  }
  return geometries;
}

function switches(): BufferGeometry[] {
  return SWITCH_Z.map((z) =>
    box({
      minX: SWITCH.x[0],
      maxX: SWITCH.x[1],
      minY: SWITCH.y[0],
      maxY: SWITCH.y[1],
      minZ: z - SWITCH.halfWidth,
      maxZ: z + SWITCH.halfWidth,
    }),
  );
}

function knob(): BufferGeometry {
  return new CylinderGeometry(KNOB.radius * 0.92, KNOB.radius, KNOB.depth, 24)
    .rotateX(Math.PI / 2)
    .translate(KNOB.x, KNOB.y, WIDTH + KNOB.depth / 2);
}

export function addHousing(parts: StaticParts): void {
  parts.add(MACHINE, 'steel', prism(outline(housingCorners(0)), [-WIDTH, WIDTH]));
  parts.add(
    MACHINE,
    'inside',
    prism(outline(housingCorners(WALL)), [-WIDTH + WALL, WIDTH - WALL], true),
  );
  hollow(parts, trayCorners, TRAY.width);
  parts.add(
    MACHINE,
    'steel',
    prism(rectangle(GRID.x, [TRAY.top, dripTray.topY]), [-GRID.z, GRID.z]),
  );
  holes().forEach((hole) => parts.add(MACHINE, 'plasticDark', hole));
  switches().forEach((part) => parts.add(MACHINE, 'plasticDark', part));
  parts.add(MACHINE, 'plasticDark', knob());
  parts.add(
    MACHINE,
    'plasticDark',
    prism(rectangle(LID.x, [footprint.height - 0.001, footprint.height + LID.thickness]), [
      -LID.z,
      LID.z,
    ]),
  );
  addWand(parts);
}

function addWand(parts: StaticParts): void {
  const ball = new SphereGeometry(WAND.ball, 14, 10).translate(WAND.x, WAND.y, WAND.z);
  const stub = new CylinderGeometry(WAND.radius, WAND.radius, WAND.z - WIDTH, 12)
    .rotateX(Math.PI / 2)
    .translate(WAND.x, WAND.y, (WAND.z + WIDTH) / 2);
  parts.add(MACHINE, 'steel', ball);
  parts.add(MACHINE, 'steel', stub);
  parts.add(MACHINE, 'steel', tube(WAND_PATH, WAND.radius, 0.03));
  parts.add(MACHINE, 'plasticDark', tube(WAND_GRIP, GRIP_RADIUS));
}

function tankBox(inset: number, z: Span, top: number = tank.y[1] - inset): BufferGeometry {
  return prism(
    rectangle([tank.x[0] + inset, tank.x[1] - inset], [tank.y[0] + inset, top]),
    [z[0] + inset, z[1] - inset],
    false,
  );
}

export function addTank(parts: StaticParts): void {
  parts.add('espressoTank', 'tank', tankBox(0, tank.z), 'glass');
  const inner = prism(
    rectangle([tank.x[0] + WALL, tank.x[1] - WALL], [tank.y[0] + WALL, tank.y[1] - WALL]),
    [tank.z[0] + WALL, tank.z[1] - WALL],
    true,
  );
  parts.add('espressoTank', 'tank', inner, 'glass');
}

const WATER_INSET = WALL + 0.0002;

export const TANK_WATER_TOP = tank.y[0] + tank.fillShare * (tank.y[1] - tank.y[0]);

export function tankWater(full: boolean): BufferGeometry {
  return tankBox(WATER_INSET, [tank.z[0], full ? tank.z[1] : WATER_INSET], TANK_WATER_TOP);
}
