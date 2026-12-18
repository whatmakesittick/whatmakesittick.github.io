import { Group, Object3D, Vector4 } from 'three';
import { SHIELD, TAIL_SEAL } from '../../../model/layout';
import { THEME } from '../../../theme';
import { FINISH } from '../../finishes';
import { materialOf, meshOf, merged } from '../context';
import type { PartContext } from '../context';
import { KEPT, REMOVED, TAU, rgb, sweep, v2 } from './geometry';
import type { Rgb, Window } from './geometry';
import { R_OUT } from './segments';
import { lit } from './shading';
import { groutTexture } from './textures';

const SKIN_IN = SHIELD.outerDiameter / 2 - SHIELD.thickness;
const RIM = R_OUT + 0.005;
const CUT_R = 7.7;
const TAIL_END = SHIELD.sections.tail[1];
const ROWS = [-14.15, -14.7, -15.25];
const PLATE_Z = -15.62;
const GROUT_BACK = -128;
const STEEL = rgb('#b4b9bd');
const TIPS = rgb('#dfe2e4');
const CLAMP = rgb('#4a5158');
const PLATE = rgb('#6f7a84');
const GREASE = rgb(THEME.grease, 0.75);
const FRESH = rgb('#ffffff', 0.78);
export const TAIL_LAMPS = {
  value: [new Vector4(3.4, 6.6, -14.8, 4.5), new Vector4(2.6, 5.4, -17.6, 4.5)],
};
const FLOW_SPEED = 0.35;

function seal(window: Window, steps: number) {
  const part = (points: [number, number][], shade: (r: number) => Rgb) =>
    sweep(v2(points), window, { steps, shade });
  return merged([
    ...ROWS.map((z) =>
      part(
        [
          [SKIN_IN, z],
          [7.49, z],
          [RIM, z - 0.3],
          [RIM, z - 0.42],
          [7.5, z - 0.26],
          [SKIN_IN, z - 0.26],
        ],
        (r) => (r < 7.46 ? TIPS : r > SKIN_IN - 0.02 ? CLAMP : STEEL),
      ),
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
  return sweep(
    v2([
      [R_OUT, TAIL_END],
      [CUT_R, TAIL_END],
      [CUT_R, GROUT_BACK],
      [R_OUT, GROUT_BACK],
    ]),
    window,
    {
      steps,
      shade: (_r, z) => (z > TAIL_END - 4 ? FRESH : [1, 1, 1]),
      uv: (phi, _r, z) => [phi / TAU, z / 4],
    },
  );
}

export function buildTail(context: PartContext) {
  const texture = context.tracker.track(groutTexture([30, 90, 150, 210, 270, 330]));
  const sealMaterial = lit(
    materialOf(context, 'tailSeal', {
      ...FINISH.grease,
      color: '#ffffff',
      vertexColors: true,
      metalness: 0.25,
      roughness: 0.4,
    }),
    'seal',
    { lamps: TAIL_LAMPS, look: [0.9, 0.3, 28, 1.1] },
  );
  const groutMaterial = lit(
    materialOf(context, 'grout', { ...FINISH.grout, vertexColors: true, map: texture }),
    'grout',
    { lamps: TAIL_LAMPS, look: [0.6, 0.3, 8, 0] },
  );
  const removed = [meshOf(context, seal(REMOVED, 24), sealMaterial)];
  removed.push(meshOf(context, grout(REMOVED, 20), groutMaterial));
  const sealAnchor = new Object3D();
  sealAnchor.position.set(-0.4, 7.5, (TAIL_SEAL.z[0] + TAIL_SEAL.z[1]) / 2);
  const groutAnchor = new Object3D();
  groutAnchor.position.set(-0.4, 7.56, TAIL_END - 1.2);
  const root = new Group();
  root.name = 'tailSeal';
  root.add(
    meshOf(context, seal(KEPT, 40), sealMaterial),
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
      texture.offset.y = flow ? (phase * FLOW_SPEED) % 1 : 0;
    },
  };
}
