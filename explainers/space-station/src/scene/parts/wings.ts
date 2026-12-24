import { Group, Mesh } from 'three';
import type { BufferGeometry, Material } from 'three';
import { seededRandom } from '@core/random';
import type { ScenePoint } from '../../model/frame';
import { ROLL_OUT, SIDES, WING, sideSign } from '../../model/layout';
import type { Side } from '../../model/layout';
import { LOOKS, finishMaterial } from '../finishes';
import type { FinishKind } from '../finishes';
import { Bin, pose } from '../geometry/bin';
import type { Look } from '../geometry/bin';
import { sheetRows } from '../geometry/sheetRows';
import type { PartContext, SceneGroup } from './context';
import { between, lattice } from './fittings';
import { CELL_ROWS } from './skins';

export interface Wing {
  readonly side: Side;
  readonly pivot: Group;
  readonly sense: 1 | -1;
}

export interface WingsPart {
  readonly wings: readonly Wing[];
}

const BLANKET = {
  start: WING.rootOffset + 0.35,
  end: WING.rootOffset + WING.length - 0.3,
  centre: WING.width / 2 - WING.blanketWidth / 2,
} as const;
const MAST = { half: 0.42, bays: 30, strut: 0.022 } as const;
const LOOP = { length: 0.2, reach: 0.11, step: 0.39 } as const;
const END_STRIPS = 9;
const ROLL_ROWS = 48;
const ROLL_STRIP = { inner: 0.08, outer: 2.78 } as const;

function blankets(bin: Bin, look: Look, facing: 1 | -1): void {
  for (const side of [-1, 1]) {
    const geometry = sheetRows({
      from: BLANKET.start,
      to: BLANKET.end,
      rows: WING.rows,
      left: side * BLANKET.centre - WING.blanketWidth / 2,
      right: side * BLANKET.centre + WING.blanketWidth / 2,
      facing,
      fold: 0.03,
      wander: 0.01,
      repeat: WING.rows / CELL_ROWS,
      seed: side + 7,
    });
    bin.add(geometry, look);
    geometry.dispose();
  }
}

function edgeLoops(bin: Bin): void {
  const random = seededRandom(33);
  for (const side of [-1, 1]) {
    for (const edge of [-1, 1]) {
      const z = side * BLANKET.centre + (edge * WING.blanketWidth) / 2;
      bin.box(
        LOOKS.orangeEdge,
        [(BLANKET.start + BLANKET.end) / 2, 0, z + edge * 0.02],
        [BLANKET.end - BLANKET.start, 0.012, 0.05],
      );
      for (let x = BLANKET.start + LOOP.step / 2; x < BLANKET.end; x += LOOP.step)
        bin.box(
          LOOKS.orangeEdge,
          [x, 0, z + edge * (0.02 + LOOP.reach / 2)],
          [LOOP.length * between(random, 0.6, 1.2), 0.012, LOOP.reach * between(random, 0.6, 1.1)],
          { shade: between(random, 0.45, 1.05) },
        );
    }
    for (const x of [BLANKET.start + 0.16, BLANKET.end - 0.16])
      for (let k = 0; k < END_STRIPS; k += 1) {
        const wide = WING.blanketWidth / END_STRIPS;
        const z = side * BLANKET.centre + (k - (END_STRIPS - 1) / 2) * wide;
        bin.box(LOOKS.orangeEdge, [x, 0, z], [0.27, 0.05, wide * 0.96], {
          shade: between(random, 0.6, 1.1),
        });
      }
  }
}

function mast(bin: Bin): void {
  const { half, bays, strut } = MAST;
  const from = WING.rootOffset;
  const to = WING.rootOffset + WING.length;
  const corners = [
    [half, half],
    [-half, half],
    [-half, -half],
    [half, -half],
  ] as const;
  corners.forEach(([y, z], i) => {
    const [ny, nz] = corners[(i + 1) % corners.length];
    lattice(
      bin,
      LOOKS.darkMetal,
      [
        [from, y, z],
        [to, y, z],
        [to, ny, nz],
        [from, ny, nz],
      ],
      bays,
      strut,
    );
  });
}

function rootAndTip(bin: Bin): void {
  const root = WING.rootOffset;
  const tip = root + WING.length;
  bin.strut(LOOKS.aluminium, [0, 0, 0], [0.7, 0, 0], 0.62, { sides: 20, capped: true });
  bin.strut(LOOKS.warmWhite, [0.6, 0, 0], [root + 0.35, 0, 0], 0.55, { sides: 20, capped: true });
  for (const x of [0.95, 1.6, 2.2])
    bin.strut(LOOKS.aluminium, [x, 0, 0], [x + 0.07, 0, 0], 0.59, { sides: 20, capped: true });
  bin.strut(LOOKS.darkMetal, [tip - 0.1, 0, 0], [tip + 0.18, 0, 0], 0.5, {
    sides: 18,
    capped: true,
  });
  for (const side of [-1, 1]) {
    const z = side * BLANKET.centre;
    bin.box(LOOKS.greyPaint, [root + 0.1, 0.02, z], [0.42, 0.42, WING.blanketWidth + 0.1]);
    bin.box(LOOKS.machined, [root + 0.1, 0.28, z], [0.3, 0.08, WING.blanketWidth]);
    bin.box(LOOKS.greyPaint, [tip - 0.08, 0, z], [0.2, 0.3, WING.blanketWidth + 0.1]);
    for (let k = -4; k <= 4; k += 1) {
      const at = z + (k * WING.blanketWidth) / 9;
      bin.box(LOOKS.darkMetal, [root + 0.12, 0.24, at], [0.44, 0.1, 0.08]);
      bin.box(LOOKS.darkMetal, [tip - 0.08, 0.16, at], [0.24, 0.06, 0.08]);
    }
    bin.strut(LOOKS.aluminium, [root - 0.25, 0, side * 0.5], [root + 0.1, 0, z - side * 1.6], 0.07);
    bin.strut(LOOKS.aluminium, [tip + 0.02, 0, side * 0.4], [tip - 0.08, 0, z - side * 2], 0.06);
  }
}

