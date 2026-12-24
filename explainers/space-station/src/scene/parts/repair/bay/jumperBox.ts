import { smoothstep } from '@core/math';
import { sampleField } from '../../../geometry/repair/folds';
import { block, softBox } from '../../../geometry/repair/softBox';
import { drum, spot, turned } from '../../../geometry/repair/solids';
import { at, handrail, nameplate } from '../hardware';
import { CRUMPLE_TILE } from '../looks';
import type { Parts, RepairKit } from '../looks';
import { TONE } from '../tones';

const QUARTER = Math.PI / 2;

export function addJumperBox(kit: RepairKit, parts: Parts): void {
  const place = spot([0, 0, 0]);
  parts.add('metal', block(0.52, 0.16, 0.3, 0.01), TONE.plate, place);
  const hood = softBox({
    size: [0.56, 0.12, 0.22],
    round: 0.018,
    cell: 0.02,
    tile: CRUMPLE_TILE / 1.4,
    height: ({ a, b, face, edge }) =>
      smoothstep(edge, 0, 0.04) *
      1.4 *
      sampleField(kit.crumple, a * 1.3 + face * 0.2, b * 1.3 + 0.6),
  });
  parts.add('cover', hood, TONE.hoseCloth, at(place, [0, 0.06, -0.07]));
  [-0.15, -0.05, 0.05, 0.15].forEach((x, i) => {
    const port = at(place, [x, 0.06, 0.155], QUARTER * 0.62);
    parts.add(
      'metal',
      turned(
        [
          [-0.03, 0.036],
          [0.01, 0.036],
          [0.012, 0.043],
          [0.03, 0.043],
          [0.034, 0.032],
          [0.055, 0.03],
          [0.055, 0],
        ],
        26,
      ),
      i % 2 ? TONE.steel : TONE.aluminium,
      port,
    );
    parts.add('metal', drum(0.0435, 0.007, 26), TONE.gold, at(port, [0, 0.018, 0]));
  });
  [-1, 1].forEach((side) =>
    handrail(parts, at(place, [side * 0.29, 0, 0.0], 0, side * QUARTER), 0.22),
  );
  nameplate(parts, at(place, [0.12, 0.128, -0.07], -QUARTER), 'CAUTION', 0.12);
  [-0.2, 0.2].forEach((x) =>
    parts.add('metal', block(0.05, 0.16, 0.06, 0.004), TONE.bronze, at(place, [x, -0.14, 0.05])),
  );
}
