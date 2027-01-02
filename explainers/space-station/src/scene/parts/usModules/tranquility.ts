import { FULL_TURN } from '@core/math';
import { toScene } from '../../../model/frame';
import type { ScenePoint } from '../../../model/frame';
import { MODULES } from '../../../model/layout';
import { LOOKS } from '../../finishes';
import { pose } from '../../geometry/bin';
import { onDrum, platedDrum, shapedDrum } from '../../geometry/plates';
import {
  button,
  hatch,
  inPlace,
  moved,
  neckCables,
  placeLength,
  railAlong,
  ring,
  sprinkle,
} from '../moduleKit';
import type { Kit } from '../moduleKit';
import { SHELL, TONES } from '../moduleLooks';
import { MIXED_CELLS, NECK, PLAIN_CELLS, hoop, shell } from './shell';

export function tranquility(kit: Kit): void {
  const place = inPlace(kit, MODULES.tranquility);
  const length = placeLength(MODULES.tranquility);
  const radius = MODULES.tranquility.diameter / 2;
  shell(place, {
    look: SHELL.tranquility,
    radius,
    length,
    around: 12,
    along: 5,
    cells: MIXED_CELLS,
  });
  for (const along of [2.3, 3.7]) hoop(place, LOOKS.aluminium, radius, along, 0.07, 0.02);
  for (const angle of [0.7, 2.4, 3.8, 5.6]) {
    railAlong(place, radius, angle, 0.9, 2.1);
    railAlong(place, radius, angle + 0.1, 2.6, 3.6);
  }
  sprinkle(place, radius, 0.7, length - 0.8, kit.rich ? 48 : 5);
  const [x, y, z] = toScene(MODULES.cupola.from);
  hatch(kit, [x, y + MODULES.tranquility.diameter - 0.06, z], [0, 1, 0]);
  neckCables(place, 1.5, 0, 0.45, kit.rich ? 14 : 0);
}

const CUPOLA = { base: 1.46, mid: 1.4, top: 0.86, wall: 0.42, sides: 6 } as const;

export function cupola(kit: Kit): void {
  const place = inPlace(kit, MODULES.cupola);
  const length = placeLength(MODULES.cupola);
  const { metal, fine } = place.bins;
  const { base, mid, top, wall, sides } = CUPOLA;
  const sill = length - 0.16;
  metal.strut(LOOKS.machined, [0, -0.35, 0], [0, wall, 0], base, { sides: 24, endRadius: mid });
  metal.strut(LOOKS.greyPaint, [0, wall, 0], [0, sill, 0], mid, { sides, endRadius: top });
  metal.strut(LOOKS.machined, [0, sill, 0], [0, length, 0], top, {
    sides,
    endRadius: top * 0.9,
    capped: true,
  });
  metal.strut(TONES.glassBlue, [0, length - 0.05, 0], [0, length + 0.015, 0], 0.42, {
    sides: 28,
    capped: true,
  });
  metal.revolve(
    LOOKS.machined,
    [0, 0, 0],
    [0, 1, 0],
    [
      [length, 0.56],
      [length + 0.05, 0.54],
      [length + 0.05, 0.42],
      [length, 0.42],
    ],
    28,
  );
  const inradius = Math.cos(Math.PI / sides);
  for (let i = 0; i < sides; i += 1) {
    const angle = ((i + 0.5) / sides) * FULL_TURN;
    const low = onDrum(mid * inradius, angle, wall);
    const high = onDrum(top * inradius, angle, sill);
    const lean = Math.atan2(mid * inradius - top * inradius, sill - wall);
    const middle: ScenePoint = [
      (low[0] + high[0]) / 2,
      (low[1] + high[1]) / 2,
      (low[2] + high[2]) / 2,
    ];
    const facet = pose(middle, [0, -angle, 0]).multiply(pose([0, 0, 0], [0, 0, lean]));
    metal.at(facet).box(TONES.litGlass, [0.012, 0, 0], [0.03, 0.62, 0.78]);
    metal
      .at(facet)
      .box(LOOKS.machined, [0.012, 0.35, 0], [0.06, 0.06, 0.9])
      .box(LOOKS.machined, [0.012, -0.35, 0], [0.06, 0.06, 1.1]);
    const hinge = onDrum(mid * 1.02, angle, wall - 0.02);
    const open = moved(
      place,
      pose(hinge, [0, -angle, 0]).multiply(pose([0, 0, 0], [0, 0, -1.25 - (i % 3) * 0.12])),
    ).bins.metal;
    open
      .box(TONES.shutter, [0, 0.36, 0], [0.07, 0.68, 0.95])
      .box(LOOKS.greyPaint, [-0.045, 0.36, 0], [0.03, 0.64, 0.9]);
    fine.box(LOOKS.handrail, onDrum(base + 0.1, angle, 0.1), [0.03, 0.03, 0.6], {
      turn: [0, -angle, 0],
    });
  }
  const cover = moved(place, pose([top * 0.95, length, 0], [0, 0, -0.55])).bins.metal;
  cover.strut(TONES.shutter, [0.55, 0, 0], [0.55, 0.06, 0], 0.55, { sides: 24, capped: true });
}

