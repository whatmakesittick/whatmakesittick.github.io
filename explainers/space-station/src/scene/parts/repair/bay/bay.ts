import { Path, Vector3 } from 'three';
import type { Group, Matrix4 } from 'three';
import { smoothstep } from '@core/math';
import type { Steps } from '@core/scene/pacing';
import { ripple, sampleField } from '../../../geometry/repair/folds';
import { block, softBox } from '../../../geometry/repair/softBox';
import { drum, outline, pipe, plate, rod, spot, turned } from '../../../geometry/repair/solids';
import type { Point2, Point3 } from '../../../geometry/repair/solids';
import { roundedRectHole, roundedRectShape } from '@core/scene/geometry/extrude';
import { BOLTS, FLUID_PORTS, LINE } from '../dimensions';
import { at, bolt, boltRow, handrail, nameplate } from '../hardware';
import { CRUMPLE_TILE, buildBatch, createBatch } from '../looks';
import type { Parts, RepairKit, Skin } from '../looks';
import type { LabelText } from '../labels';
import { TONE, WARMTH } from '../tones';
import { BAY, CABLE_ROOTS, HOSE_ROOTS } from './places';
import { rootPoints, rootRadius } from './roots';

const QUARTER = Math.PI / 2;
const BEAM = { tall: 0.17, flange: 0.1, web: 0.009, pocket: 0.2, rib: 0.028 } as const;
const GUIDE = { x: 0.905, z: 0.665, top: 0.66, bottom: -0.02 } as const;
const COVER_TONE = '#8b929b';

interface Unit {
  readonly at: Point3;
  readonly size: Point3;
  readonly tint: string;
  readonly text: LabelText;
}

const UNITS: readonly Unit[] = [
  { at: [-0.72, 0.62, 1.1], size: [0.5, 0.2, 0.34], tint: TONE.plate, text: 'J3' },
  { at: [-0.08, 0.6, 1.12], size: [0.62, 0.14, 0.36], tint: TONE.hardSuit, text: 'P1-0427' },
  { at: [1.5, 0.63, 1.12], size: [0.42, 0.2, 0.34], tint: TONE.plate, text: 'STOW' },
  { at: [1.46, 0.6, -1.14], size: [0.34, 0.14, 0.3], tint: TONE.tan, text: 'J5' },
  { at: [-1.28, 0.62, -1.12], size: [0.4, 0.18, 0.34], tint: TONE.plate, text: '0510' },
  { at: [1.78, 0.2, 0.42], size: [0.46, 0.24, 0.5], tint: TONE.hardSuit, text: 'CAUTION' },
  { at: [1.82, 0.16, -0.36], size: [0.36, 0.2, 0.44], tint: TONE.tan, text: 'J4' },
  { at: [-1.32, 0.18, 0.4], size: [0.34, 0.3, 0.5], tint: TONE.plate, text: 'J1' },
  { at: [-1.32, 0.12, -0.34], size: [0.34, 0.24, 0.6], tint: TONE.hardSuit, text: 'J2' },
];

function channel(parts: Parts, place: Matrix4, length: number, tall: number, tint: string): void {
  const half = tall / 2;
  const web = roundedRectShape(
    { minA: -length / 2, maxA: length / 2, minB: -half, maxB: half },
    0.012,
  );
  const count = Math.max(1, Math.floor((length - 0.1) / BEAM.pocket));
  const step = (length - 0.08) / count;
  for (let i = 0; i < count; i += 1) {
    const from = -length / 2 + 0.04 + i * step + BEAM.rib / 2;
    if (i % 4 === 3) continue;
    web.holes.push(
      roundedRectHole(
        { minA: from, maxA: from + step - BEAM.rib, minB: -half + 0.032, maxB: half - 0.032 },
        0.022,
      ),
    );
  }
  const flat = at(place, [0, 0, 0], -QUARTER);
  parts.add('metal', plate(web, BEAM.web), tint, flat);
  [-1, 1].forEach((side) => {
    parts.add(
      'metal',
      block(length, BEAM.flange, BEAM.web, 0.002),
      tint,
      at(place, [0, -BEAM.flange / 2, side * (half - BEAM.web / 2)]),
    );
    parts.add(
      'metal',
      block(length, BEAM.web, 0.03, 0.002),
      tint,
      at(place, [0, -BEAM.flange, side * (half - 0.015)]),
    );
    boltRow(
      parts,
      place,
      [-length / 2 + 0.04, BEAM.web, side * (half - 0.015)],
      [length / 2 - 0.04, BEAM.web, side * (half - 0.015)],
      Math.round(length / 0.085),
      0.0042,
    );
  });
  for (let i = 0; i <= count; i += 1)
    parts.add(
      'metal',
      block(BEAM.web, BEAM.flange * 0.9, tall - 0.02, 0.002),
      tint,
      at(place, [-length / 2 + 0.04 + i * step, -BEAM.flange * 0.45, 0]),
    );
}

