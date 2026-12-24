import { Group } from 'three';
import type { IUniform } from 'three';
import { seededRandom } from '@core/random';
import type { Random } from '@core/random';
import { toScene } from '../../model/frame';
import type { ScenePoint } from '../../model/frame';
import {
  BIG_RADIATOR,
  FOLDED_PACK,
  SIDES,
  SMALL_RADIATOR,
  TORN_PANEL,
  TRUSS,
  sideSign,
} from '../../model/layout';
import type { Side } from '../../model/layout';
import { LOOKS, finishMaterial } from '../finishes';
import { Bin, pose } from '../geometry/bin';
import type { Look } from '../geometry/bin';
import { tornPanel } from '../geometry/tornPanel';
import type { PartContext } from './context';
import { between, lattice, meshOfBin } from './fittings';

export interface Pack {
  readonly group: Group;
  readonly glow: IUniform<number>;
}

export interface RadiatorsPart {
  readonly packs: Readonly<Record<Side, Pack>>;
}

const PANEL_THICKNESS = 0.035;
const HINGE = 0.045;
const RIBS = 26;

interface Accordion {
  readonly length: number;
  readonly width: number;
  readonly panels: number;
  readonly zigzag: number;
  readonly look: Look;
  readonly torn?: number;
}

interface PanelBins {
  readonly paint: Bin;
  readonly frame: Bin;
}

function accordion(bins: PanelBins, random: Random, shape: Accordion): void {
  const { length, width, panels, zigzag, look } = shape;
  const pitch = length / panels;
  const rise = Math.tan(zigzag) * pitch;
  const edge = width / 2;
  const y = (i: number): number => (i % 2 === 0 ? 0 : rise);
  for (let i = 0; i < panels; i += 1) {
    const from: ScenePoint = [i * pitch, y(i), 0];
    const to: ScenePoint = [(i + 1) * pitch, y(i + 1), 0];
    const slope = Math.atan2(to[1] - from[1], pitch);
    const middle: ScenePoint = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, 0];
    const span = pitch / Math.cos(slope) - HINGE * 2;
    const place = pose(middle, [0, 0, slope]);
    const shade = between(random, 0.93, 1.02);
    const heat = (look.heat ?? 0) * (1 - (0.12 * i) / panels);
    const paint = { ...look, heat };
    if (i === shape.torn)
      tornPanel(bins.paint.at(place), bins.frame.at(place), paint, [span, PANEL_THICKNESS, width]);
    else
      bins.paint.at(place).box(paint, [0, 0, 0], [span, PANEL_THICKNESS, width], {
        shade,
        uv: [1 / span, 1 / width],
        turn: [0, 0, 0],
      });
    const frame = bins.frame.at(place);
    for (const side of [-1, 1])
      frame.box(LOOKS.darkMetal, [0, 0, side * edge], [span, 0.07, 0.05], { shade: 0.8 });
  }
  for (let i = 0; i <= panels; i += 1) {
    const at: ScenePoint = [i * pitch, y(i), 0];
    bins.frame.strut(LOOKS.black, [at[0], at[1], -edge], [at[0], at[1], edge], 0.03, { sides: 4 });
    for (const z of [-0.42, -0.16, 0.16, 0.42])
      bins.frame.box(LOOKS.darkMetal, [at[0], at[1], z * width], [0.16, 0.09, 0.1]);
  }
  for (const side of [-1, 1]) {
    const z = side * (edge + 0.07);
    for (let i = 0; i < panels; i += 1) {
      const a: ScenePoint = [i * pitch, rise - y(i) + (i % 2 === 0 ? 0.22 : -0.22), z];
      const b: ScenePoint = [(i + 1) * pitch, rise - y(i + 1) + (i % 2 === 0 ? -0.22 : 0.22), z];
      bins.frame.strut(LOOKS.bronze, a, b, 0.05, { sides: 4 });
      bins.frame.box(LOOKS.black, a, [0.12, 0.12, 0.08]);
    }
  }
}

