import { smoothstep } from '@core/math';
import { ripple, sampleField } from '../../../geometry/repair/folds';
import { block, softBox } from '../../../geometry/repair/softBox';
import type { SkinPoint } from '../../../geometry/repair/softBox';
import { drum, spot, turned } from '../../../geometry/repair/solids';
import type { Point3 } from '../../../geometry/repair/solids';
import { at, bolt, boltRow, nameplate } from '../hardware';
import { CRUMPLE_TILE } from '../looks';
import type { Parts, RepairKit } from '../looks';
import { TONE } from '../tones';

const PACK = { width: 0.55, height: 0.74, depth: 0.2, y: 0.235, z: -0.285 } as const;
const JET = { width: 0.6, height: 0.29, depth: 0.27, y: -0.2, z: -0.3 } as const;
const TOWER = { x: 0.312, y: 0.12, z: -0.225, width: 0.062, height: 0.56, depth: 0.1 } as const;
const QUARTER = Math.PI / 2;

const draped = (kit: RepairKit, amount: number, seed: number) => (point: SkinPoint) => {
  const { a, b, face, edge, pillow, position: p } = point;
  const free = smoothstep(edge, 0, 0.05);
  return (
    free * amount * sampleField(kit.crumple, a * 1.25 + face * 0.23 + seed, b * 1.25 + seed * 1.7) +
    0.011 * Math.sqrt(pillow) * free +
    0.004 * ripple(p.x * 9, p.y * 9, p.z * 9, seed * 7)
  );
};

function addTower(parts: Parts, side: number): void {
  const { x, y, z, width, height, depth } = TOWER;
  const place = spot([side * x, y, z]);
  const shade = ({ edge }: SkinPoint) => {
    const worn = 0.93 + 0.07 * smoothstep(edge, 0, 0.012);
    return [worn, worn * 0.995, worn * 0.98] as const;
  };
  const hard = (size: Point3, where: Point3) =>
    parts.add(
      'canvas',
      softBox({
        size,
        round: 0.016,
        cell: 0.022,
        tile: 0.8,
        height: ({ position: p }) => 0.0012 * ripple(p.x * 30, p.y * 16, p.z * 30, side),
        shade,
      }),
      TONE.hardSuit,
      at(place, where),
    );
  hard([width, height, depth], [0, 0, 0]);
  hard([width * 1.06, 0.075, 0.185], [0, height / 2 - 0.022, 0.048]);
  const out = side * (width / 2);
  const face = (point: Point3) => at(place, point, 0, 0, -side * QUARTER);
  parts.add('paint', drum(0.044, 0.016, 32, 0.3), TONE.hardSuit, face([out, 0.045, 0]));
  parts.add('metal', drum(0.027, 0.022, 24), TONE.steel, face([out, 0.045, 0]));
  parts.add(
    'metal',
    block(0.012, 0.075, 0.017, 0.004),
    TONE.aluminium,
    at(place, [out + side * 0.026, 0.058, 0.004], 0.5),
  );
  parts.add(
    'paint',
    block(0.004, 0.034, 0.062, 0.0015),
    TONE.plate,
    at(place, [out + side * 0.002, height / 2 - 0.02, 0.098]),
  );
  [0.084, 0.112].forEach((lead) =>
    parts.add(
      'rubber',
      drum(0.0085, 0.006, 18),
      TONE.black,
      face([out + side * 0.001, height / 2 - 0.02, lead]),
    ),
  );
  [0.17, -0.04, -0.2].forEach((spotY) => bolt(parts, face([out, spotY, 0]), 0.008, TONE.dark));
  nameplate(
    parts,
    at(place, [out + side * 0.002, -0.085, 0], 0, side * QUARTER),
    '4',
    0.075,
    0.062,
  );
}

