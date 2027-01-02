import { FULL_TURN } from '@core/math';
import type { ScenePoint } from '../../../model/frame';
import { MODULES } from '../../../model/layout';
import { LOOKS } from '../../finishes';
import { onDrum, platedDrum } from '../../geometry/plates';
import { between, pick } from '../fittings';
import { inPlace, lid, placeLength, railAlong, railAround, ring, sprinkle } from '../moduleKit';
import type { Kit } from '../moduleKit';
import { SHELL, TONES } from '../moduleLooks';
import { kiboPlatform } from './kiboPlatform';
import { MIXED_CELLS, NECK, NECK_RADIUS, PLAIN_CELLS, hoop, shell, stringer } from './shell';

const DOORS_CELLS = [9, 8, 14, 1, 5, 10, 0, 8, 10, 14, 6, 10] as const;

export function kibo(kit: Kit): void {
  const place = inPlace(kit, MODULES.kibo);
  const length = placeLength(MODULES.kibo);
  const radius = MODULES.kibo.diameter / 2;
  const { metal } = place.bins;
  const rows = 9;
  const columns = 16;
  const from = NECK + 0.3;
  const to = length - NECK - 0.3;
  shell(place, {
    look: SHELL.kibo,
    radius,
    length,
    around: columns,
    along: rows,
    cells: DOORS_CELLS,
    tilt: 0.026,
    spread: 0.1,
    cone: 0.3,
    coneRadius: radius * 0.72,
  });
  if (kit.rich) {
    for (let row = 1; row < rows; row += 1)
      hoop(place, SHELL.kibo, radius, from + ((to - from) * row) / rows, 0.05, 0.022);
    for (let column = 0; column < columns; column += 1) {
      const angle = (column / columns) * FULL_TURN;
      stringer(place, SHELL.kibo, radius, angle, from, to, 0.05, 0.045);
      if (column % 2 === 0)
        for (let row = 0; row < rows; row += 3)
          railAround(place, radius, angle + 0.2, from + ((to - from) * (row + 0.5)) / rows, 0.5);
    }
  }
  if (kit.rich) serviceDoors(place, radius, from, to, 14);
  sprinkle(place, radius, from, to, kit.rich ? 37 : 4);
  metal.strut(LOOKS.machined, [-0.6, length - 0.3, 0.6], [-0.6, length + 0.35, 0.6], 0.78, {
    sides: 20,
    capped: true,
  });
  metal.box(LOOKS.greyPaint, [1.05, length - 0.05, -0.2], [0.8, 0.35, 1.7]);
  kiboArm(place, length, radius);
  kiboStorage(kit);
  kiboPlatform(kit);
}

function serviceDoors(kit: Kit, radius: number, from: number, to: number, count: number): void {
  const { metal, fine } = kit.bins;
  for (let i = 0; i < count; i += 1) {
    const angle = kit.random() * FULL_TURN;
    const along = between(kit.random, from + 0.4, to - 0.4);
    const long = between(kit.random, 0.18, 0.95);
    const wide = between(kit.random, 0.16, 0.6);
    const turn: ScenePoint = [0, -angle, 0];
    metal.box(
      pick(kit.random, [TONES.ringGrey, SHELL.kibo, TONES.seam]),
      onDrum(radius, angle, along),
      [0.07, long, wide],
      { turn, shade: between(kit.random, 0.7, 1) },
    );
    fine.box(
      LOOKS.machined,
      onDrum(radius + 0.04, angle, along + long * 0.3),
      [0.02, 0.04, wide * 0.8],
      { turn },
    );
  }
}

