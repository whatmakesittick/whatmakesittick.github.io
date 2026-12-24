import type { Matrix4 } from 'three';
import { smoothstep } from '@core/math';
import { seededRandom } from '@core/random';
import { ripple, sampleField } from '../../../geometry/repair/folds';
import { block, softBox } from '../../../geometry/repair/softBox';
import {
  circleHole,
  drum,
  outline,
  pipe,
  plate,
  rod,
  spot,
  strap,
  turned,
} from '../../../geometry/repair/solids';
import type { Point2, Point3 } from '../../../geometry/repair/solids';
import { at, bolt } from '../hardware';
import { CRUMPLE_TILE } from '../looks';
import type { Parts, RepairKit } from '../looks';
import { TONE } from '../tones';

const CHEST = { size: [0.3, 0.19, 0.135], y: 0.3, z: 0.232 } as const;
const TOOLS = { y: 0.135, z: 0.262 } as const;
const QUARTER = Math.PI / 2;

const HOOK: readonly Point2[] = [
  [-0.009, 0],
  [-0.011, 0.07],
  [-0.018, 0.092],
  [-0.016, 0.118],
  [0.004, 0.13],
  [0.024, 0.121],
  [0.029, 0.1],
  [0.026, 0.082],
  [0.018, 0.084],
  [0.019, 0.102],
  [0.009, 0.115],
  [-0.003, 0.112],
  [-0.006, 0.097],
  [0.004, 0.078],
  [0.009, 0.0],
];

export function tetherHook(parts: Parts, place: Matrix4): void {
  parts.add('metal', plate(outline(HOOK), 0.012, 0.002), TONE.steel, place);
  parts.add(
    'metal',
    block(0.026, 0.034, 0.018, 0.004),
    TONE.aluminium,
    at(place, [0, -0.012, 0.006]),
  );
  parts.add(
    'metal',
    pipe(
      [
        [0.012, 0.03, 0.006],
        [0.021, 0.05, 0.006],
        [0.022, 0.084, 0.006],
      ],
      0.0025,
      6,
    ),
    TONE.steel,
    place,
  );
  bolt(parts, at(place, [0, 0.03, 0.012], QUARTER), 0.004, TONE.dark);
}

function ringAt(parts: Parts, place: Matrix4, radius: number): void {
  const points = Array.from({ length: 17 }, (_, i): Point3 => {
    const angle = (i / 16) * Math.PI * 2;
    return [Math.cos(angle) * radius, Math.sin(angle) * radius, 0];
  });
  parts.add('metal', pipe(points, 0.0022, 6), TONE.steel, place);
}

function reel(parts: Parts, place: Matrix4): void {
  parts.add(
    'metal',
    turned(
      [
        [0, 0],
        [0, 0.029],
        [0.004, 0.032],
        [0.026, 0.032],
        [0.03, 0.028],
        [0.03, 0.012],
        [0.036, 0.011],
        [0.036, 0],
      ],
      28,
    ),
    TONE.aluminium,
    place,
  );
  parts.add('metal', block(0.014, 0.022, 0.05, 0.003), TONE.dark, at(place, [0, 0.014, 0.03]));
}

function addChestBox(kit: RepairKit, parts: Parts): void {
  const place = spot([0, CHEST.y, CHEST.z], -0.06);
  parts.add(
    'canvas',
    softBox({
      size: CHEST.size,
      round: 0.012,
      cell: 0.012,
      tile: CRUMPLE_TILE / 2,
      height: ({ a, b, face, edge, position: p }) =>
        smoothstep(edge, 0, 0.03) * sampleField(kit.crumple, a * 1.9 + face * 0.27, b * 1.9 + 0.4) +
        0.002 * ripple(p.x * 18, p.y * 18, p.z * 18, 2),
    }),
    TONE.suit,
    place,
  );
  const [w, h, d] = CHEST.size;
  [-0.1, -0.035, 0.04, 0.105].forEach((x, i) => {
    const panel = at(place, [x, h / 2 + 0.004, 0.012]);
    parts.add('metal', block(0.052, 0.012, 0.072, 0.003), TONE.plate, panel);
    parts.add('metal', block(0.038, 0.006, 0.05, 0.002), TONE.dark, at(panel, [0, 0.006, 0]));
    if (i % 2) parts.add('metal', drum(0.013, 0.026, 18), TONE.aluminium, at(panel, [0, 0.006, 0]));
    else parts.add('metal', rod([0, 0.006, 0], [0.008, 0.032, 0.006], 0.0042), TONE.steel, panel);
  });
  [-1, 1].forEach((side) =>
    [0.035, -0.045].forEach((y) => {
      const panel = at(place, [side * (w / 2 + 0.004), y, 0.02], 0, side * QUARTER);
      parts.add('metal', block(0.075, 0.042, 0.012, 0.003), TONE.aluminium, panel);
      parts.add('metal', block(0.06, 0.028, 0.004, 0.001), TONE.dark, at(panel, [0, 0, 0.006]));
      parts.add(
        'paint',
        drum(0.006, 0.016, 12),
        TONE.stripeRed,
        at(panel, [-0.014, 0, 0.006], QUARTER),
      );
      parts.add('metal', drum(0.005, 0.014, 12), TONE.steel, at(panel, [0.014, 0, 0.006], QUARTER));
    }),
  );
  parts.add(
    'paint',
    block(0.13, 0.12, 0.003, 0.001),
    '#dedcec',
    at(place, [0.055, -0.01, d / 2 + 0.006]),
  );
  [-0.105, -0.075, -0.045].forEach((x) =>
    parts.add(
      'paint',
      block(0.012, 0.12, 0.003, 0.001),
      '#cfcce6',
      at(place, [x, -0.01, d / 2 + 0.005]),
    ),
  );
}

