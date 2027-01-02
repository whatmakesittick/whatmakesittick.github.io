import {
  BoxGeometry,
  CatmullRomCurve3,
  CylinderGeometry,
  Group,
  Object3D,
  TubeGeometry,
  Vector3,
} from 'three';
import type { BufferGeometry } from 'three';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import { FULL_TURN, smoothstep } from '@core/math';
import { meshOf } from '@core/scene/meshes';
import type { Steps } from '@core/scene/pacing';
import { CUT, DRIVE, SHIELD } from '../../../model/layout';
import { FINISH } from '../../finishes';
import { instancedOf, materialOf, merged } from '../context';
import type { PartContext } from '../context';
import { SKIN_IN, chamberPlant, chamberWalls } from './chambers';
import type { Pieces } from './chambers';
import { SHIELD_FINISH } from './finishes';
import { arc, hash, lathe, prism, radialFrame, smoothRadial, tint } from './solids';

const SKIN_OUT = SHIELD.outerDiameter / 2;
const SHIELD_LABEL = [0.02, SKIN_OUT - SHIELD.thickness / 2, -14.05] as const;
const PIECE_RAD = 0.52;
const PLATE_JOINTS = [-0.6, -3.05, -5.5, -8.25, -11, -13.4, -15.8] as const;
const WELD = { height: 0.018, width: 0.06 } as const;
const THRUST = { inner: 6.45, depth: 0.5 } as const;
const LAMP = { angles: [135, 180, 225, 300], z: [-7.4, -13.4], size: [0.16, 0.55, 0.22] } as const;
const MOTOR = { r: 3.85, radius: 0.3, gear: 0.36 } as const;

type Colour = (p: Vector3, n: Vector3) => readonly [number, number, number];

function cutEnd(r: number): number {
  return Math.asin(CUT.floorY / r);
}

function ring(
  rIn: number,
  rOut: number,
  z0: number,
  z1: number,
  into: Pieces,
  colour: Colour,
): void {
  const parts = [
    { list: into.kept, span: (r: number) => [Math.PI / 2, FULL_TURN + cutEnd(r)] },
    { list: into.removed, span: (r: number) => [cutEnd(r), Math.PI / 2] },
  ];
  parts.forEach(({ list, span }) => {
    const count = Math.ceil((span(rOut)[1] - span(rOut)[0]) / PIECE_RAD);
    for (let k = 0; k < count; k += 1) {
      const angles = (r: number) => {
        const [from, to] = span(r);
        return [from + ((to - from) * k) / count, from + ((to - from) * (k + 1)) / count];
      };
      const [outFrom, outTo] = angles(rOut);
      const [inFrom, inTo] = angles(rIn);
      const outline = [...arc(rOut, outFrom, outTo, 6), ...arc(rIn, inTo, inFrom, 6)];
      list.push(tint(smoothRadial(prism(outline, z0, z1)), colour));
    }
  });
}

function plateColour(seed: number): Colour {
  const shade = 0.82 + 0.28 * hash(seed);
  return (p, n) => {
    const outer = n.x * p.x + n.y * p.y > 0;
    const exposure = outer ? 0.6 * smoothstep(p.z, -13, -1) : p.z > -4.7 ? 0.95 : 0;
    return [
      shade * (0.94 + 0.12 * hash(Math.round(Math.atan2(p.y, p.x) / PIECE_RAD))),
      0,
      exposure,
    ];
  };
}

function skin(into: Pieces): void {
  PLATE_JOINTS.slice(1).forEach((z0, band) => {
    const z1 = PLATE_JOINTS[band];
    ring(SKIN_IN, SKIN_OUT, z0, z1, into, plateColour(band + 11));
    if (band === 0) return;
    ring(SKIN_OUT, SKIN_OUT + WELD.height, z1 - WELD.width / 2, z1 + WELD.width / 2, into, () => [
      1.3, 0.35, 0.3,
    ]);
  });
  [SHIELD.sections.middle[0], SHIELD.sections.tail[0]].forEach((z) =>
    ring(SKIN_IN - WELD.height, SKIN_IN, z - WELD.width / 2, z + WELD.width / 2, into, () => [
      1.3, 0.35, 0,
    ]),
  );
  const thrustZ = SHIELD.thrustRingZ;
  ring(THRUST.inner, SKIN_IN, thrustZ - THRUST.depth / 2, thrustZ + THRUST.depth / 2, into, () => [
    0.7, 0, 0,
  ]);
}

interface DriveParts {
  light: BufferGeometry[];
  dark: BufferGeometry[];
}

