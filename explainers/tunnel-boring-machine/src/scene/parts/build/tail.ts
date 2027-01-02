import { Group, MeshBasicMaterial, Object3D, Vector4 } from 'three';
import type { MeshStandardMaterial } from 'three';
import { FULL_TURN } from '@core/math';
import { registered, meshOf } from '@core/scene/meshes';
import { chainShaderPatch } from '@core/scene/shaderPatch';
import { CUT_RADIUS_M } from '../../../model/constants';
import { travelAt } from '../../../model/timeline';
import { THEME } from '../../../theme';
import { FINISH } from '../../finishes';
import { materialOf, merged } from '../context';
import type { PartContext } from '../context';
import { KEPT, REMOVED, rgb, sweep, v2 } from './geometry';
import type { Rgb, Window } from './geometry';
import { R_OUT } from './segments';
import { lit } from './shading';
import { SKIN_IN, TAIL_END, band, decal, lineFlow, skinFace } from './tailFace';
import type { Rz } from './tailFace';
import { groutTexture, lineTexture } from './textures';

const RIM = R_OUT + 0.005;
const CUT_R = CUT_RADIUS_M;
const ROWS = [-14.15, -14.7, -15.25];
const PLATE_Z = -15.62;
const GROUT_BACK = -128;
const PLATE_BACK = { root: PLATE_Z + 0.04, tip: PLATE_Z - 0.14 } as const;
const BEHIND = [0.9, 1.3, 1.8, 2.5, 3.5, 6, 12, 30] as const;
const FRESH = { from: 0.2, to: 2.2 } as const;
const GROUT_PERIOD = 4;
const CAP_U = 0.35;
const BRISTLES = 11;
const DECAL = { line: 0.0042, edge: 0.007, inset: 0.004 } as const;
const BRUSH = { frontR: 7.545, backR: 7.545, root: 0.26, frontTip: 0.3, backTip: 0.42 } as const;
const STEEL = rgb('#5b636b');
const TIPS = rgb('#727a82');
const CLAMP = rgb('#4a5057');
const PLATE = rgb('#7d8892');
const WIRE = rgb('#33393f');
const EDGE = rgb('#f4f5f6');
const GREASE = rgb(THEME.grease);
const GROUT_SET = rgb(THEME.grout);
const GROUT_FRESH = rgb(THEME.groutFresh);
const SEAL_LOOK = [0.7, 0.3, 40, 0.05] as const;
const GROUT_LOOK = [0.7, 0.3, 60, 0.18] as const;
const SEAL_GLOSS = '(1.+4.*smoothstep(.03,.06,vColor.r-vColor.b))';
const WET_GLOSS = 'smoothstep(.2,.08,vColor.g)';
const WET_ROUGHNESS = 0.3;
const FLOW_COLOR = '#d9e6ee';
export const TAIL_LAMPS = {
  value: [new Vector4(3.4, 6.6, -14.8, 4.5), new Vector4(2.6, 5.4, -17.6, 4.5)],
};
const FLOW_SPEED = 0.35;
const LINE_SPEED = 0.8;
const LABEL_X = 0.02;
const GROUT_LABEL = { behind: 0.3, r: 7.55 } as const;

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

function bristles() {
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
        [SKIN_IN, PLATE_BACK.root],
        [RIM, PLATE_BACK.tip],
        [RIM, PLATE_Z - 0.08],
      ],
      () => PLATE,
    ),
    ...ROWS.slice(1).map((back, i) =>
      part(
        [
          [SKIN_IN - 0.002, ROWS[i] - BRUSH.root - 0.01],
          [RIM - 0.001, ROWS[i] - BRUSH.backTip - 0.01],
          [RIM - 0.001, back - BRUSH.frontTip + 0.01],
          [BRUSH.frontR, back + 0.01],
          [SKIN_IN - 0.002, back + 0.01],
        ],
        () => GREASE,
      ),
    ),
  ]);
}