function beam(bins: PanelBins, cloth: Bin, random: Random): void {
  const { perSide, width, gap, root } = BIG_RADIATOR;
  const half = (perSide * width + (perSide - 1) * gap) / 2;
  const { frame } = bins;
  for (const [y0, x0, y1, x1] of [
    [0.32, 0.25, 0.32, -0.45],
    [-0.32, 0.25, -0.32, -0.45],
    [0.32, 0.25, -0.32, 0.25],
    [0.32, -0.45, -0.32, -0.45],
  ] as const)
    lattice(
      frame,
      LOOKS.aluminium,
      [
        [x0, y0, -half],
        [x0, y0, half],
        [x1, y1, half],
        [x1, y1, -half],
      ],
      10,
      0.045,
    );
  frame.box(LOOKS.darkMetal, [-0.1, 0, 0], [0.4, 0.4, half * 2], { shade: 0.6 });
  for (let i = 0; i < perSide; i += 1) {
    const z = (i - (perSide - 1) / 2) * (width + gap);
    frame.box(LOOKS.sandBlanket, [-0.66, 0, z], [0.44, 0.1, width * 0.98], { shade: 0.8 });
    for (let k = 0; k < RIBS; k += 1)
      frame.box(
        LOOKS.sandBlanket,
        [-0.66, 0, z + ((k + 0.5) / RIBS - 0.5) * width * 0.96],
        [0.44, 0.18, 0.05],
        {
          shade: between(random, 0.75, 1),
        },
      );
  }
  for (let i = 0; i < perSide * 2; i += 1) {
    const z = -half + ((i + 0.5) * half) / perSide;
    cloth.box(LOOKS.warmWhite, [-0.5, 0.3, z], [0.55, 0.22, 0.95], {
      soft: 0.05,
      uv: [0.5, 0.5],
      uvOffset: [random(), random()],
      shade: between(random, 0.85, 1),
    });
    const curl: ScenePoint[] = [
      [0.1, 0.36, z - 0.5],
      [-0.2, 0.62, z - 0.3],
      [-0.6, 0.5, z],
      [-root, 0.12, z + 0.3],
    ];
    frame.cable(LOOKS.warmWhite, curl, 0.035, 5);
    frame.cable(
      LOOKS.warmWhite,
      curl.map(([x, y, w]) => [x, -y, w - 0.2] as const),
      0.035,
      5,
    );
  }
}

const PACK_GROUPS = { port: 'radiatorsB', starboard: 'radiatorsA' } as const;

function pack(context: PartContext, side: Side, random: Random): Pack {
  const glow: IUniform<number> = { value: 1 };
  const group = new Group();
  const [x, y] = toScene(BIG_RADIATOR.axis);
  group.position.set(x, y, sideSign(side) * BIG_RADIATOR.packY);
  const bins: PanelBins = { paint: new Bin(), frame: new Bin() };
  const cloth = new Bin();
  beam(bins, cloth, random);
  const pitch = BIG_RADIATOR.width + BIG_RADIATOR.gap;
  for (let i = 0; i < BIG_RADIATOR.perSide; i += 1) {
    const z = sideSign(side) * (i - 1) * pitch;
    const place = pose([-BIG_RADIATOR.root, 0, z], [0, Math.PI, 0]);
    const torn =
      side === TORN_PANEL.side && i === TORN_PANEL.radiator ? TORN_PANEL.panel : undefined;
    accordion({ paint: bins.paint.at(place), frame: bins.frame.at(place) }, random, {
      length: BIG_RADIATOR.length,
      width: BIG_RADIATOR.width,
      panels: BIG_RADIATOR.panels,
      zigzag: 0.075,
      look: LOOKS.radiatorWhite,
      torn,
    });
  }
  meshOfBin(
    context,
    bins.paint,
    finishMaterial(context, PACK_GROUPS[side], 'radiator', glow),
    `radiators-${side}`,
    group,
  );
  meshOfBin(
    context,
    bins.frame,
    finishMaterial(context, PACK_GROUPS[side], 'hardware', glow),
    `radiatorFrame-${side}`,
    group,
  );
  meshOfBin(
    context,
    cloth,
    finishMaterial(context, PACK_GROUPS[side], 'cloth'),
    `radiatorValves-${side}`,
    group,
  );
  return { group, glow };
}

