import { FULL_TURN } from '@core/math';
import type { ScenePoint } from '../../../model/frame';
import { MODULES } from '../../../model/layout';
import { LOOKS } from '../../finishes';
import { between, lattice, sidesOfSquare } from '../fittings';
import { inPlace, placeLength, radial, ring } from '../moduleKit';
import type { Kit } from '../moduleKit';
import { TONES } from '../moduleLooks';
import { NECK_RADIUS } from './shell';

export function gyroTruss(kit: Kit): void {
  const place = inPlace(kit, MODULES.gyroTruss);
  const length = placeLength(MODULES.gyroTruss);
  const { metal, cloth, fine } = place.bins;
  const half = 1.62;
  const low = 0.5;
  ring(metal, TONES.recess, { from: 0, to: low, radius: NECK_RADIUS }, 24);
  sidesOfSquare(half).forEach(([[x, z], [nx, nz]]) => {
    lattice(
      metal,
      LOOKS.aluminium,
      [
        [x, low, z],
        [x, length, z],
        [nx, length, nz],
        [nx, low, nz],
      ],
      2,
      0.07,
      true,
    );
    metal.strut(LOOKS.aluminium, [x * 0.6, 0.1, z * 0.6], [x, low, z], 0.09);
  });
  metal.box(LOOKS.darkMetal, [0, length / 2 + 0.2, 0], [half * 1.3, length * 0.7, half * 1.3], {
    shade: 0.45,
  });
  metal.box(LOOKS.greyPaint, [0, length, 0], [half * 1.9, 0.12, half * 1.9], { shade: 0.8 });
  ring(metal, TONES.ringGrey, { from: length, to: length + 0.18, radius: 0.95 }, 28, true);
  for (let side = 0; side < 4; side += 1) {
    const angle = (side / 4) * FULL_TURN;
    for (const [along, across] of [
      [1.25, -0.75],
      [1.3, 0.75],
      [2.7, -0.7],
      [2.8, 0.8],
      [3.9, 0],
    ]) {
      const [rx, , rz] = radial(angle);
      const at: ScenePoint = [
        rx * (half + 0.12) - rz * across,
        along,
        rz * (half + 0.12) + rx * across,
      ];
      const size: ScenePoint = [
        between(kit.random, 0.3, 0.7),
        between(kit.random, 0.7, 1.1),
        between(kit.random, 0.8, 1.25),
      ];
      if (kit.random() < 0.6)
        cloth.box(LOOKS.ivory, at, size, {
          turn: [0, -angle, 0],
          soft: 0.06,
          uv: [0.45, 0.45],
          shade: between(kit.random, 0.7, 1),
        });
      else
        metal.box(LOOKS.greyPaint, at, size, {
          turn: [0, -angle, 0],
          shade: between(kit.random, 0.7, 1),
        });
      fine.box(
        LOOKS.handrail,
        [at[0] + rx * size[0] * 0.62, along, at[2] + rz * size[0] * 0.62],
        [0.03, 0.6, 0.03],
      );
    }
  }
  dish(place, [-0.4, length + 0.1, -1.5], [-0.6, length + 2.4, -1.7], [0.5, 0.75, -0.35], 0.92);
  dish(place, [-0.4, length + 0.1, 1.3], [-0.5, length + 1.7, 1.9], [0.2, 0.9, 0.4], 0.62);
}

function dish(kit: Kit, foot: ScenePoint, head: ScenePoint, out: ScenePoint, size: number): void {
  const { metal } = kit.bins;
  const long = Math.hypot(...out);
  const aim: ScenePoint = [out[0] / long, out[1] / long, out[2] / long];
  const at = (t: number): ScenePoint => [
    head[0] + aim[0] * t,
    head[1] + aim[1] * t,
    head[2] + aim[2] * t,
  ];
  const sides = kit.rich ? 32 : 16;
  metal.strut(LOOKS.warmWhite, foot, head, 0.09, { sides: 8 });
  metal.box(LOOKS.greyPaint, head, [0.36, 0.36, 0.36]);
  metal.revolve(
    LOOKS.greyPaint,
    at(0.15),
    at(1.15),
    [
      [0, 0.12],
      [0.08, size * 0.5],
      [0.3, size],
    ],
    sides,
  );
  metal.revolve(
    LOOKS.warmWhite,
    at(0.15),
    at(1.15),
    [
      [0.3, size],
      [0.1, size * 0.5],
      [0.03, 0],
    ],
    sides,
  );
  metal
    .strut(LOOKS.aluminium, at(0.2), at(0.75), 0.03)
    .strut(LOOKS.warmWhite, at(0.7), at(0.82), 0.12, { sides: 10, capped: true });
}