const GUSSET: readonly Point2[] = [
  [0, 0],
  [0.34, 0],
  [0.34, 0.05],
  [0.09, 0.5],
  [0, 0.5],
];
const GUSSET_POCKETS: readonly (readonly Point2[])[] = [
  [
    [0.025, 0.03],
    [0.15, 0.03],
    [0.15, 0.13],
    [0.025, 0.13],
  ],
  [
    [0.175, 0.03],
    [0.31, 0.03],
    [0.31, 0.05],
    [0.262, 0.13],
    [0.175, 0.13],
  ],
  [
    [0.025, 0.155],
    [0.12, 0.155],
    [0.12, 0.27],
    [0.025, 0.27],
  ],
  [
    [0.143, 0.155],
    [0.245, 0.155],
    [0.185, 0.27],
    [0.143, 0.27],
  ],
  [
    [0.025, 0.295],
    [0.17, 0.295],
    [0.115, 0.4],
    [0.025, 0.4],
  ],
  [
    [0.025, 0.42],
    [0.1, 0.42],
    [0.075, 0.475],
    [0.025, 0.475],
  ],
];

function gusset(parts: Parts, place: Matrix4, tint: string): void {
  const face = outline(GUSSET);
  GUSSET_POCKETS.forEach((pocket) => face.holes.push(softened(pocket)));
  parts.add('metal', plate(face, 0.045, 0.004), tint, place);
  parts.add('metal', plate(outline(GUSSET), 0.007), tint, at(place, [0, 0, 0.018]));
  [
    [0.05, 0.015],
    [0.2, 0.015],
    [0.3, 0.015],
    [0.013, 0.2],
    [0.013, 0.38],
  ].forEach(([x, y]) => bolt(parts, at(place, [x, y, 0.045], QUARTER), 0.006));
}

function softened(points: readonly Point2[]): Path {
  const hole = new Path();
  const middle = (a: Point2, b: Point2, share: number): Point2 => [
    a[0] + (b[0] - a[0]) * share,
    a[1] + (b[1] - a[1]) * share,
  ];
  points.forEach((corner, i) => {
    const before = points[(i + points.length - 1) % points.length];
    const after = points[(i + 1) % points.length];
    const enter = middle(corner, before, 0.26);
    const leave = middle(corner, after, 0.26);
    if (i === 0) hole.moveTo(...enter);
    else hole.lineTo(...enter);
    hole.quadraticCurveTo(corner[0], corner[1], leave[0], leave[1]);
  });
  hole.closePath();
  return hole;
}

function tanCover(parts: Parts, place: Matrix4, width: number, tall: number): void {
  const face = roundedRectShape({ minA: 0, maxA: width, minB: 0, maxB: tall }, 0.03);
  const gap = 0.016;
  const cells: readonly (readonly [number, number, number, number])[] = [
    [0, 0, 0.5, 0.42],
    [0.5, 0, 1, 0.42],
    [0, 0.42, 1, 1],
  ];
  cells.forEach(([a, b, c, d]) =>
    face.holes.push(
      roundedRectHole(
        {
          minA: a * width + gap,
          maxA: c * width - gap,
          minB: b * tall + gap,
          maxB: d * tall - gap,
        },
        0.025,
      ),
    ),
  );
  parts.add('paint', plate(face, 0.016, 0.004), TONE.tan, place);
  parts.add(
    'paint',
    plate(
      roundedRectShape(
        { minA: 0.004, maxA: width - 0.004, minB: 0.004, maxB: tall - 0.004 },
        0.028,
      ),
      0.008,
    ),
    TONE.tan,
    place,
  );
  [
    [0.02, 0.02],
    [width - 0.02, 0.02],
    [0.02, tall - 0.02],
    [width - 0.02, tall - 0.02],
  ].forEach(([x, y]) => bolt(parts, at(place, [x, y, 0.016], QUARTER), 0.0045));
}