function smallRadiators(context: PartContext, side: Side, outboard: Group, random: Random): void {
  const sign = sideSign(side);
  const bins: PanelBins = { paint: new Bin(), frame: new Bin() };
  for (const y of [SMALL_RADIATOR.innerY, SMALL_RADIATOR.outerY]) {
    const root: ScenePoint = [0, -SMALL_RADIATOR.root, sign * y];
    const place = pose(root, [0, 0, -Math.PI / 2]);
    accordion({ paint: bins.paint.at(place), frame: bins.frame.at(place) }, random, {
      length: SMALL_RADIATOR.length,
      width: SMALL_RADIATOR.width,
      panels: SMALL_RADIATOR.panels,
      zigzag: 0.17,
      look: LOOKS.smallRadiatorWhite,
    });
    for (const z of [-1.2, 1.2])
      bins.frame.strut(
        LOOKS.aluminium,
        [0, -2, sign * y + z],
        [0, -SMALL_RADIATOR.root, sign * y + z],
        0.1,
      );
  }
  if (side === 'port') foldedPacks(bins);
  meshOfBin(
    context,
    bins.paint,
    finishMaterial(context, 'smallRadiators', 'radiator'),
    `smallRadiators-${side}`,
    outboard,
  );
  meshOfBin(
    context,
    bins.frame,
    finishMaterial(context, 'smallRadiators', 'hardware'),
    `smallRadiatorFrame-${side}`,
    outboard,
  );
}

function foldedPacks({ paint, frame }: PanelBins): void {
  const [long, thick, wide] = FOLDED_PACK.size;
  const z = -(TRUSS.outerPower.from + 1.5);
  const cold = { ...LOOKS.smallRadiatorWhite, heat: 0.24 };
  const spots: readonly (readonly [ScenePoint, ScenePoint])[] = [
    [
      [-1.75, 0, z],
      [0, 0, Math.PI / 2],
    ],
    [
      [0, 1.75, z],
      [0, 0, 0],
    ],
  ];
  spots.forEach(([position, turn]) => {
    const place = pose(position, turn);
    for (let i = 0; i < 7; i += 1) {
      const y = (i / 6 - 0.5) * thick;
      paint.at(place).box(cold, [0, y, 0], [long, 0.045, wide], { uv: [1 / long, 1 / wide] });
    }
    for (const x of [-0.45, 0.45])
      frame.at(place).box(LOOKS.aluminium, [x * long, 0, 0], [0.08, thick * 1.2, wide * 1.05]);
  });
}

function rotaryJoint(context: PartContext, group: Group): void {
  const metal = new Bin();
  const cloth = new Bin();
  const [x, y] = toScene(BIG_RADIATOR.axis);
  for (const side of SIDES) {
    const z = sideSign(side) * BIG_RADIATOR.packY;
    cloth.box(LOOKS.warmWhite, [-1.5, y, z], [1.1, 1.3, 1.4], { soft: 0.12, uv: [0.5, 0.5] });
    metal.strut(LOOKS.machined, [x, y, z - 0.75], [x, y, z + 0.75], 0.62, {
      sides: 20,
      capped: true,
    });
    for (const dz of [-4.8, 4.8]) {
      metal.strut(LOOKS.aluminium, [-0.9, 1.4, z + dz], [x, y, z + dz], 0.08);
      metal.strut(LOOKS.aluminium, [-0.9, -1.2, z + dz], [x, y, z + dz], 0.08);
      metal.strut(LOOKS.machined, [x, y, z + dz - 0.15], [x, y, z + dz + 0.15], 0.3, {
        sides: 14,
        capped: true,
      });
    }
  }
  meshOfBin(context, metal, finishMaterial(context, 'joint', 'hardware'), 'radiatorJoints', group);
  meshOfBin(
    context,
    cloth,
    finishMaterial(context, 'joint', 'cloth'),
    'radiatorJointCovers',
    group,
  );
}

export function buildRadiators(
  context: PartContext,
  group: Group,
  outboard: Readonly<Record<Side, Group>>,
): RadiatorsPart {
  const random = seededRandom(98);
  rotaryJoint(context, group);
  const packs = {
    port: pack(context, 'port', random),
    starboard: pack(context, 'starboard', random),
  };
  for (const side of SIDES) {
    group.add(packs[side].group);
    smallRadiators(context, side, outboard[side], random);
  }
  return { packs };
}