export function leonardo(kit: Kit): void {
  const place = inPlace(kit, MODULES.leonardo);
  const length = placeLength(MODULES.leonardo);
  const radius = MODULES.leonardo.diameter / 2;
  shell(place, {
    look: SHELL.leonardo,
    radius,
    length,
    around: 8,
    along: 5,
    cells: PLAIN_CELLS,
    tilt: 0.006,
    spread: 0.03,
    cone: 0.62,
    endLook: TONES.endCone,
  });
  for (const along of [1.9, 2.95, 4, 4.95]) hoop(place, TONES.seam, radius, along, 0.025, 0.004);
  const { metal } = place.bins;
  metal.strut(TONES.endCone, [0, length - NECK, 0], [0, length - 0.02, 0], radius * 0.62, {
    sides: 28,
    endRadius: 1.1,
    capped: true,
  });
  for (const angle of [0.9, 2.2, 4, 5.3])
    button(metal, TONES.ringGrey, radius, angle, length - 1.1, 0.14, 0.08);
  for (const angle of [1.5, 4.7]) railAlong(place, radius, angle, 1, 2);
}

const GORES = 18;

export function beam(kit: Kit): void {
  const place = inPlace(kit, MODULES.beam);
  const length = placeLength(MODULES.beam);
  const radius = MODULES.beam.diameter / 2;
  const { cloth, metal } = place.bins;
  const from = 0.35;
  const to = length - 0.15;
  const belts = 5;
  const body = shapedDrum(
    (along, angle) => {
      const t = (along - from) / (to - from);
      const round = Math.sqrt(Math.max(0, 1 - Math.abs(2 * t - 1) ** 3.2));
      const quilt = 0.93 + 0.07 * Math.sqrt(Math.abs(Math.sin((angle * GORES) / 2)));
      const pinch = 0.95 + 0.05 * Math.sqrt(Math.abs(Math.sin(t * belts * Math.PI)));
      return 0.75 + (radius - 0.75) * round * quilt * pinch;
    },
    { from, to, rows: kit.rich ? 24 : 10, columns: kit.rich ? GORES * 4 : GORES, repeat: [4, 2] },
  );
  cloth.add(body, TONES.beam);
  body.dispose();
  ring(metal, LOOKS.greyPaint, { from: 0, to: 0.4, radius: 1.1 }, 24, true);
  ring(metal, LOOKS.greyPaint, { from: length - 0.2, to: length, radius: 0.78 }, 24, true);
  for (let i = 1; i < belts; i += 1) {
    const t = i / belts;
    const round = Math.sqrt(1 - Math.abs(2 * t - 1) ** 3.2);
    ring(
      cloth,
      TONES.strap,
      {
        from: from + (to - from) * t - 0.04,
        to: from + (to - from) * t + 0.04,
        radius: 0.75 + (radius - 0.75) * round * 0.965,
      },
      kit.rich ? 40 : 18,
    );
  }
}

export function bishop(kit: Kit): void {
  const place = inPlace(kit, MODULES.bishop);
  const length = placeLength(MODULES.bishop);
  const radius = MODULES.bishop.diameter / 2;
  const { metal, plate } = place.bins;
  const segments = kit.rich ? 3 : 2;
  platedDrum(
    plate,
    SHELL.bishop,
    kit.random,
    { from: 0, to: length * 0.72, radius },
    { around: 8, along: 2, segments, tilt: 0.02, spread: 0.1, cells: PLAIN_CELLS },
  );
  platedDrum(
    plate,
    SHELL.bishop,
    kit.random,
    { from: length * 0.72, to: length, radius, endRadius: 0.5 },
    { around: 8, along: 1, segments, tilt: 0.02, spread: 0.1, cells: PLAIN_CELLS },
  );
  ring(metal, TONES.ringGrey, { from: length - 0.1, to: length - 0.02, radius: 0.58 }, 20, true);
  ring(metal, LOOKS.machined, { from: length - 0.05, to: length, radius: 0.18 }, 12, true);
  for (let i = 0; i < 4; i += 1) {
    const angle = ((i + 0.5) / 4) * FULL_TURN;
    railAlong(place, radius, angle, 0.2, 1.1);
    metal.box(LOOKS.warmWhite, onDrum(radius + 0.12, angle + 0.4, 0.7), [0.24, 0.5, 0.4], {
      turn: [0, -angle - 0.4, 0],
    });
  }
}