function kiboArm(kit: Kit, length: number, radius: number): void {
  const { metal } = kit.bins;
  const shoulder: ScenePoint = [1.25, length + 0.3, 0.9];
  const elbow: ScenePoint = [radius + 0.95, length - 2.6, 2.1];
  const wrist: ScenePoint = [radius + 0.7, length + 0.9, 1.3];
  const joint = (at: ScenePoint, size: number): void => {
    metal.strut(
      TONES.armWhite,
      [at[0] - size, at[1], at[2]],
      [at[0] + size, at[1], at[2]],
      size * 0.7,
      { sides: 12, capped: true },
    );
    metal.strut(
      TONES.armBand,
      [at[0], at[1] - size * 0.8, at[2]],
      [at[0], at[1] + size * 0.8, at[2]],
      size * 0.6,
      { sides: 12, capped: true },
    );
  };
  metal
    .strut(TONES.armWhite, shoulder, elbow, 0.17, { sides: 12 })
    .strut(TONES.armWhite, elbow, wrist, 0.15, { sides: 12 });
  joint(shoulder, 0.34);
  joint(elbow, 0.3);
  joint(wrist, 0.26);
  metal.strut(LOOKS.machined, wrist, [wrist[0], wrist[1] + 0.8, wrist[2] - 0.2], 0.2, {
    sides: 12,
    capped: true,
  });
}

function kiboStorage(kit: Kit): void {
  const place = inPlace(kit, MODULES.kiboStorage);
  const length = placeLength(MODULES.kiboStorage);
  const radius = MODULES.kiboStorage.diameter / 2;
  const { plate, metal, fine } = place.bins;
  const segments = kit.rich ? 5 : 2;
  platedDrum(
    plate,
    SHELL.kibo,
    kit.random,
    { from: 0.35, to: length - 0.12, radius },
    { around: 14, along: 3, segments, tilt: 0.022, spread: 0.1, cells: DOORS_CELLS },
  );
  lid(metal, TONES.seam, radius * 0.995, 0.37, segments * 14);
  ring(metal, TONES.recess, { from: -0.4, to: 0.36, radius: NECK_RADIUS }, 24);
  platedDrum(
    plate,
    SHELL.kibo,
    kit.random,
    { from: length - 0.12, to: length, radius, endRadius: radius - 0.12 },
    { around: 14, along: 1, segments, tilt: 0.005, spread: 0.04, cells: PLAIN_CELLS },
  );
  platedDrum(
    plate,
    SHELL.kibo,
    kit.random,
    { from: length - 0.002, to: length + 0.05, radius: radius - 0.12, endRadius: 0.75 },
    { around: 8, along: 1, segments: segments * 2, tilt: 0.012, spread: 0.07, cells: MIXED_CELLS },
  );
  ring(metal, LOOKS.machined, { from: length, to: length + 0.09, radius: 0.76 }, 24, true);
  for (let i = 0; i < 8; i += 1) {
    const angle = ((i + 0.5) / 8) * FULL_TURN;
    fine.box(LOOKS.handrail, onDrum(1.55, angle, length + 0.12), [0.03, 0.03, 0.5], {
      turn: [0, -angle, 0],
    });
  }
  for (const [angle, reach] of [
    [0.4, 1.2],
    [2.5, 1.5],
    [4.6, 1.3],
  ]) {
    const [x, , z] = onDrum(reach, angle, 0);
    metal.box(TONES.adapter, [x, length + 0.18, z], [0.35, 0.26, 0.3], { turn: [0, angle, 0] });
    metal.strut(LOOKS.machined, [x, length + 0.1, z], [x * 1.1, length + 0.55, z * 1.1], 0.1, {
      sides: 10,
      capped: true,
    });
  }
  if (!kit.rich) return;
  for (let i = 0; i < 14; i += 1)
    stringer(place, SHELL.kibo, radius, (i / 14) * FULL_TURN, 0.4, length - 0.15, 0.05, 0.045);
  hoop(place, SHELL.kibo, radius, length * 0.36, 0.05, 0.022);
  hoop(place, SHELL.kibo, radius, length * 0.66, 0.05, 0.022);
  serviceDoors(place, radius, 0.4, length - 0.2, 7);
  for (const angle of [0.7, 2, 3.4, 5]) railAlong(place, radius, angle, 0.6, 1.8);
}
