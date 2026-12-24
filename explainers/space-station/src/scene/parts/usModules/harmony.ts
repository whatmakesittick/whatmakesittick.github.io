import { toScene } from '../../../model/frame';
import { MODULES } from '../../../model/layout';
import { LOOKS } from '../../finishes';
import { lattice } from '../fittings';
import { hatch, inPlace, placeLength, railAlong, sprinkle } from '../moduleKit';
import type { Kit } from '../moduleKit';
import { SHELL, TONES } from '../moduleLooks';
import { MIXED_CELLS, PLAIN_CELLS, hoop, shell } from './shell';

export function harmony(kit: Kit): void {
  const place = inPlace(kit, MODULES.harmony);
  const length = placeLength(MODULES.harmony);
  const radius = MODULES.harmony.diameter / 2;
  shell(place, { look: SHELL.harmony, radius, length, around: 12, along: 5, cells: MIXED_CELLS });
  for (const angle of [0.6, 1.0, 2.2, 2.6, 3.7, 4.2, 5.2, 5.7]) {
    railAlong(place, radius, angle, 0.8, 1.9);
    railAlong(place, radius, angle + 0.08, 2.7, 3.7);
  }
  for (const along of [2.1, 3.9]) hoop(place, LOOKS.aluminium, radius, along, 0.07, 0.02);
  sprinkle(place, radius, 0.7, length - 0.8, kit.rich ? 56 : 6);
  const [x, y] = toScene(MODULES.columbus.from);
  hatch(kit, [x, y - radius + 0.02, 0], [0, -1, 0]);
}

export function columbus(kit: Kit): void {
  const place = inPlace(kit, MODULES.columbus);
  const length = placeLength(MODULES.columbus);
  const radius = MODULES.columbus.diameter / 2;
  shell(place, {
    look: SHELL.columbus,
    radius,
    length,
    around: 14,
    along: 3,
    cells: PLAIN_CELLS,
    tilt: 0.012,
    spread: 0.05,
    cone: 0.5,
  });
  for (const along of [2.4, 4.45]) hoop(place, TONES.seam, radius, along, 0.03, 0.006);
  for (const angle of [0.35, 1.2, 2.8, 4.1, 5.5]) {
    railAlong(place, radius, angle, 1, 2.2);
    railAlong(place, radius, angle + 0.05, 3.2, 4.6);
  }
  sprinkle(place, radius, 0.9, length - 1, kit.rich ? 27 : 4);
  payloadFrame(place, length);
}

function payloadFrame(kit: Kit, length: number): void {
  const { metal, cloth } = kit.bins;
  for (const up of [1, -1]) {
    const x = up * 1.55;
    const base = length - 0.3;
    lattice(
      metal,
      LOOKS.warmWhite,
      [
        [x, base, -1.1],
        [x, base + 1.7, -1.1],
        [x, base + 1.7, 1.1],
        [x, base, 1.1],
      ],
      3,
      0.045,
      true,
    );
    for (const z of [-1.1, 1.1])
      metal.strut(LOOKS.warmWhite, [x, base + 1.5, z], [x * 0.55, base, z * 0.8], 0.05);
    for (const z of [-0.6, 0.6]) {
      cloth.box(
        z * up > 0 ? LOOKS.warmWhite : LOOKS.ivory,
        [x + up * 0.5, base + 1, z],
        [0.9, 1.1, 0.95],
        { soft: 0.07, uv: [0.45, 0.45], shade: z > 0 ? 0.95 : 0.8 },
      );
      metal.box(TONES.adapter, [x + up * 0.98, base + 1.1, z], [0.12, 0.5, 0.5]);
    }
  }
  metal.box(LOOKS.greyPaint, [0, length - 0.1, 0], [1.6, 0.3, 1.8]);
}
