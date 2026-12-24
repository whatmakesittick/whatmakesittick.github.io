import type { ScenePoint } from '../../../model/frame';
import { MODULES } from '../../../model/layout';
import { LOOKS } from '../../finishes';
import { onDrum, platedDrum } from '../../geometry/plates';
import { lattice } from '../fittings';
import { inPlace, neckCables, placeLength, railAlong, ring, sprinkle } from '../moduleKit';
import type { Kit } from '../moduleKit';
import { SHELL, TONES } from '../moduleLooks';
import { MIXED_CELLS, NECK, PLAIN_CELLS, hoop, shell } from './shell';

export function unity(kit: Kit): void {
  const place = inPlace(kit, MODULES.unity);
  const length = placeLength(MODULES.unity);
  const radius = MODULES.unity.diameter / 2;
  shell(place, { look: SHELL.unity, radius, length, around: 12, along: 4, cells: MIXED_CELLS });
  for (const angle of [0.8, 2.3, 3.9, 5.4]) {
    railAlong(place, radius, angle, 0.9, 2);
    railAlong(place, radius, angle + 0.2, 2.8, 4.2);
  }
  sprinkle(place, radius, 0.7, length - 0.7, kit.rich ? 48 : 5);
  neckCables(place, 1.4, 0, 0.45, kit.rich ? 14 : 0);
}

export function quest(kit: Kit): void {
  const place = inPlace(kit, MODULES.quest);
  const length = placeLength(MODULES.quest);
  const radius = MODULES.quest.diameter / 2;
  const wide = length * 0.52;
  const { plate, metal, cloth } = place.bins;
  const narrow = { ...kit, bins: place.bins };
  shell(place, {
    look: SHELL.quest,
    radius,
    length: wide + NECK,
    around: 12,
    along: 2,
    cells: MIXED_CELLS,
    cone: 0.34,
  });
  platedDrum(
    plate,
    SHELL.quest,
    kit.random,
    { from: wide, to: length - 0.25, radius: 1.02 },
    {
      around: 8,
      along: 2,
      segments: kit.rich ? 3 : 2,
      tilt: 0.02,
      spread: 0.1,
      cells: PLAIN_CELLS,
    },
  );
  ring(
    metal,
    LOOKS.machined,
    { from: length - 0.25, to: length, radius: 1.02, endRadius: 0.8 },
    24,
    true,
  );
  metal.strut(TONES.recess, [-0.2, length - 0.02, 0], [-0.2, length + 0.02, 0], 0.55, {
    sides: 20,
    capped: true,
  });
  hoop(narrow, LOOKS.aluminium, 1.02, wide + 1.1, 0.08, 0.04);
  for (const [angle, along] of [
    [0.5, 1.05],
    [1.3, 1.05],
    [2.1, 1.05],
    [4.4, 1.05],
    [5.3, 1.05],
  ]) {
    const at = (offset: number): ScenePoint => onDrum(radius + 0.52, angle, along + offset);
    cloth.strut(LOOKS.warmWhite, at(-0.65), at(0.65), 0.46, {
      sides: kit.rich ? 18 : 10,
      capped: true,
      uv: [2, 0.6],
      shade: 0.95,
    });
    metal.strut(LOOKS.aluminium, at(-0.8), at(0.8), 0.12, { sides: 8, capped: true });
    for (const offset of [-0.45, 0.45])
      metal.strut(LOOKS.machined, at(offset - 0.03), at(offset + 0.03), 0.48, {
        sides: 18,
        capped: true,
      });
  }
  for (const angle of [0.2, 1.7, 3.1, 4.7]) {
    railAlong(place, 1.02, angle, wide + 0.2, length - 0.4);
    railAlong(place, radius, angle, 0.7, wide - 0.4);
  }
  sprinkle(place, radius, 0.6, wide - 0.4, kit.rich ? 21 : 3);
  spareRack(place, radius, wide);
}

function spareRack(kit: Kit, radius: number, along: number): void {
  const { metal, cloth } = kit.bins;
  const x = -radius * 0.35;
  const z = -radius - 1.1;
  lattice(
    metal,
    LOOKS.aluminium,
    [
      [x - 1.1, along - 2, z],
      [x - 1.1, along + 1.6, z],
      [x + 1.1, along + 1.6, z],
      [x + 1.1, along - 2, z],
    ],
    4,
    0.05,
    true,
  );
  metal.strut(LOOKS.aluminium, [x, along - 0.6, z], [x, along - 0.6, -radius], 0.1);
  for (const [dx, dy, size] of [
    [-0.55, -1.4, 0.95],
    [0.55, -1.2, 1.05],
    [-0.5, 0, 1.1],
    [0.6, 0.2, 0.9],
    [0, 1.2, 0.8],
  ])
    cloth.box(
      dx > 0 ? LOOKS.warmWhite : LOOKS.ivory,
      [x + dx, along + dy, z - 0.4],
      [size, size, 0.72],
      { soft: 0.07, uv: [0.45, 0.45], shade: 0.75 + size * 0.2 },
    );
}
