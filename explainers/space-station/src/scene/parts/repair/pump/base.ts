import type { Group } from 'three';
import type { Steps } from '@core/scene/pacing';
import { block } from '../../../geometry/repair/softBox';
import {
  circleHole,
  drum,
  outline,
  pipe,
  plate,
  rod,
  spot,
  turned,
} from '../../../geometry/repair/solids';
import type { Point3 } from '../../../geometry/repair/solids';
import { BOLTS, FLUID_PORTS, PLUG_PORTS, PORT_LEAN, PUMP } from '../dimensions';
import { at, bolt, boltRow, fluidPort, handrail, nameplate } from '../hardware';
import { buildBatch, createBatch } from '../looks';
import type { Parts, RepairKit, Skin } from '../looks';
import { TONE, WARMTH } from '../tones';

const { length: LONG, width: WIDE, base: BASE, panel: PANEL } = PUMP;
const RIBS = { along: 9, across: 6, height: 0.05, web: 0.007 } as const;
const SIDE_THICKNESS = 0.012;
const FACE = { width: 1.2, holes: 4 } as const;
const QUARTER = Math.PI / 2;
const IDENTITY = spot([0, 0, 0]);

function addPlate(parts: Parts): void {
  parts.add(
    'metal',
    block(LONG - 0.02, 0.012, WIDE - 0.02),
    TONE.aluminium,
    spot([0, BASE - 0.02, 0]),
  );
  const y = BASE - 0.026 - RIBS.height / 2;
  for (let i = 0; i <= RIBS.along; i += 1) {
    const x = -LONG / 2 + 0.03 + ((LONG - 0.06) * i) / RIBS.along;
    parts.add(
      'metal',
      block(RIBS.web, RIBS.height, WIDE - 0.05, 0.002),
      TONE.aluminium,
      spot([x, y, 0]),
    );
  }
  for (let i = 0; i <= RIBS.across; i += 1) {
    const z = -WIDE / 2 + 0.03 + ((WIDE - 0.06) * i) / RIBS.across;
    parts.add(
      'metal',
      block(LONG - 0.05, RIBS.height, RIBS.web, 0.002),
      TONE.aluminium,
      spot([0, y, z]),
    );
  }
}

function addSides(parts: Parts): void {
  const height = BASE - 0.012;
  const y = 0.008 + height / 2;
  [-1, 1].forEach((side) => {
    const z = side * (WIDE / 2 - SIDE_THICKNESS / 2);
    parts.add('metal', block(LONG, height, SIDE_THICKNESS), TONE.plate, spot([0, y, z]));
    parts.add(
      'metal',
      block(LONG, 0.008, 0.035),
      TONE.plate,
      spot([0, BASE - 0.004, z - side * 0.012]),
    );
    const face = spot([0, y, z + (side * SIDE_THICKNESS) / 2], side * QUARTER);
    boltRow(
      parts,
      face,
      [-LONG / 2 + 0.12, 0, side * -0.022],
      [LONG / 2 - 0.12, 0, side * -0.022],
      14,
      0.005,
    );
    [-0.44, 0.44].forEach((x) => {
      parts.add(
        'metal',
        block(0.72, 0.022, 0.03, 0.005),
        TONE.aluminium,
        spot([x, -0.012, z - side * 0.03]),
      );
      [-0.3, 0.3].forEach((offset) =>
        parts.add(
          'metal',
          block(0.03, 0.03, 0.024),
          TONE.aluminium,
          spot([x + offset, 0, z - side * 0.03]),
        ),
      );
    });
    const x = side * (LONG / 2 - SIDE_THICKNESS / 2);
    parts.add('metal', block(SIDE_THICKNESS, height, WIDE), TONE.plate, spot([x, y, 0]));
  });
  BOLTS.forEach(([x, , z]) => {
    parts.add(
      'metal',
      block(0.11, BASE + 0.03, 0.11, 0.006),
      TONE.plate,
      spot([x, BASE / 2 + 0.012, z]),
    );
    const place = spot([x, BASE + 0.027, z]);
    parts.add('metal', drum(0.03, 0.03, 24), TONE.steel, place);
    bolt(parts, at(place, [0, 0.03, 0]), 0.015);
  });
}

