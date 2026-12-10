import { Color, DoubleSide, FrontSide } from 'three';
import type {
  IUniform,
  Intersection,
  Material,
  MeshStandardMaterial,
  WebGLProgramParametersWithUniforms,
} from 'three';
import { smoothstep } from '@core/math';
import type { MaterialFinish } from '@core/scene/materials';
import { isMesh } from '@core/scene/occlusion';
import { chainShaderPatch } from '@core/scene/shaderPatch';
import { CUT_PLANE_Z } from '../../model/layout';
import { THEME } from '../../theme';
import { CUT } from '../constants';
import { inject, linearLuma } from './shaderChunks';

export type CutMode = 'shell' | 'glass';

const CUT_Z: IUniform<number> = { value: CUT.openZ };
const CUT_FACE = new Color(THEME.cutFace);

const VERTEX_HEAD = /* glsl */ `
varying float vCutZ;
`;

const VERTEX_BODY = /* glsl */ `
vec4 cutWorld = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
cutWorld = instanceMatrix * cutWorld;
#endif
vCutZ = (modelMatrix * cutWorld).z;
`;

const FRAGMENT_HEAD = /* glsl */ `
uniform float uCutZ;
uniform float uCutBase;
uniform vec3 uCutFace;
varying float vCutZ;
`;

const FRAGMENT_DISCARD = /* glsl */ `
if (vCutZ > uCutZ) discard;
`;

const FRAGMENT_FACE = /* glsl */ `
if (!gl_FrontFacing) {
  float cutShade = clamp(dot(diffuse, vec3(0.2126, 0.7152, 0.0722)) / uCutBase, 0.25, 1.0);
  outgoingLight = uCutFace * cutShade;
}
`;

const patched = new WeakSet<Material>();
const variants = new WeakMap<MaterialFinish, Record<CutMode, MaterialFinish>>();

function patchShader(
  shader: WebGLProgramParametersWithUniforms,
  mode: CutMode,
  baseLuma: number,
): void {
  shader.uniforms.uCutZ = CUT_Z;
  shader.uniforms.uCutBase = { value: baseLuma };
  shader.uniforms.uCutFace = { value: CUT_FACE };
  shader.vertexShader = inject(shader.vertexShader, '#include <common>', VERTEX_HEAD);
  shader.vertexShader = inject(shader.vertexShader, '#include <project_vertex>', VERTEX_BODY);
  shader.fragmentShader = inject(shader.fragmentShader, '#include <common>', FRAGMENT_HEAD);
  shader.fragmentShader = inject(
    shader.fragmentShader,
    '#include <clipping_planes_fragment>',
    FRAGMENT_DISCARD,
  );
  if (mode === 'shell') {
    shader.fragmentShader = inject(
      shader.fragmentShader,
      '#include <opaque_fragment>',
      FRAGMENT_FACE,
      true,
    );
  }
}

export function cutFinish(finish: MaterialFinish, mode: CutMode): MaterialFinish {
  let pair = variants.get(finish);
  if (!pair) {
    pair = {
      shell: { ...finish, side: DoubleSide },
      glass: { ...finish, side: FrontSide },
    };
    variants.set(finish, pair);
  }
  return pair[mode];
}

export function applyCut<M extends MeshStandardMaterial>(material: M, mode: CutMode): M {
  if (patched.has(material)) return material;
  patched.add(material);
  const baseLuma = Math.max(linearLuma(material.color), CUT.minBaseLuma);
  return chainShaderPatch(material, `coffee-cut-${mode}`, (shader) =>
    patchShader(shader, mode, baseLuma),
  );
}

export function isCutMaterial(material: Material): boolean {
  return patched.has(material);
}

export function cutPlaneZ(): number {
  return CUT_Z.value;
}

export function setCutShare(share: number): void {
  CUT_Z.value = CUT_PLANE_Z + (CUT.openZ - CUT_PLANE_Z) * (1 - smoothstep(share));
}

export function keepsCutHit({ object, point }: Intersection): boolean {
  if (!isMesh(object) || Array.isArray(object.material)) return true;
  return !isCutMaterial(object.material) || point.z <= CUT_Z.value;
}