function* addFrame(parts: Parts): Steps<void> {
  const { front, back, railZ, postX, left, right } = BAY;
  const long = right - left;
  const center = (left + right) / 2;
  for (const side of [-1, 1]) {
    channel(parts, spot([center, front, side * railZ]), long, BEAM.tall, TONE.aluminium);
    yield;
    channel(parts, spot([center, back + 0.1, side * railZ]), long, BEAM.tall * 0.8, TONE.bronze);
    yield;
  }
  for (const x of [-postX, postX, 2.18]) {
    channel(
      parts,
      spot([x, front - 0.012, 0], 0, QUARTER),
      railZ * 2 - BEAM.tall,
      0.11,
      TONE.aluminium,
    );
    [-1, 1].forEach((side) => {
      const outer = spot([x, front - 0.012, side * (railZ + 0.32)], 0, QUARTER);
      channel(parts, outer, 0.46, 0.11, TONE.aluminium);
      parts.add(
        'metal',
        block(0.075, front - back, 0.05, 0.004),
        TONE.bronze,
        spot([x, 0, side * railZ]),
      );
      parts.add(
        'metal',
        block(0.05, front - back, 0.075, 0.004),
        TONE.bronze,
        spot([x + 0.03, 0, side * railZ]),
      );
    });
    yield;
  }
  [-1, 1].forEach((side) => {
    parts.add(
      'metal',
      rod([-postX, back + 0.1, side * railZ], [0, front - 0.15, side * (railZ + 0.03)], 0.026, 16),
      TONE.bronze,
    );
    parts.add(
      'metal',
      rod([postX, back + 0.1, side * railZ], [0, front - 0.15, side * (railZ + 0.03)], 0.026, 16),
      TONE.bronze,
    );
  });
}

function addGuides(parts: Parts): void {
  const { x, z, top, bottom } = GUIDE;
  [-1, 1].forEach((sx) =>
    [-1, 1].forEach((sz) => {
      const tall = top - bottom;
      const y = (top + bottom) / 2;
      parts.add(
        'metal',
        block(0.01, tall, 0.09, 0.002),
        TONE.steel,
        spot([sx * x, y, sz * (z - 0.045)]),
      );
      parts.add(
        'metal',
        block(0.1, tall, 0.01, 0.002),
        TONE.steel,
        spot([sx * (x - 0.05), y, sz * z]),
      );
      parts.add(
        'metal',
        block(0.01, 0.09, 0.09, 0.002),
        TONE.gold,
        spot([sx * (x + 0.018), top + 0.036, sz * (z - 0.045)], 0, 0, -sx * 0.42),
      );
      parts.add(
        'metal',
        block(0.1, 0.09, 0.01, 0.002),
        TONE.gold,
        spot([sx * (x - 0.05), top + 0.036, sz * (z + 0.018)], sz * 0.42),
      );
      boltRow(
        parts,
        spot([sx * (x - 0.006), 0, sz * (z - 0.05)], 0, 0, sx * QUARTER),
        [sx * bottom + 0.05 * sx, 0, 0],
        [sx * top - 0.05 * sx, 0, 0],
        7,
        0.004,
        TONE.dark,
      );
    }),
  );
}

function addFloor(parts: Parts): void {
  [-1, 1].forEach((side) =>
    channel(parts, spot([side * 0.79, -0.035, 0], 0, QUARTER), 1.5, 0.16, TONE.aluminium),
  );
  [-1, 1].forEach((side) =>
    channel(parts, spot([0, -0.05, side * 0.55]), 1.42, 0.1, TONE.aluminium),
  );
  BOLTS.forEach(([x, , z], i) => {
    const place = spot([x, -0.026, z]);
    parts.add('metal', drum(0.062, 0.014, 32), TONE.steel, place);
    parts.add(
      'metal',
      turned(
        [
          [0.014, 0.036],
          [0.02, 0.04],
          [0.036, 0.04],
          [0.036, 0.021],
          [0.0, 0.021],
        ],
        28,
      ),
      TONE.gold,
      place,
    );
    parts.add('rubber', drum(0.021, 0.004, 24), TONE.black, at(place, [0, 0.013, 0]));
    const pin = i % 2 ? 0.085 : -0.085;
    if (i === 0 || i === 3)
      parts.add(
        'metal',
        turned(
          [
            [0.012, 0.024],
            [0.04, 0.024],
            [0.13, 0.007],
            [0.134, 0],
          ],
          24,
        ),
        TONE.steel,
        at(place, [-pin, 0, pin]),
      );
    nameplate(
      parts,
      at(place, [-Math.sign(x) * 0.11, 0.004, -Math.sign(z) * 0.07], -QUARTER),
      `J${i + 1}` as 'J1',
      0.045,
    );
  });
}

