import { LatheGeometry, Matrix4, Vector2, Vector3 } from 'three';
import type { BufferGeometry } from 'three';
import { FULL_TURN } from '@core/math';
import { block } from '../../../geometry/repair/softBox';
import { drum, rod, spot, turned } from '../../../geometry/repair/solids';
import type { Ring } from '../../../geometry/repair/solids';
import { PUMP } from '../dimensions';
import { at, bolt, nameplate } from '../hardware';
import type { Parts } from '../looks';
import { TONE, WARMTH } from '../tones';

const QUARTER = FULL_TURN / 4;
const TANK = { x: -0.09, y: 0.42, z: 0.35, radius: 0.225, wall: 0.013, length: 0.67 } as const;
const CUT = { angle: FULL_TURN * 0.36, turn: -2.12 } as const;
const BELLOWS = { from: 0.035, plate: 0.36, radius: 0.19, depth: 0.026, folds: 9 } as const;
const PLATE = 0.016;
const END = TANK.length - 0.02;
const FRAME = spot([TANK.x, TANK.y, TANK.z], 0, 0, -QUARTER).multiply(spot([0, 0, 0], 0, CUT.turn));
const FRAME_BACK = FRAME.clone().invert();

export interface TankBones {
  readonly bellows: number;
  readonly plate: number;
  readonly liquid: number;
}

const LATHE_SEGMENTS = 72;

function cutLathe(rings: readonly Ring[]): BufferGeometry {
  const profile = rings.map(([height, radius]) => new Vector2(radius, height));
  const lathe = new LatheGeometry(profile, LATHE_SEGMENTS, CUT.angle / 2, FULL_TURN - CUT.angle);
  const crisp = lathe.toNonIndexed();
  crisp.computeVertexNormals();
  return crisp;
}

function addShell(parts: Parts): void {
  const { radius: r, wall, length: h } = TANK;
  parts.add(
    'paint',
    cutLathe([
      [0, 0.04],
      [0, r - 0.075],
      [0.016, r - 0.026],
      [0.05, r],
      [h - 0.05, r],
      [h - 0.016, r - 0.026],
      [h, r - 0.075],
      [h, 0.04],
      [h - wall, 0.04],
      [h - wall, r - 0.075],
      [h - 0.05, r - wall],
      [0.05, r - wall],
      [wall, r - 0.075],
      [wall, 0.04],
      [0, 0.04],
    ]),
    TONE.tank,
    FRAME,
  );
  [-1, 1].forEach((side) => {
    const face = at(FRAME, [0, 0, 0], 0, (side * CUT.angle) / 2);
    parts.add('paint', block(0.003, h - 0.09, wall), TONE.cut, at(face, [0, h / 2, r - wall / 2]));
    [wall / 2, h - wall / 2].forEach((y) =>
      parts.add(
        'paint',
        block(0.003, wall, r - 0.11),
        TONE.cut,
        at(face, [0, y, (r - 0.075 + 0.04) / 2]),
      ),
    );
  });
  const skin = (angle: number, y: number) =>
    at(FRAME, [Math.sin(angle) * (r + 0.002), y, Math.cos(angle) * (r + 0.002)], 0, angle);
  [0.07, 0.3, h - 0.1].forEach((y) =>
    parts.add(
      'metal',
      cutLathe([
        [y, r + 0.001],
        [y, r + 0.007],
        [y + 0.026, r + 0.007],
        [y + 0.026, r + 0.001],
      ]),
      TONE.dark,
      FRAME,
    ),
  );
  [0.083, 0.313, h - 0.087].forEach((y) =>
    [-1, 1].forEach((side) => {
      const buckle = skin(side * (CUT.angle / 2 + 0.16), y);
      parts.add('metal', block(0.05, 0.036, 0.018, 0.004), TONE.steel, at(buckle, [0, 0, 0.012]));
      bolt(parts, at(buckle, [0, 0, 0.02], QUARTER), 0.007, TONE.dark);
    }),
  );
  nameplate(parts, at(skin(CUT.angle / 2 + 0.42, 0.2), [0, 0, 0], 0, 0, QUARTER), 'CAUTION', 0.09);
  [0.12, h - 0.12].forEach((x) =>
    parts.add(
      'metal',
      block(0.05, TANK.y - r * 0.55 - PUMP.base, 0.3, 0.006),
      TONE.plate,
      spot([TANK.x + x, PUMP.base + (TANK.y - r * 0.55 - PUMP.base) / 2, TANK.z]),
    ),
  );
  parts.add('metal', drum(0.036, 0.04, 22), TONE.steel, at(FRAME, [0, h - 0.004, 0]));
  parts.add('metal', drum(0.032, 0.035, 22), TONE.steel, at(FRAME, [0, 0.004, 0], Math.PI));
}

export function addTank(parts: Parts, bones: TankBones, still: number): void {
  addShell(parts);
  const { from, plate, radius, depth, folds } = BELLOWS;
  const step = (plate - from) / (folds * 2);
  const rings = Array.from({ length: folds * 2 + 1 }, (_, i): Ring => [
    from + i * step,
    radius - (i % 2) * depth,
  ]);
  parts.on(bones.bellows).add('paint', turned(rings, 44), TONE.bellows, FRAME);
  parts
    .on(bones.plate)
    .add(
      'metal',
      drum(TANK.radius - TANK.wall * 1.4, PLATE, 48),
      TONE.aluminium,
      at(FRAME, [0, plate, 0]),
    )
    .add('metal', drum(0.05, 0.012, 24), TONE.dark, at(FRAME, [0, plate - 0.01, 0]));
  parts
    .on(bones.liquid)
    .warm(WARMTH.cold)
    .add(
      'liquid',
      drum(TANK.radius - TANK.wall * 1.7, END - plate - PLATE, 48, 0.01),
      TONE.liquid,
      at(FRAME, [0, plate + PLATE, 0]),
    );
  parts.on(still).warm(WARMTH.machinery);
  [0.9, 2.6, 4.1].forEach((angle) => {
    const [x, z] = [Math.sin(angle) * 0.2, Math.cos(angle) * 0.2];
    parts.add('metal', rod([x, from, z], [x, END, z], 0.0045, 8), TONE.steel, FRAME);
  });
}

const along = (from: number, stretch: number): Matrix4 =>
  FRAME.clone()
    .multiply(new Matrix4().makeTranslation(0, from, 0))
    .multiply(new Matrix4().makeScale(1, stretch, 1))
    .multiply(new Matrix4().makeTranslation(0, -from, 0))
    .multiply(FRAME_BACK);

export function tankPose(fill: number) {
  const usual = END - BELLOWS.plate - PLATE;
  const shift = (1 - fill) * usual;
  const way = new Vector3(0, 1, 0).transformDirection(FRAME).multiplyScalar(shift);
  return {
    bellows: along(
      BELLOWS.from,
      (BELLOWS.plate - BELLOWS.from + shift) / (BELLOWS.plate - BELLOWS.from),
    ),
    plate: new Matrix4().makeTranslation(way),
    liquid: along(END, fill),
  };
}
