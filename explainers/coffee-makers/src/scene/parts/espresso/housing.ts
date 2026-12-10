import { CircleGeometry, Color, CylinderGeometry, SphereGeometry } from 'three';
import type { BufferGeometry } from 'three';
import type { MaterialFinish } from '@core/scene/materials';
import { ESPRESSO_GEOMETRY } from '../../../model/layout';
import { FINISHES } from '../../finishes';
import type { StaticParts } from '../context';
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
const INTERIOR_SHADE = 0.55;

const INTERIOR: MaterialFinish = {
  ...FINISHES.inside,
  color: new Color(FINISHES.inside.color).multiplyScalar(INTERIOR_SHADE),
};

const TRAY = { top: 0.032, width: 0.097 } as const;
const GRID = { x: [-0.152, -0.003], z: 0.092, holeRadius: 0.0026, pitch: 0.0128 } as const;
const HOLE_SEGMENTS = 8;
const HOLES = { x: [-0.142, -0.016], z: 0.08 } as const;
const PLINTH = { x: [-0.0008, DEPTH + 0.0008], y: [0, 0.016], z: WIDTH + 0.0008 } as const;
const WARMER = { x: [-0.127, 0.066], y: [HEIGHT - 0.001, HEIGHT + 0.003], z: 0.09 } as const;
const LID = { x: [0.072, 0.13], y: [HEIGHT - 0.001, HEIGHT + 0.0025], z: 0.078 } as const;
const BADGE = { x: [-0.1362, -0.134], y: [0.262, 0.274], z: 0.024 } as const;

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
const WAND_BEND = 0.03;

function housingCorners(inset: number): Corner[] {
  return [
    [inset, inset],
    [DEPTH - inset, inset, ROUNDING.foot - inset],
    [DEPTH - inset, HEIGHT - inset, ROUNDING.top - inset],
    [-DEPTH + inset, HEIGHT - inset, ROUNDING.top - inset],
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

function shell(
  parts: StaticParts,
  corners: (inset: number) => Corner[],
  width: number,
  bevel: number,
  [outside, inside]: readonly [MaterialFinish, MaterialFinish],
): void {
  parts.add(MACHINE, outside, prism(outline(corners(0)), [-width, width], { bevel }));
  const inner = prism(outline(corners(WALL)), [-width + WALL, width - WALL], {
    inward: true,
    bevel: bevel - WALL,
  });
  parts.add(MACHINE, inside, inner);
}

function slab(x: Span, y: Span, halfWidth: number, bevel: number = BEVEL.plate): BufferGeometry {
  return prism(rectangle(x, y), [-halfWidth, halfWidth], { bevel });
}

function holes(): BufferGeometry[] {
  const geometries: BufferGeometry[] = [];
  for (let x = HOLES.x[0]; x <= HOLES.x[1]; x += GRID.pitch) {
    for (let z = -HOLES.z; z <= HOLES.z + 1e-6; z += GRID.pitch) {
      const hole = new CircleGeometry(GRID.holeRadius, HOLE_SEGMENTS);
      geometries.push(hole.rotateX(-Math.PI / 2).translate(x, dripTray.topY + 0.0002, z));
    }
  }
  return geometries;
}

function switches(): BufferGeometry[] {
  return SWITCH_Z.map((z) =>
    prism(rectangle(SWITCH.x, SWITCH.y), [z - SWITCH.halfWidth, z + SWITCH.halfWidth], {
      bevel: BEVEL.plate,
    }),
  );
}

function knob(): BufferGeometry {
  return new CylinderGeometry(KNOB.radius * 0.92, KNOB.radius, KNOB.depth, 24)
    .rotateX(Math.PI / 2)
    .translate(KNOB.x, KNOB.y, WIDTH + KNOB.depth / 2);
}

export function addHousing(parts: StaticParts): void {
  const dark = FINISHES.plasticDark;
  shell(parts, housingCorners, WIDTH, BEVEL.housing, [FINISHES.steel, INTERIOR]);
  shell(parts, trayCorners, TRAY.width, BEVEL.tray, [dark, dark]);
  parts.add(MACHINE, 'steel', slab(GRID.x, [TRAY.top, dripTray.topY], GRID.z));
  holes().forEach((hole) => parts.add(MACHINE, 'plasticDark', hole));
  parts.add(MACHINE, 'plasticDark', slab(PLINTH.x, PLINTH.y, PLINTH.z, BEVEL.tray));
  parts.add(MACHINE, 'aluminium', slab(WARMER.x, WARMER.y, WARMER.z));
  parts.add(MACHINE, 'plasticDark', slab(LID.x, LID.y, LID.z));
  parts.add(MACHINE, 'aluminium', slab(BADGE.x, BADGE.y, BADGE.z));
  switches().forEach((part) => parts.add(MACHINE, 'plasticDark', part));
  parts.add(MACHINE, 'plasticDark', knob());
  addWand(parts);
}

function addWand(parts: StaticParts): void {
  const ball = new SphereGeometry(WAND.ball, 14, 10).translate(WAND.x, WAND.y, WAND.z);
  const stub = new CylinderGeometry(WAND.radius, WAND.radius, WAND.z - WIDTH, 12)
    .rotateX(Math.PI / 2)
    .translate(WAND.x, WAND.y, (WAND.z + WIDTH) / 2);
  parts.add(MACHINE, 'steel', ball);
  parts.add(MACHINE, 'steel', stub);
  parts.add(MACHINE, 'steel', tube(WAND_PATH, WAND.radius, WAND_BEND));
  parts.add(MACHINE, 'plasticDark', tube(WAND_GRIP, GRIP_RADIUS));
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