function* addBlanket(kit: RepairKit, parts: Parts): Steps<void> {
  const quilt = (size: Point3, place: Matrix4, seed: number, tint: string) =>
    parts.add(
      'cover',
      softBox({
        size,
        round: 0.012,
        cell: 0.042 / kit.detail,
        tile: CRUMPLE_TILE,
        height: ({ a, b, face, edge, position: p }) =>
          smoothstep(edge, 0, 0.06) *
            3.2 *
            sampleField(kit.crumple, a * 0.9 + face * 0.3 + seed, b * 0.9 + seed) +
          0.012 * ripple(p.x * 4, p.y * 4, p.z * 4, seed * 9),
      }),
      tint,
      place,
    );
  quilt([3.86, 0.04, 2.5], spot([0.4, BAY.back + 0.02, 0]), 0.5, COVER_TONE);
  quilt([3.8, 0.03, 0.4], spot([0.4, 0.46, 1.12]), 0.15, COVER_TONE);
  yield;
  quilt([1.86, 0.03, 1.42], spot([0, -0.24, 0]), 0.2, COVER_TONE);
  quilt([1.05, 0.03, 1.42], spot([1.6, 0.02, 0]), 0.6, COVER_TONE);
  yield;
  quilt([0.46, 0.05, 1.42], spot([-1.3, 0.6, 0]), 0.8, TONE.ivory);
  quilt([1.86, 0.5, 0.03], spot([0, 0.28, -0.74]), 0.4, COVER_TONE);
  quilt([1.86, 0.5, 0.03], spot([0, 0.28, 0.74]), 0.9, COVER_TONE);
  yield;
  quilt([0.78, 0.34, 0.42], spot([-0.55, 0.62, -1.14]), 0.35, TONE.ivory);
  quilt([0.62, 0.26, 0.4], spot([0.38, 0.66, -1.13]), 0.75, TONE.armCloth);
}

function addHoseRoots(parts: Parts): void {
  parts.add('metal', block(0.2, 0.024, 1.02, 0.005), TONE.steel, spot([1.34, 0.36, -0.17]));
  HOSE_ROOTS.forEach((root, i) => {
    const r = FLUID_PORTS[i].bore / 2 + LINE.lagging;
    parts.add(
      'metal',
      turned(
        [
          [-0.07, r * 1.3],
          [-0.05, r * 1.5],
          [-0.03, r * 1.5],
          [-0.028, r * 1.1],
          [0.02, r * 1.1],
          [0.022, r * 1.25],
          [0.04, r * 1.25],
        ],
        28,
      ),
      TONE.steel,
      root,
    );
    parts.add('metal', pipe(rootPoints(i), rootRadius(i), 14), TONE.steel);
    nameplate(
      parts,
      spot([1.44, 0.374, root.elements[14]], -QUARTER, 0, QUARTER),
      FLUID_PORTS[i].name,
      0.06,
    );
  });
}