function addPanel(parts: Parts): void {
  const height = PANEL.top - BASE;
  const middle: Point3 = [PANEL.x, BASE + height / 2, 0];
  parts.add('metal', block(PANEL.thickness, height, FACE.width, 0.006), TONE.plate, spot(middle));
  const rim = PANEL.x + PANEL.thickness / 2;
  const web = outline([
    [-FACE.width / 2, 0],
    [FACE.width / 2, 0],
    [FACE.width / 2, height],
    [-FACE.width / 2, height],
  ]);
  for (let i = 0; i < FACE.holes; i += 1)
    web.holes.push(circleHole(-0.42 + i * 0.28, height * 0.52, 0.095));
  parts.add('metal', plate(web, 0.016), TONE.aluminium, spot([rim, BASE, 0], 0, QUARTER));
  [-0.58, -0.28, 0, 0.28, 0.58].forEach((z) =>
    parts.add(
      'metal',
      block(0.03, height, 0.012),
      TONE.aluminium,
      spot([rim + 0.02, BASE + height / 2, z]),
    ),
  );
  const top = spot([PANEL.x, PANEL.top, 0]);
  parts.add(
    'metal',
    block(PANEL.thickness + 0.03, 0.012, FACE.width + 0.02),
    TONE.steel,
    at(top, [0, 0.004, 0]),
  );
  [-1, 1].forEach((side) =>
    boltRow(parts, top, [side * 0.075, 0.01, -0.56], [side * 0.075, 0.01, 0.56], 12, 0.0045),
  );
  FLUID_PORTS.forEach(({ at: port, bore, name }) => {
    fluidPort(parts, spot([port[0], port[1] + 0.008, port[2]], 0, 0, PORT_LEAN), bore);
    nameplate(
      parts,
      spot([PANEL.x - 0.055, PANEL.top + 0.0125, port[2] + 0.085], -QUARTER, 0, QUARTER),
      name,
      0.05,
    );
  });
  PLUG_PORTS.forEach(([x, y, z], i) => {
    parts.add('metal', drum(0.028, 0.01, 20), TONE.aluminium, spot([x, y + 0.008, z]));
    parts.add('metal', drum(0.02, 0.022, 20), TONE.dark, spot([x, y + 0.008, z]));
    nameplate(
      parts,
      spot([x + 0.04 * (i % 2 ? -1 : 1), y + 0.0125, z + 0.012], -QUARTER, 0, QUARTER),
      `J${i + 1}` as 'J1',
      0.034,
    );
  });
}

function addGrappleBar(parts: Parts): void {
  const root = spot([-LONG / 2, BASE * 0.55, 0.12], 0, 0, QUARTER);
  parts.add('metal', block(0.09, 0.02, 0.12, 0.004), TONE.dark, root);
  parts.add('metal', drum(0.026, 0.07, 20), TONE.steel, root);
  parts.add(
    'metal',
    turned(
      [
        [0.06, 0.02],
        [0.075, 0.036],
        [0.1, 0.036],
        [0.115, 0.02],
      ],
      22,
    ),
    TONE.dark,
    root,
  );
  parts.add('metal', rod([0, 0.1, 0], [0, 0.17, 0], 0.012), TONE.steel, root);
  parts.add('metal', block(0.03, 0.022, 0.18, 0.006), TONE.steel, at(root, [0, 0.175, 0]));
  parts.add(
    'metal',
    pipe(
      [
        [0, 0.1, 0.03],
        [0.02, 0.13, 0.05],
        [0.05, 0.13, 0.052],
      ],
      0.006,
    ),
    TONE.gold,
    root,
  );
}

export function* createBase(kit: RepairKit, skin: Skin): Steps<Group> {
  const parts = createBatch().warm(WARMTH.cover);
  addPlate(parts);
  yield;
  addSides(parts);
  yield;
  addPanel(parts);
  yield;
  addGrappleBar(parts);
  [-1, 1].forEach((side) =>
    handrail(parts, spot([0, BASE * 0.55, (side * WIDE) / 2], side * QUARTER), 1.1),
  );
  handrail(parts, spot([-LONG / 2, BASE * 0.55, -0.3], 0, QUARTER, QUARTER), 0.42);
  nameplate(parts, at(IDENTITY, [0.62, BASE * 0.55, WIDE / 2 + 0.003]), '0510', 0.09);
  return buildBatch(kit, parts, 'pump-base', skin);
}