function drive(): { kept: DriveParts; cut: DriveParts } {
  const z = DRIVE.z;
  const housing = lathe(
    [
      [1.2, z - 0.9],
      [DRIVE.radius, z - 0.9],
      [DRIVE.radius, z + 0.55],
      [3.55, z + 0.55],
      [3.55, z + 0.75],
      [1.2, z + 0.75],
      [1.2, z - 0.9],
    ],
    48,
  );
  const cover = lathe(
    [
      [2.3, z - 1.25],
      [3, z - 1.25],
      [3, z - 0.9],
      [2.3, z - 0.9],
      [2.3, z - 1.25],
    ],
    48,
  );
  const hub = lathe(
    [
      [0.001, z - 1.5],
      [0.6, z - 1.5],
      [0.6, z - 0.95],
      [1.25, z - 0.95],
      [1.25, z + 0.7],
    ],
    32,
  );
  const kept: DriveParts = { light: [housing, cover, hub], dark: [] };
  const cut: DriveParts = { light: [], dark: [] };
  for (let i = 0; i < DRIVE.motors; i += 1) {
    const angle = ((i + 0.5) / DRIVE.motors) * FULL_TURN;
    const inCut = Math.cos(angle) > 0 && Math.sin(angle) * MOTOR.r > CUT.floorY;
    const { light, dark } = inCut ? cut : kept;
    const at = (r: number, depth: number) =>
      new Vector3(Math.cos(angle) * r, Math.sin(angle) * r, depth);
    const place = (geometry: BufferGeometry, depth: number) => {
      const p = at(MOTOR.r, depth);
      return geometry.rotateX(Math.PI / 2).translate(p.x, p.y, p.z);
    };
    light.push(place(new CylinderGeometry(MOTOR.gear, MOTOR.gear, 0.5, 12), z + 0.25));
    dark.push(place(new CylinderGeometry(MOTOR.radius, MOTOR.radius, 1.5, 12), z - 0.75));
    light.push(place(new CylinderGeometry(0.22, 0.26, 0.16, 12), z - 1.55));
    const tray = new Vector3(-4.9, 4.9, z - 4);
    const cable = new CatmullRomCurve3([
      at(MOTOR.r, z - 1.6),
      at(MOTOR.r * 0.8, z - 2.2),
      at(2, z - 2.6).lerp(tray, 0.5),
      tray.clone().add(new Vector3(0.1 * Math.cos(angle), 0.1 * Math.sin(angle), 0)),
    ]);
    dark.push(new TubeGeometry(cable, 12, 0.06, 5));
  }
  for (let i = 0; i < 48; i += 1) {
    const angle = (i / 48) * FULL_TURN;
    const bolt = new CylinderGeometry(0.05, 0.05, 0.08, 6).rotateX(Math.PI / 2);
    kept.light.push(bolt.translate(Math.cos(angle) * 3.4, Math.sin(angle) * 3.4, z + 0.79));
  }
  return { kept, cut };
}

export interface Shell {
  readonly root: Group;
  readonly removed: Group;
  readonly anchors: { shield: Object3D; mainDrive: Object3D };
}

export function* buildShell(
  context: PartContext,
  skinMaterial: ReturnType<typeof materialOf>,
): Steps<Shell> {
  const pieces: Pieces = { kept: [], removed: [] };
  skin(pieces);
  yield;
  chamberWalls(pieces);
  const { kept, cut } = drive();
  yield;
  const driveLight = materialOf(context, 'mainDrive', SHIELD_FINISH.drive);
  const driveDark = materialOf(context, 'mainDrive', FINISH.machineDark);
  const removed = new Group();
  removed.add(
    meshOf(context, merged(pieces.removed), skinMaterial),
    meshOf(context, merged(cut.light), driveLight),
    meshOf(context, merged(cut.dark), driveDark),
  );
  yield;
  const driveGroup = new Group();
  driveGroup.add(
    meshOf(context, merged(kept.light), driveLight),
    meshOf(context, merged([...kept.dark, ...chamberPlant()]), driveDark),
  );
  const mainDrive = new Object3D();
  mainDrive.position.set(2.6, 2.2, DRIVE.z - 0.6);
  driveGroup.add(mainDrive);
  const keptSkin = meshOf(context, merged(pieces.kept), skinMaterial);
  yield;
  const lamps = instancedOf(
    context,
    new BoxGeometry(...LAMP.size),
    materialOf(context, UNDIMMED_GROUP, FINISH.lamp),
    LAMP.angles.length * LAMP.z.length,
  );
  LAMP.z.forEach((z, row) =>
    LAMP.angles.forEach((degrees, i) =>
      lamps.setMatrixAt(
        row * LAMP.angles.length + i,
        radialFrame((degrees * FULL_TURN) / 360, SKIN_IN - 0.1, z),
      ),
    ),
  );
  const shield = new Object3D();
  shield.position.set(...SHIELD_LABEL);
  const root = new Group();
  root.name = 'shieldBody';
  root.add(keptSkin, removed, driveGroup, lamps, shield);
  return { root, removed, anchors: { shield, mainDrive } };
}
