import { FULL_TURN } from '@core/math';
import { MODULES } from '../../../model/layout';
import { LOOKS } from '../../finishes';
import { onDrum } from '../../geometry/plates';
import { between } from '../fittings';
import { button, inPlace, neckCables, placeLength, railAlong, sprinkle } from '../moduleKit';
import type { Kit } from '../moduleKit';
import { SHELL, TONES } from '../moduleLooks';
import { hoop, shell, stringer } from './shell';

const RIBBED_CELLS = [4, 11, 8, 14, 10] as const;

export function destiny(kit: Kit): void {
  const place = inPlace(kit, MODULES.destiny);
  const length = placeLength(MODULES.destiny);
  const radius = MODULES.destiny.diameter / 2;
  shell(place, {
    look: SHELL.destiny,
    radius,
    length,
    around: 12,
    along: 4,
    cells: RIBBED_CELLS,
    tilt: 0.016,
    spread: 0.08,
  });
  const { fine, metal } = place.bins;
  for (let i = 0; i < 12; i += 1)
    stringer(place, TONES.seam, radius, (i / 12) * FULL_TURN, 0.65, length - 0.65, 0.06, 0.02);
  for (const along of [2.6, 4.6, 6.6]) hoop(place, LOOKS.aluminium, radius, along, 0.09, 0.02);
  const nadir = Math.PI;
  const [wx, wy, wz] = onDrum(radius + 0.02, nadir, 4.6);
  metal.strut(TONES.fitting, [wx + 0.1, wy, wz], [wx - 0.06, wy, wz], 0.42, {
    sides: 24,
    capped: true,
  });
  metal.strut(TONES.glass, [wx, wy, wz], [wx - 0.075, wy, wz], 0.3, { sides: 24, capped: true });
  if (!kit.rich) return;
  for (let i = 0; i < 54; i += 1) {
    const angle = ((Math.floor(kit.random() * 12) + 0.5) / 12) * FULL_TURN;
    const along = between(kit.random, 0.8, length - 0.8);
    button(fine, TONES.fitting, radius, angle, along, 0.1, 0.025);
    button(fine, TONES.seam, radius, angle, along, 0.05, 0.032);
  }
  for (let i = 0; i < 12; i += 1) {
    const angle = ((i + 0.5) / 12) * FULL_TURN;
    railAlong(place, radius, angle, 0.9, 2.2);
    if (i % 2) railAlong(place, radius, angle, 5, 6.3);
    fine.cable(
      LOOKS.cable,
      [
        onDrum(radius + 0.03, angle, 0.7),
        onDrum(radius + 0.05, angle + 0.4, length / 2),
        onDrum(radius + 0.03, angle - 0.1, length - 0.7),
      ],
      0.014,
    );
  }
  sprinkle(place, radius, 0.8, length - 0.8, 40);
  neckCables(place, 1.5, 0, 0.5, 16);
  neckCables(place, 1.5, length, 0.5, 16);
}