function mix(a: Rgb, b: Rgb, t: number): Rgb {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function freshness(z: number): number {
  const behind = TAIL_END - z;
  const t = Math.min(1, Math.max(0, (behind - FRESH.from) / (FRESH.to - FRESH.from)));
  return 1 - t * t * (3 - 2 * t);
}

function groutPiece(outline: readonly Rz[], window: Window, steps: number) {
  return sweep(v2(outline), window, {
    steps,
    shade: (_r, z) => mix(GROUT_SET, GROUT_FRESH, freshness(z)),
    uv: (phi, r, z, nr) => [nr === 0 ? CAP_U + r - R_OUT : phi / FULL_TURN, z / GROUT_PERIOD],
  });
}

function grout(window: Window, steps: number) {
  const zs = [...BEHIND.map((m) => TAIL_END - m), GROUT_BACK];
  const head: Rz[] = [
    [R_OUT, PLATE_BACK.tip],
    [SKIN_IN, PLATE_BACK.root],
    [SKIN_IN, TAIL_END],
    [CUT_R, TAIL_END],
    [CUT_R, zs[0]],
    [R_OUT, zs[0]],
  ];
  const pieces = zs.slice(1).map((z, i) => band(R_OUT, CUT_R, zs[i], z));
  return merged([head, ...pieces].map((outline) => groutPiece(outline, window, steps)));
}

function wet(material: MeshStandardMaterial): MeshStandardMaterial {
  return chainShaderPatch(material, 'grout-wet', (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <roughnessmap_fragment>',
      `#include <roughnessmap_fragment>\nroughnessFactor*=mix(1.,${WET_ROUGHNESS},${WET_GLOSS});`,
    );
  });
}

function anchorAt(z: number, r: number): Object3D {
  const anchor = new Object3D();
  anchor.position.set(LABEL_X, r, z);
  return anchor;
}

export function buildTail(context: PartContext) {
  const texture = context.tracker.track(groutTexture());
  const lineMap = context.tracker.track(lineTexture());
  const sealMaterial = lit(
    materialOf(context, 'tailSeal', {
      ...FINISH.grease,
      color: '#ffffff',
      vertexColors: true,
      metalness: 0.25,
      roughness: 0.4,
    }),
    'seal',
    { lamps: TAIL_LAMPS, look: SEAL_LOOK, gloss: SEAL_GLOSS },
  );
  const groutMaterial = wet(
    lit(
      materialOf(context, 'grout', {
        ...FINISH.grout,
        color: '#ffffff',
        vertexColors: true,
        map: texture,
      }),
      'grout',
      { lamps: TAIL_LAMPS, look: GROUT_LOOK, gloss: WET_GLOSS },
    ),
  );
  const flowMaterial = registered(
    context,
    'grout',
    new MeshBasicMaterial({ map: lineMap, color: FLOW_COLOR }),
  );
  const flow = meshOf(context, lineFlow(), flowMaterial);
  const removed = [meshOf(context, seal(REMOVED, 24), sealMaterial)];
  removed.push(meshOf(context, grout(REMOVED, 20), groutMaterial));
  const sealAnchor = anchorAt((ROWS[1] + ROWS[2]) / 2 - 0.1, (SKIN_IN + R_OUT) / 2);
  const groutAnchor = anchorAt(TAIL_END - GROUT_LABEL.behind, GROUT_LABEL.r);
  const root = new Group();
  root.name = 'tailSeal';
  root.add(
    meshOf(context, merged([seal(KEPT, 40), bristles(), skinFace()]), sealMaterial),
    meshOf(context, grout(KEPT, 40), groutMaterial),
    flow,
    ...removed,
    sealAnchor,
    groutAnchor,
  );
  return {
    root,
    seal: sealAnchor,
    grout: groutAnchor,
    setState(cutNone: boolean, flowOn: boolean, phase: number) {
      removed.forEach((mesh) => (mesh.visible = cutNone));
      flow.visible = flowOn && !cutNone;
      const pumped = flowOn ? phase * FLOW_SPEED : 0;
      texture.offset.y = (travelAt(phase) / GROUT_PERIOD + pumped) % 1;
      lineMap.offset.y = (phase * LINE_SPEED) % 1;
    },
  };
}
