import { BufferGeometry, Float32BufferAttribute, Group, Object3D, Vector4 } from 'three';
import { SHIELD, TAIL_SEAL } from '../../../model/layout';
import { travelAt } from '../../../model/timeline';
import { THEME } from '../../../theme';
import { FINISH } from '../../finishes';
import { materialOf, meshOf, merged } from '../context';
import type { PartContext } from '../context';
import { KEPT, REMOVED, TAU, rgb, sweep, v2 } from './geometry';
import type { Rgb, Window } from './geometry';
import { R_OUT } from './segments';
import { lit } from './shading';
import { groutTexture } from './textures';

type Rz = readonly [r: number, z: number];

const SKIN_IN = SHIELD.outerDiameter / 2 - SHIELD.thickness;
const RIM = R_OUT + 0.005;
const CUT_R = 7.7;
const TAIL_END = SHIELD.sections.tail[1];
const ROWS = [-14.15, -14.7, -15.25];
const PLATE_Z = -15.62;
const GROUT_BACK = -128;
const FRESH_M = 0.9;
const GROUT_PERIOD = 4;
const GROUT_LABEL_M = 0.45;
const GROUT_POINTS = [30, 90, 150, 210, 270, 330];
const BRISTLES = 7;
const DECAL = { x: 0.004, line: 0.0035, edge: 0.007, inset: 0.004 } as const;
const BRUSH = { frontR: 7.49, backR: 7.5, root: 0.26, frontTip: 0.3, backTip: 0.42 } as const;
const STEEL = rgb('#b4b9bd');
const TIPS = rgb('#dfe2e4');
const CLAMP = rgb('#4a5158');
const PLATE = rgb('#6f7a84');
const WIRE = rgb('#4f565d');
const EDGE = rgb('#f4f5f6');
const GREASE = rgb(THEME.grease, 1.15);
const GROUT_SET = rgb('#a9b5bd');
const GROUT_FRESH = rgb('#6f7f8c');
const SEAL_LOOK = [0.9, 0.3, 28, 0.3] as const;
const GROUT_LOOK = [0.6, 0.3, 18, 0.12] as const;
const WET_GLOSS = 'smoothstep(.7,.45,vColor.g)';
export const TAIL_LAMPS = {
  value: [new Vector4(3.4, 6.6, -14.8, 4.5), new Vector4(2.6, 5.4, -17.6, 4.5)],
};
const FLOW_SPEED = 0.35;

const lerp = (a: Rz, b: Rz, t: number): Rz => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

function strip(a: Rz, b: Rz, half: number): Rz[] {
  const [dr, dz] = [b[0] - a[0], b[1] - a[1]];
  const length = Math.hypot(dr, dz);
  const [nr, nz] = [(-dz / length) * half, (dr / length) * half];
  return [
    [a[0] + nr, a[1] + nz],
    [b[0] + nr, b[1] + nz],
    [b[0] - nr, b[1] - nz],
    [a[0] - nr, a[1] - nz],
  ];
}

function decal(quads: readonly (readonly Rz[])[], colour: Rgb): BufferGeometry {
  const position: number[] = [];
  quads.forEach((quad) => {
    const [a, b, c] = quad;
    const turn = (b[1] - a[1]) * (c[0] - a[0]) - (c[1] - a[1]) * (b[0] - a[0]);
    const order = turn < 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
    order.forEach((i) => position.push(DECAL.x, quad[i][0], quad[i][1]));
  });
  const count = position.length / 3;
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(repeat([1, 0, 0], count), 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(repeat([0, 0], count), 2));
  geometry.setAttribute('color', new Float32BufferAttribute(repeat(colour, count), 3));
  return geometry;
}

function repeat(values: readonly number[], count: number): number[] {
  return Array.from({ length: count }, () => values).flat();
}

function brushEdges(z: number, tip = RIM): readonly [front: Rz[], back: Rz[]] {
  return [
    [
      [BRUSH.frontR, z],
      [tip, z - BRUSH.frontTip],
    ],
    [
      [BRUSH.backR, z - BRUSH.root],
      [tip, z - BRUSH.backTip],
    ],
  ];
}

