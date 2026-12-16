import { CatmullRomCurve3, TubeGeometry, Vector3 } from 'three';
import type { BufferGeometry } from 'three';
import { BOARD, MOTORS } from '../../../model';
import { box, merge, placed, roundedBox } from './geometry';
import type { Vec3 } from './geometry';
import { ARM_LINES } from './frame';
import type { ArmLine } from './frame';
import type { BoardKit } from './kit';

interface ControllerPieces {
  body: BufferGeometry;
  lid: BufferGeometry;
}

const { controller, arms } = BOARD;
const OUTER_OFFSET = 0.1;
const CENTRE_X = 0.22;
const BEAM_BOTTOM = arms.y - arms.radius;
const CENTRE_REACH =
  Math.max(...MOTORS.filter((motor) => motor.z === 0).map((motor) => motor.x)) -
  CENTRE_X -
  BOARD.motor.canRadius;
const CORE_WIDTH = controller.width - 0.012;
const FINS = { count: 7, thickness: 0.005, depth: 0.0065, height: 0.056, span: 0.09 };
const LID = { inset: 0.008, height: 0.005 };
const LEAD = { radius: 0.0042, segments: 14, radial: 6 };
const LEAD_SIDE = { red: 1, black: -1 } as const;

const OUTER_LEAD: readonly Vec3[] = [
  [0.052, 0.045, 0.012],
  [0.068, 0.042, 0.02],
  [0.076, 0.01, 0.036],
  [0.083, -0.045, 0.038],
  [OUTER_OFFSET - 0.008, -0.085, 0.03],
];

const CENTRE_LEAD: readonly Vec3[] = [
  [0.052, -0.035, 0.012],
  [0.066, -0.04, 0.02],
  [0.078, -0.055, 0.024],
  [CENTRE_REACH, -0.062, 0.02],
];

function pieces(): ControllerPieces {
  const { length, height } = controller;
  const fins = [1, -1].flatMap((side) =>
    Array.from({ length: FINS.count }, (_, index) =>
      box(
        [FINS.thickness, FINS.height, FINS.depth],
        [
          -FINS.span / 2 + (FINS.span * index) / (FINS.count - 1),
          height / 2,
          side * (CORE_WIDTH / 2 + FINS.depth / 2 - 0.001),
        ],
      ),
    ),
  );
  return {
    body: merge([
      roundedBox(
        [length, height - LID.height, CORE_WIDTH],
        [0, (height - LID.height) / 2, 0],
        0.006,
      ),
      ...fins,
    ]),
    lid: roundedBox(
      [length - 2 * LID.inset, LID.height, CORE_WIDTH - LID.inset],
      [0, height - LID.height / 2 - 0.001, 0],
      0.002,
    ),
  };
}

function lead(points: readonly Vec3[], side: number): BufferGeometry {
  const curve = new CatmullRomCurve3(points.map(([x, y, z]) => new Vector3(x, y, side * z)));
  return new TubeGeometry(curve, LEAD.segments, LEAD.radius, LEAD.radial);
}

function hung(geometry: BufferGeometry): BufferGeometry {
  return geometry.rotateX(Math.PI);
}

function addController(
  kit: BoardKit,
  made: ControllerPieces,
  at: Vec3,
  yaw: number,
  flipped: boolean,
): void {
  const shape = (geometry: BufferGeometry) =>
    placed(flipped ? hung(geometry.clone()) : geometry, at, yaw);
  const route = flipped ? CENTRE_LEAD : OUTER_LEAD;
  const { controller: body, lid, leadRed, leadBlack } = kit.finishes;
  kit.add('controllers', body, shape(made.body));
  kit.add('controllers', lid, shape(made.lid));
  kit.add('controllers', leadRed, placed(lead(route, LEAD_SIDE.red), at, yaw));
  kit.add('controllers', leadBlack, placed(lead(route, LEAD_SIDE.black), at, yaw));
}

function outerSpot(arm: ArmLine): Vec3 {
  const { motor, direction } = arm;
  return [
    motor.x - direction[0] * OUTER_OFFSET,
    controller.bottom,
    motor.z - direction[1] * OUTER_OFFSET,
  ];
}

export function controllerTop(arm: ArmLine): Vec3 {
  const [x, , z] = outerSpot(arm);
  return [x, controller.bottom + controller.height, z];
}

export function buildControllers(kit: BoardKit): void {
  const made = pieces();
  ARM_LINES.forEach((arm) => {
    if (arm.motor.group === 'centreMotors') {
      const sx = Math.sign(arm.motor.x);
      addController(kit, made, [sx * CENTRE_X, BEAM_BOTTOM, 0], arm.yaw, true);
      return;
    }
    addController(kit, made, outerSpot(arm), arm.yaw, false);
  });
  made.body.dispose();
  made.lid.dispose();
}