export function addPack(kit: RepairKit, parts: Parts, stripes: boolean): void {
  const place = spot([0, PACK.y, PACK.z]);
  const size: Point3 = [PACK.width, PACK.height, PACK.depth];
  parts.add(
    'canvas',
    softBox({
      size,
      round: 0.042,
      cell: 0.014 / kit.detail,
      tile: CRUMPLE_TILE,
      rounding: 5,
      height: draped(kit, 1.6, 0.3),
    }),
    TONE.suit,
    place,
  );
  const panel = softBox({
    size: [0.4, 0.5, 0.014],
    round: 0.006,
    cell: 0.02,
    tile: CRUMPLE_TILE,
    height: draped(kit, 0.8, 0.8),
  });
  parts.add('canvas', panel, TONE.suitTrim, at(place, [0, 0.02, -PACK.depth / 2 - 0.014]));
  const collar = softBox({
    size: [0.36, 0.12, 0.17],
    round: 0.03,
    cell: 0.016,
    tile: CRUMPLE_TILE,
    height: draped(kit, 1.2, 0.55),
  });
  parts.add('canvas', collar, TONE.suit, at(place, [0, PACK.height / 2 + 0.015, 0.035], 0.2));
  [-1, 1].forEach((side) => {
    const flank = side * (PACK.width / 2 + 0.006);
    if (stripes)
      parts.add(
        'paint',
        block(0.006, 0.026, 0.125, 0.002),
        TONE.stripeRed,
        at(place, [flank, 0.292, 0.005], 0.12),
      );
    const port = at(place, [flank, 0.225, 0.008], 0, 0, -side * QUARTER);
    parts.add(
      'paint',
      turned(
        [
          [0, 0.044],
          [0.007, 0.044],
          [0.007, 0.036],
          [-0.02, 0.034],
        ],
        32,
      ),
      TONE.tan,
      port,
    );
    parts.add('rubber', drum(0.036, 0.003, 32), TONE.black, port);
    for (let i = 0; i < 5; i += 1)
      parts.add(
        'metal',
        block(0.004, 0.003, 0.03, 0.001),
        TONE.aluminium,
        at(port, [Math.sin(i * 1.257) * 0.017, 0.004, Math.cos(i * 1.257) * 0.017], 0, i * 1.257),
      );
    addTower(parts, side);
  });
  addJetPack(kit, parts);
}

function addJetPack(kit: RepairKit, parts: Parts): void {
  const place = spot([0, JET.y, JET.z]);
  const { width, height, depth } = JET;
  parts.add(
    'canvas',
    softBox({
      size: [width, height, depth],
      round: 0.02,
      cell: 0.016 / kit.detail,
      tile: CRUMPLE_TILE,
      height: draped(kit, 0.9, 0.13),
    }),
    TONE.hardSuit,
    place,
  );
  parts.add(
    'canvas',
    softBox({
      size: [width - 0.1, height - 0.09, 0.012],
      round: 0.005,
      cell: 0.03,
      tile: CRUMPLE_TILE,
      height: draped(kit, 0.5, 0.4),
    }),
    TONE.ivory,
    at(place, [0, 0.01, -depth / 2 - 0.013]),
  );
  parts.add(
    'rubber',
    drum(0.044, 0.004, 36),
    TONE.black,
    at(place, [0.12, 0.03, -depth / 2 - 0.026], -QUARTER),
  );
  parts.add(
    'metal',
    turned(
      [
        [0, 0.05],
        [0.006, 0.05],
        [0.006, 0.043],
      ],
      36,
    ),
    TONE.aluminium,
    at(place, [0.12, 0.03, -depth / 2 - 0.024], -QUARTER),
  );
  parts.add(
    'metal',
    block(0.024, 0.075, 0.014, 0.004),
    TONE.dark,
    at(place, [0.12, 0.03, -depth / 2 - 0.034], 0, 0, 0.6),
  );
  [-1, 1].forEach((side) => {
    const flank = side * (width / 2 + 0.006);
    [-0.075, -0.025, 0.025, 0.075].forEach((z) => {
      const nozzle = at(place, [flank, -0.02, z], 0, 0, -side * QUARTER);
      parts.add(
        'metal',
        turned(
          [
            [0, 0.013],
            [0.006, 0.013],
            [0.006, 0.0095],
            [-0.01, 0.006],
          ],
          20,
        ),
        TONE.gold,
        nozzle,
      );
      parts.add('rubber', drum(0.009, 0.002, 18), TONE.black, nozzle);
    });
    boltRow(
      parts,
      at(place, [flank, 0, 0], 0, 0, -side * QUARTER),
      [0.115, 0, -0.1],
      [0.115, 0, 0.1],
      5,
      0.005,
      TONE.dark,
    );
    parts.add(
      'metal',
      block(0.03, 0.024, depth - 0.04, 0.004),
      TONE.bronze,
      at(place, [side * (width / 2 - 0.06), -height / 2 - 0.013, 0]),
    );
  });
}