function bristles(): BufferGeometry {
  const wires: Rz[][] = [];
  const edges: Rz[][] = [];
  ROWS.forEach((z) => {
    const [front, back] = brushEdges(z, RIM + DECAL.inset);
    for (let k = 1; k <= BRISTLES; k += 1) {
      const t = k / (BRISTLES + 1);
      wires.push(strip(lerp(front[0], back[0], t), lerp(front[1], back[1], t), DECAL.line));
    }
    edges.push(strip(front[0], front[1], DECAL.edge));
  });
  return merged([decal(wires, WIRE), decal(edges, EDGE)]);
}

function brushProfile(z: number): Rz[] {
  const [front, back] = brushEdges(z);
  return [[SKIN_IN, z], ...front, ...[...back].reverse(), [SKIN_IN, z - BRUSH.root]];
}

function seal(window: Window, steps: number) {
  const part = (points: readonly Rz[], shade: (r: number) => Rgb) =>
    sweep(v2(points), window, { steps, shade });
  return merged([
    ...ROWS.map((z) =>
      part(brushProfile(z), (r) => (r < 7.46 ? TIPS : r > SKIN_IN - 0.02 ? CLAMP : STEEL)),
    ),
    part(
      [
        [SKIN_IN, PLATE_Z + 0.1],
        [SKIN_IN, PLATE_Z + 0.04],
        [RIM, PLATE_Z - 0.14],
        [RIM, PLATE_Z - 0.08],
      ],
      () => PLATE,
    ),
    ...ROWS.slice(1).map((back, i) =>
      part(
        [
          [SKIN_IN - 0.002, ROWS[i] - 0.27],
          [RIM - 0.001, ROWS[i] - 0.43],
          [RIM - 0.001, back + 0.01],
          [SKIN_IN - 0.002, back + 0.01],
        ],
        () => GREASE,
      ),
    ),
  ]);
}

function grout(window: Window, steps: number) {
  const fresh = TAIL_END - FRESH_M;
  return sweep(
    v2([
      [R_OUT, TAIL_END],
      [CUT_R, TAIL_END],
      [CUT_R, fresh],
      [CUT_R, GROUT_BACK],
      [R_OUT, GROUT_BACK],
      [R_OUT, fresh],
    ]),
    window,
    {
      steps,
      shade: (_r, z) => (z > TAIL_END - 0.01 ? GROUT_FRESH : GROUT_SET),
      uv: (phi, _r, z) => [phi / TAU, z / GROUT_PERIOD],
    },
  );
}

export function buildTail(context: PartContext) {
  const texture = context.tracker.track(groutTexture(GROUT_POINTS));
  const sealMaterial = lit(
    materialOf(context, 'tailSeal', {
      ...FINISH.grease,
      color: '#ffffff',
      vertexColors: true,
      metalness: 0.25,
      roughness: 0.4,
    }),
    'seal',
    { lamps: TAIL_LAMPS, look: SEAL_LOOK },
  );
  const groutMaterial = lit(
    materialOf(context, 'grout', {
      ...FINISH.grout,
      color: '#ffffff',
      vertexColors: true,
      map: texture,
    }),
    'grout',
    { lamps: TAIL_LAMPS, look: GROUT_LOOK, gloss: WET_GLOSS },
  );
  const removed = [meshOf(context, seal(REMOVED, 24), sealMaterial)];
  removed.push(meshOf(context, grout(REMOVED, 20), groutMaterial));
  const sealAnchor = new Object3D();
  sealAnchor.position.set(-0.4, 7.5, (TAIL_SEAL.z[0] + TAIL_SEAL.z[1]) / 2);
  const groutAnchor = new Object3D();
  groutAnchor.position.set(-0.4, 7.56, TAIL_END - GROUT_LABEL_M);
  const root = new Group();
  root.name = 'tailSeal';
  root.add(
    meshOf(context, merged([seal(KEPT, 40), bristles()]), sealMaterial),
    meshOf(context, grout(KEPT, 40), groutMaterial),
    ...removed,
    sealAnchor,
    groutAnchor,
  );
  return {
    root,
    seal: sealAnchor,
    grout: groutAnchor,
    setState(cutNone: boolean, flow: boolean, phase: number) {
      removed.forEach((mesh) => (mesh.visible = cutNone));
      const pumped = flow ? phase * FLOW_SPEED : 0;
      texture.offset.y = (travelAt(phase) / GROUT_PERIOD + pumped) % 1;
    },
  };
}