function addHarness(parts: Parts): void {
  const lane = (z: number, y: number, radius: number, tint: string, seed: number) => {
    const points = Array.from({ length: 12 }, (_, i): Point3 => {
      const x = -1.4 + i * 0.33;
      return [x, y + 0.008 * Math.sin(i * 1.7 + seed), z + 0.01 * Math.sin(i * 2.3 + seed * 2)];
    });
    parts.add('rubber', pipe(points, radius, 8), tint);
  };
  lane(-0.66, 0.6, 0.008, '#c9c4b4', 1);
  lane(-0.645, 0.61, 0.006, '#55524c', 2);
  lane(-0.67, 0.585, 0.006, '#8a4b32', 3);
  lane(-0.95, 0.74, 0.011, '#d9d5c8', 4);
  lane(-0.925, 0.742, 0.007, '#6a655c', 5);
  for (let i = 0; i < 9; i += 1)
    parts.add(
      'metal',
      block(0.016, 0.026, 0.05, 0.003),
      TONE.steel,
      spot([-1.3 + i * 0.42, 0.742, -0.938]),
    );
  parts.add('metal', block(0.05, 0.05, 0.34, 0.005), TONE.dark, spot([1.2, 0.55, 0.42]));
  CABLE_ROOTS.forEach((root) =>
    parts.add('metal', drum(0.016, 0.03, 16), TONE.steel, at(root, [0, 0.01, 0])),
  );
}

function addSocket(parts: Parts, place: Matrix4): void {
  parts.add('metal', block(0.13, 0.012, 0.13, 0.003), TONE.bronze, place);
  parts.add(
    'metal',
    turned(
      [
        [0.006, 0.043],
        [0.1, 0.038],
        [0.105, 0.045],
        [0.125, 0.045],
        [0.125, 0.031],
        [0.02, 0.029],
        [0.02, 0],
      ],
      12,
    ),
    TONE.bronze,
    place,
  );
}

function addFloodlight(parts: Parts, place: Matrix4): void {
  parts.add('metal', rod([0, 0, 0], [0, 0.12, 0], 0.014), TONE.steel, place);
  const head = at(place, [0, 0.16, 0], 0.7);
  parts.add('metal', block(0.16, 0.1, 0.09, 0.012), TONE.plate, head);
  parts.add('metal', block(0.14, 0.08, 0.02, 0.004), TONE.dark, at(head, [0, 0, 0.045]));
  parts.add('lamp', block(0.12, 0.06, 0.008, 0.003), '#ffffff', at(head, [0, 0, 0.056]));
  for (let i = 0; i < 6; i += 1)
    parts.add(
      'metal',
      block(0.004, 0.085, 0.04, 0.001),
      TONE.dark,
      at(head, [-0.055 + i * 0.022, 0, -0.06]),
    );
}

function addElectronicsBox(
  parts: Parts,
  { at: [x, y, z], size: [w, h, d], tint, text }: Unit,
  seed: number,
): void {
  const place = spot([x, y, z]);
  parts.add('paint', block(w, h, d, 0.006), tint, place);
  const top = at(place, [0, h / 2, 0]);
  parts.add('paint', block(w - 0.03, 0.012, d - 0.03, 0.004), tint, at(top, [0, 0.004, 0]));
  [-1, 1].forEach((side) => {
    boltRow(
      parts,
      top,
      [-w / 2 + 0.03, 0.01, side * (d / 2 - 0.028)],
      [w / 2 - 0.03, 0.01, side * (d / 2 - 0.028)],
      Math.round(w / 0.09),
      0.0045,
    );
    const grip = pipe(
      [
        [-0.05, 0, 0],
        [-0.045, 0.034, 0],
        [0, 0.04, 0],
        [0.045, 0.034, 0],
        [0.05, 0, 0],
      ],
      0.006,
      8,
    );
    parts.add('metal', grip, TONE.steel, at(top, [side * (w / 2 - 0.09), 0.01, 0.02], 0, QUARTER));
  });
  nameplate(parts, at(top, [0, 0.0115, -d / 4], -QUARTER), text, 0.08);
  const plug = at(top, [-w / 5, 0.01, d / 5]);
  parts.add('metal', drum(0.02, 0.05, 18), TONE.electric, plug);
  const reach = seed % 2 ? 0.3 : -0.3;
  parts.add(
    'rubber',
    pipe(
      [
        [0, 0.045, 0],
        [0.01, 0.1, 0.02],
        [reach * 0.5, 0.09, 0.05],
        [reach, -0.05, 0.02],
        [reach * 1.1, -0.24, 0],
      ],
      0.0065,
      8,
    ),
    seed % 3 ? '#c9c4b4' : '#55524c',
    plug,
  );
}

const POST = { stand: 0.32, truss: 1.06, rail: 0.86, radius: 0.052, plate: 0.2 } as const;

