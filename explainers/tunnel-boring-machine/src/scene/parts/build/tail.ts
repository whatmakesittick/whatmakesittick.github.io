import { CanvasTexture, Group, Object3D, RepeatWrapping, SRGBColorSpace, Vector4 } from 'three';
import type { BufferGeometry, Mesh } from 'three';
import { SHIELD, TAIL_SEAL } from '../../../model/layout';
import { THEME } from '../../../theme';
import { FINISH } from '../../finishes';
import { materialOf, meshOf, merged } from '../context';
import type { PartContext } from '../context';
import { KEPT, REMOVED, TAU, hash, rgb, sweep, v2 } from './geometry';
import type { Window } from './geometry';
import { R_OUT } from './segments';
import { lampLit } from './shading';
import type { LampLook } from './shading';

const SKIN_IN = SHIELD.outerDiameter / 2 - SHIELD.thickness;
const CUT_R = 7.7;
const TAIL_END = SHIELD.sections.tail[1];
const ROWS = [-14.15, -14.7, -15.25];
const PLATE_Z = -15.62;
const GROUT_BACK = -128;
const GROUT_POINT_DEG = [30, 90, 150, 210, 270, 330];
const STEEL = rgb('#b4b9bd');
const TIPS = rgb('#dfe2e4');
const GREASE = rgb(THEME.grease, 0.75);
const PLATE = rgb('#6f7a84');
const CLAMP = rgb('#4a5158');
export const TAIL_LAMPS = {
  uLamps: { value: [new Vector4(3.4, 6.6, -14.8, 4.5), new Vector4(2.6, 5.4, -17.6, 4.5)] },
};
const SEAL_LOOK: LampLook = { gain: 0.9, wrap: 0.3, shine: 28, spec: 1.1 };
const GROUT_LOOK: LampLook = { gain: 0.6, wrap: 0.3, shine: 8, spec: 0 };
const FLOW_SPEED = 0.35;

function sealParts(window: Window, steps: number): BufferGeometry {
  const shade = (r: number) => (r < 7.46 ? TIPS : r > SKIN_IN - 0.02 ? CLAMP : STEEL);
  const parts = ROWS.map((z) =>
    sweep(
      v2([
        [SKIN_IN, z],
        [7.49, z],
        [R_OUT + 0.005, z - 0.3],
        [R_OUT + 0.005, z - 0.42],
        [7.5, z - 0.26],
        [SKIN_IN, z - 0.26],
      ]),
      window,
      { steps, shade },
    ),
  );
  parts.push(
    sweep(
      v2([
        [SKIN_IN, PLATE_Z + 0.1],
        [SKIN_IN, PLATE_Z + 0.04],
        [R_OUT + 0.005, PLATE_Z - 0.14],
        [R_OUT + 0.005, PLATE_Z - 0.08],
      ]),
      window,
      { steps, shade: () => PLATE },
    ),
  );
  ROWS.slice(0, -1).forEach((z, i) => {
    const back = ROWS[i + 1];
    parts.push(
      sweep(
        v2([
          [SKIN_IN - 0.002, z - 0.27],
          [R_OUT + 0.004, z - 0.43],
          [R_OUT + 0.004, back + 0.01],
          [SKIN_IN - 0.002, back + 0.01],
        ]),
        window,
        { steps, shade: () => GREASE },
      ),
    );
  });
  return merged(parts);
}

function groutTexture(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const g = canvas.getContext('2d');
  if (g) {
    g.fillStyle = '#d9d6cf';
    g.fillRect(0, 0, 256, 64);
    for (let i = 0; i < 400; i += 1) {
      const shade = 150 + Math.floor(hash(i * 1.7) * 90);
      g.fillStyle = `rgba(${shade}, ${shade - 4}, ${shade - 10}, 0.4)`;
      g.fillRect(hash(i * 2.3) * 256, hash(i * 3.1) * 64, 2 + hash(i) * 10, 1 + hash(i * 4.1) * 2);
    }
    GROUT_POINT_DEG.forEach((deg) => {
      const u = ((((90 - deg) / 360) % 1) + 1) % 1;
      g.fillStyle = 'rgba(255, 255, 250, 0.55)';
      g.fillRect(u * 256 - 6, 0, 12, 64);
    });
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  return texture;
}

function groutTube(window: Window, steps: number): BufferGeometry {
  const fresh = rgb('#ffffff', 0.78);
  const old = rgb('#ffffff', 1);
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
      shade: (_r, z) => (z > TAIL_END - 4 ? fresh : old),
      uv: (phi, _r, z) => [phi / TAU, z / 4],
    },
  );
}

export interface Tail {
  readonly root: Group;
  readonly seal: Object3D;
  readonly grout: Object3D;
  setState(cutNone: boolean, flow: boolean, phase: number): void;
}

export function buildTail(context: PartContext): Tail {
  const sealFinish = {
    ...FINISH.grease,
    color: '#ffffff',
    vertexColors: true,
    metalness: 0.25,
    roughness: 0.4,
  };
  const sealMaterial = lampLit(
    materialOf(context, 'tailSeal', sealFinish),
    'seal',
    TAIL_LAMPS,
    SEAL_LOOK,
  );
  const texture = context.tracker.track(groutTexture());
  const groutMaterial = lampLit(
    materialOf(context, 'grout', { ...FINISH.grout, vertexColors: true, map: texture }),
    'grout',
    TAIL_LAMPS,
    GROUT_LOOK,
  );
  const keptSeal = meshOf(context, sealParts(KEPT, 48), sealMaterial);
  const removedSeal = meshOf(context, sealParts(REMOVED, 28), sealMaterial);
  const keptGrout = meshOf(context, groutTube(KEPT, 48), groutMaterial);
  const removedGrout = meshOf(context, groutTube(REMOVED, 20), groutMaterial);
  const removed: Mesh[] = [removedSeal, removedGrout];
  const seal = new Object3D();
  seal.position.set(-0.4, 7.5, (TAIL_SEAL.z[0] + TAIL_SEAL.z[1]) / 2);
  const grout = new Object3D();
  grout.position.set(-0.4, 7.56, TAIL_END - 1.2);
  const root = new Group();
  root.name = 'tailSeal';
  root.add(keptSeal, removedSeal, keptGrout, removedGrout, seal, grout);
  return {
    root,
    seal,
    grout,
    setState(cutNone, flow, phase) {
      removed.forEach((mesh) => (mesh.visible = cutNone));
      texture.offset.y = flow ? (phase * FLOW_SPEED) % 1 : 0;
    },
  };
}