function addToolBoard(parts: Parts): void {
  const place = spot([0, TOOLS.y, TOOLS.z], -0.05);
  const board = outline([
    [-0.21, -0.02],
    [-0.21, 0.04],
    [-0.07, 0.06],
    [0.07, 0.06],
    [0.21, 0.04],
    [0.21, -0.02],
    [0.06, -0.045],
    [-0.06, -0.045],
  ]);
  [-0.17, -0.12, 0.12, 0.17].forEach((x) => board.holes.push(circleHole(x, 0.01, 0.012)));
  parts.add('metal', plate(board, 0.008), TONE.aluminium, place);
  const random = seededRandom(29);
  const tones = [TONE.steel, TONE.aluminium, TONE.electric, TONE.plate, TONE.dark];
  const span = (from: number, to: number) => from + (to - from) * random();
  for (let i = 0; i < 26; i += 1) {
    const x = -0.215 + (0.43 * (i % 13)) / 12;
    const where = at(
      place,
      [x, span(-0.05, 0.05), span(0.018, 0.05)],
      span(-0.4, 0.4),
      span(-0.5, 0.5),
      span(-0.6, 0.6),
    );
    const tone = tones[i % tones.length];
    if (i % 3 === 0)
      parts.add(
        'metal',
        drum(span(0.008, 0.019), span(0.03, 0.07), 18),
        tone,
        at(where, [0, -0.02, 0]),
      );
    else
      parts.add(
        'metal',
        block(span(0.018, 0.045), span(0.03, 0.075), span(0.012, 0.034), 0.003),
        tone,
        where,
      );
    if (i % 4 === 1) bolt(parts, at(where, [0, 0, 0.016], QUARTER), 0.005, TONE.dark);
  }
  [-0.16, -0.03, 0.1].forEach((x, i) =>
    tetherHook(
      parts,
      at(place, [x, -0.02 - i * 0.012, 0.056], 0.15, 0.4 - i * 0.5, 2.7 - i * 0.35),
    ),
  );
  [-0.19, 0.06, 0.2].forEach((x) => ringAt(parts, at(place, [x, 0.035, 0.05], 0.4, 0.5), 0.016));
  reel(parts, at(place, [-0.1, -0.03, 0.045], QUARTER));
  reel(parts, at(place, [0.17, -0.045, 0.04], QUARTER, 0.3));
  parts.add(
    'metal',
    rod([-0.27, -0.05, 0.03], [0.24, -0.075, 0.035], 0.0095, 16),
    TONE.steel,
    place,
  );
  [-0.27, 0.24].forEach((x) =>
    parts.add(
      'metal',
      drum(0.017, 0.03, 18),
      TONE.dark,
      at(place, [x, -0.06, 0.033], 0, 0, QUARTER),
    ),
  );
}

function addStraps(parts: Parts): void {
  const web = (points: readonly Point3[], width: number, tint: string) =>
    parts.add('canvas', strap(points, width, 0.003, [0, 0, 1]), tint);
  web(
    [
      [-0.12, 0.09, 0.345],
      [-0.19, 0.03, 0.35],
      [-0.235, -0.04, 0.3],
      [-0.235, -0.1, 0.22],
      [-0.2, -0.12, 0.15],
    ],
    0.026,
    TONE.webbing,
  );
  web(
    [
      [0.07, 0.1, 0.33],
      [0.13, 0.04, 0.365],
      [0.19, 0.04, 0.35],
      [0.235, 0.1, 0.29],
      [0.24, 0.18, 0.21],
    ],
    0.026,
    TONE.webbing,
  );
  web(
    [
      [0.02, 0.08, 0.32],
      [0.035, 0, 0.35],
      [0.02, -0.07, 0.32],
      [0.045, -0.13, 0.27],
    ],
    0.022,
    TONE.webbing,
  );
  parts.add('metal', block(0.034, 0.02, 0.008, 0.002), TONE.steel, spot([0.034, 0.005, 0.352]));
  tetherHook(parts, spot([0.047, -0.14, 0.27], 0, 0.3, 3));
}

export function addGear(kit: RepairKit, parts: Parts): void {
  addChestBox(kit, parts);
  addToolBoard(parts);
  addStraps(parts);
}

export function addCuffBook(parts: Parts, place: Matrix4): void {
  parts.add('paint', block(0.082, 0.007, 0.105, 0.0015), '#f0eee6', place);
  parts.add(
    'paint',
    block(0.086, 0.002, 0.109, 0.0008),
    TONE.gold,
    at(place, [0, -0.004, 0], 0.03),
  );
  parts.add(
    'metal',
    rod([-0.043, 0.003, -0.045], [-0.043, 0.003, 0.045], 0.0032),
    TONE.steel,
    place,
  );
  parts.add(
    'paint',
    block(0.06, 0.001, 0.004, 0.0004),
    TONE.electric,
    at(place, [0.004, 0.004, -0.028]),
  );
}