function addStowageHolder(parts: Parts, stowed: Matrix4): void {
  const base = new Vector3().setFromMatrixPosition(stowed);
  const out = new Vector3(0, -1, 0).transformDirection(stowed);
  const seat = at(stowed, [0, 0, 0], Math.PI);
  parts.add('metal', drum(POST.plate, 0.035, 32), TONE.dark, seat);
  parts.add('metal', drum(POST.plate * 0.62, 0.1, 28), TONE.steel, seat);
  for (let i = 0; i < 4; i += 1) {
    const angle = (i + 0.5) * QUARTER;
    const lug: Point3 = [Math.sin(angle) * 0.16, 0.035, Math.cos(angle) * 0.16];
    bolt(parts, at(seat, lug), 0.014);
  }
  const stand = base.clone().addScaledVector(out, POST.stand);
  const foot = new Vector3(stand.x, POST.truss, Math.min(stand.z, POST.rail));
  const bent: Point3[] = [
    base.clone().addScaledVector(out, 0.06),
    base.clone().addScaledVector(out, POST.stand * 0.7),
    stand.clone().lerp(foot, 0.08),
    stand.clone().lerp(foot, 0.5),
    foot,
  ].map(({ x, y, z }): Point3 => [x, y, z]);
  parts.add('metal', pipe(bent, POST.radius, 20), TONE.aluminium);
  const hold = spot([foot.x, foot.y, foot.z]);
  parts.add('metal', block(0.3, 0.12, 0.26, 0.012), TONE.bronze, hold);
  [-1, 1].forEach((side) => {
    parts.add('metal', block(0.05, 0.18, 0.3, 0.008), TONE.steel, at(hold, [side * 0.12, 0, 0]));
    bolt(parts, at(hold, [side * 0.07, 0.06, 0.08]), 0.012);
  });
}

export function* createBayFrame(
  kit: RepairKit,
  skin: Skin,
  stowed: readonly Matrix4[],
): Steps<Group> {
  const parts = createBatch().warm(WARMTH.structure);
  yield* addFrame(parts);
  yield;
  addGuides(parts);
  addFloor(parts);
  yield;
  yield* addBlanket(kit, parts);
  addHoseRoots(parts);
  addHarness(parts);
  yield;
  UNITS.forEach((unit, i) => addElectronicsBox(parts, unit, i));
  yield;
  stowed.forEach((place) => addStowageHolder(parts, place));
  const { front, railZ, postX } = BAY;
  gusset(parts, spot([postX + 0.62, 0.2, railZ - 0.13]), TONE.aluminium);
  gusset(parts, spot([postX + 0.72, 0.18, -railZ + 0.1]), TONE.aluminium);
  gusset(parts, spot([-postX - 0.1, 0.2, railZ - 0.13], 0, Math.PI), TONE.aluminium);
  tanCover(parts, spot([postX + 0.5, front + 0.012, railZ + 0.06], -QUARTER), 0.34, 0.22);
  tanCover(parts, spot([-1.5, front + 0.012, -railZ + 0.16], -QUARTER), 0.34, 0.26);
  handrail(parts, spot([-0.35, front + 0.01, railZ + 0.02]), 0.82, TONE.copper);
  handrail(parts, spot([0.72, front + 0.01, -railZ - 0.02]), 0.62, TONE.copper);
  handrail(parts, spot([-0.62, front + 0.01, -railZ - 0.02]), 0.62, TONE.gold);
  handrail(parts, spot([2.18, front, 0.2], 0, QUARTER), 0.6, TONE.gold);
  addSocket(parts, spot([-1.3, front, railZ]));
  addSocket(parts, spot([0.62, front, railZ + 0.01]));
  addFloodlight(parts, spot([-postX, front, -railZ - 0.42]));
  addFloodlight(parts, spot([postX + 0.02, front, railZ + 0.42], 0, Math.PI));
  nameplate(parts, spot([-0.75, front + 0.012, railZ - 0.02], -QUARTER), '6630', 0.1);
  nameplate(parts, spot([1.2, front + 0.012, railZ - 0.02], -QUARTER), '0510', 0.1);
  nameplate(parts, spot([0.2, front + 0.012, -railZ + 0.03], -QUARTER), 'P1-0427', 0.12);
  nameplate(parts, spot([-1.3, front + 0.012, railZ - 0.1 + 0.02], -QUARTER), 'WIF 05', 0.08);
  return buildBatch(kit, parts, 'bay-frame', skin);
}
