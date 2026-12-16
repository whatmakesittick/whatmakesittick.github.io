import { CylinderGeometry } from 'three';
import type { BufferGeometry } from 'three';
import { BOARD } from '../../../model';
import { box, lathe, merge, roundedBox, tubeBetween } from './geometry';
import type { ProfilePoint } from './geometry';
import { WEAVE_TILE_M } from './weave';

export interface MotorPieces {
  anodised: BufferGeometry;
  carbon: BufferGeometry;
  copper: BufferGeometry;
  steel: BufferGeometry;
  hub: BufferGeometry;
}

const { motor, arms, propY } = BOARD;
const RADIAL = 28;
const MOUNT = { size: [0.064, 0.052, 0.06] as const, radius: 0.008 };
const DROP_RADIUS = 0.015;
const DROP_TOP = arms.y - 0.02;
const CROSS = { length: 0.084, height: 0.006, width: 0.018 };
const SLOTS = { count: 14, width: 0.0085, depth: 0.006, top: 0.372, bottom: 0.304 };
const CORE_RADIUS = motor.canRadius - 0.0055;
const SHAFT = { radius: 0.005, top: motor.canBottom, bottom: propY + 0.012 };

const UPPER_RING: readonly ProfilePoint[] = [
  [CORE_RADIUS - 0.001, SLOTS.top - 0.001],
  [motor.canRadius, SLOTS.top],
  [motor.canRadius, motor.canTop - 0.014],
  [0.0495, motor.canTop - 0.008],
  [0.046, motor.canTop - 0.002],
  [0.041, motor.canTop + 0.001],
  [0, motor.canTop + 0.001],
];

const LOWER_BELL: readonly ProfilePoint[] = [
  [0, motor.canBottom - 0.005],
  [0.016, motor.canBottom - 0.005],
  [0.021, motor.canBottom],
  [0.043, motor.canBottom + 0.001],
  [0.048, 0.265],
  [motor.canRadius, 0.272],
  [motor.canRadius, 0.285],
  [0.0485, 0.286],
  [0.0485, 0.29],
  [motor.canRadius, 0.291],
  [motor.canRadius, SLOTS.bottom],
  [CORE_RADIUS - 0.001, SLOTS.bottom + 0.001],
];

const HUB_PROFILE: readonly ProfilePoint[] = [
  [0, propY - 0.029],
  [0.006, propY - 0.029],
  [0.009, propY - 0.026],
  [0.009, propY - 0.015],
  [0.019, propY - 0.014],
  [0.0235, propY - 0.01],
  [0.0235, propY + 0.012],
  [0.02, propY + 0.016],
  [0, propY + 0.016],
];

function slotBars(): BufferGeometry[] {
  const height = SLOTS.top - SLOTS.bottom;
  const radius = motor.canRadius - SLOTS.depth / 2;
  return Array.from({ length: SLOTS.count }, (_, index) => {
    const angle = (index / SLOTS.count) * Math.PI * 2;
    const bar = box([SLOTS.depth, height, SLOTS.width], [0, SLOTS.bottom + height / 2, 0]);
    bar.translate(radius, 0, 0);
    return bar.rotateY(angle);
  });
}

function crossPlate(): BufferGeometry[] {
  const y = motor.canTop + CROSS.height / 2;
  return [0, Math.PI / 2].map((yaw) =>
    roundedBox([CROSS.length, CROSS.height, CROSS.width], [0, y, 0], 0.002, yaw + Math.PI / 4),
  );
}

export function motorPieces(): MotorPieces {
  const core = new CylinderGeometry(
    CORE_RADIUS,
    CORE_RADIUS,
    SLOTS.top - SLOTS.bottom,
    RADIAL,
    1,
    true,
  );
  core.translate(0, (SLOTS.top + SLOTS.bottom) / 2, 0);
  return {
    anodised: merge([
      roundedBox(MOUNT.size, [0, arms.y - 0.003, 0], MOUNT.radius),
      ...crossPlate(),
      lathe(UPPER_RING, RADIAL),
      lathe(LOWER_BELL, RADIAL),
      ...slotBars(),
    ]),
    carbon: tubeBetween(
      [0, DROP_TOP, 0],
      [0, motor.canTop + CROSS.height, 0],
      DROP_RADIUS,
      16,
      WEAVE_TILE_M,
    ),
    copper: core,
    steel: tubeBetween([0, SHAFT.top, 0], [0, SHAFT.bottom, 0], SHAFT.radius, 10),
    hub: lathe(HUB_PROFILE, RADIAL),
  };
}