function rollOutFrame(bin: Bin): void {
  const { length, width } = ROLL_OUT;
  const edge = width / 2;
  for (const side of [-1, 1]) {
    bin.strut(
      LOOKS.paleBoom,
      [0, 0, side * (edge - 0.08)],
      [length, 0, side * (edge - 0.08)],
      0.075,
      { sides: 8 },
    );
    bin.box(LOOKS.greyPaint, [0, 0, side * (edge - 0.08)], [0.34, 0.3, 0.3]);
    bin.strut(
      LOOKS.aluminium,
      [0, -0.05, side * (edge - 0.3)],
      [-0.5, -ROLL_OUT.standOff, side * 0.5],
      0.06,
    );
    bin.strut(
      LOOKS.aluminium,
      [0.1, -0.05, side * 0.6],
      [-0.3, -ROLL_OUT.standOff, side * 0.35],
      0.06,
    );
  }
  bin.box(LOOKS.warmWhite, [length / 2, 0.02, 0], [length - 0.2, 0.012, 0.09]);
  bin.strut(LOOKS.machined, [0, 0, -edge], [0, 0, edge], 0.13, { sides: 10, capped: true });
  bin.strut(LOOKS.goldBar, [length, 0, -edge], [length, 0, edge], 0.15, {
    sides: 12,
    capped: true,
  });
  for (let z = -edge + 0.3; z < edge; z += 0.24)
    bin.strut(LOOKS.goldBar, [length, 0, z], [length, 0, z + 0.05], 0.185, {
      sides: 12,
      capped: true,
      shade: 0.7,
    });
}

function rollOutSheet(bin: Bin, look: Look, facing: 1 | -1): void {
  for (const side of [-1, 1]) {
    const near = side * ROLL_STRIP.inner;
    const far = side * ROLL_STRIP.outer;
    const geometry = sheetRows({
      from: 0.15,
      to: ROLL_OUT.length - 0.1,
      rows: ROLL_ROWS,
      left: Math.min(near, far),
      right: Math.max(near, far),
      facing,
      fold: 0.004,
      wander: 0.008,
      repeat: ROLL_ROWS / CELL_ROWS,
      seed: side + 21,
    });
    bin.add(geometry, look);
    geometry.dispose();
  }
}

interface WingLayer {
  readonly geometry: BufferGeometry;
  readonly material: Material;
  readonly name: string;
}

function layer(
  context: PartContext,
  group: SceneGroup,
  kind: FinishKind,
  name: string,
  fill: (bin: Bin) => void,
): WingLayer {
  const bin = new Bin();
  fill(bin);
  return {
    geometry: context.tracker.track(bin.build()),
    material: finishMaterial(context, group, kind),
    name,
  };
}

function wingLayers(context: PartContext): readonly WingLayer[] {
  const foot: ScenePoint = [WING.rootOffset + ROLL_OUT.rootOffset, ROLL_OUT.standOff, 0];
  const lifted = pose(foot, [0, 0, ROLL_OUT.tilt]);
  return [
    layer(context, 'solarWings', 'wingFront', 'wingFront', (bin) => blankets(bin, LOOKS.cells, 1)),
    layer(context, 'solarWings', 'wingBack', 'wingBack', (bin) => {
      blankets(bin, LOOKS.copperBack, -1);
      rollOutSheet(bin.at(lifted), LOOKS.rollOutBack, -1);
    }),
    layer(context, 'solarWings', 'hardware', 'wingFrame', (bin) => {
      edgeLoops(bin);
      mast(bin);
      rootAndTip(bin);
    }),
    layer(context, 'rollOutArrays', 'rollOut', 'rollOut', (bin) =>
      rollOutSheet(bin.at(lifted), LOOKS.rollOutCells, 1),
    ),
    layer(context, 'rollOutArrays', 'hardware', 'rollOutFrame', (bin) =>
      rollOutFrame(bin.at(lifted)),
    ),
  ];
}

export function buildWings(
  context: PartContext,
  outboard: Readonly<Record<Side, Group>>,
): WingsPart {
  const layers = wingLayers(context);
  const wings: Wing[] = [];
  for (const side of SIDES) {
    for (const y of [WING.innerY, WING.outerY]) {
      for (const sense of [1, -1] as const) {
        const place = new Group();
        place.position.set(0, 0, sideSign(side) * y);
        place.rotation.y = sense > 0 ? 0 : Math.PI;
        const pivot = new Group();
        layers.forEach(({ geometry, material, name }) => {
          const mesh = new Mesh(geometry, material);
          mesh.name = name;
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          pivot.add(mesh);
        });
        place.add(pivot);
        outboard[side].add(place);
        wings.push({ side, pivot, sense });
      }
    }
  }
  return { wings };
}
