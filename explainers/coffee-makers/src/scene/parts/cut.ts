import { DoubleSide, FrontSide } from 'three';
import type { IUniform, Intersection, Material, WebGLProgramParametersWithUniforms } from 'three';
import { smoothstep } from '@core/math';
import type { MaterialFinish } from '@core/scene/materials';
import { isMesh } from '@core/scene/occlusion';
import { chainShaderPatch } from '@core/scene/shaderPatch';
import { CUT_PLANE_Z } from '../../model/layout';
import { CUT } from '../constants';
import { inject } from './shaderChunks';

export type CutMode = 'shell' | 'glass' | 'clip';

const CUT_Z: IUniform<number> = { value: CUT.openZ };
const CUT_GLOW: IUniform<number> = { value: 0 };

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
uniform float uCutGlow;
varying float vCutZ;
`;

const FRAGMENT_DISCARD = /* glsl */ `
if (vCutZ > uCutZ) discard;
`;

const FRAGMENT_FACE = /* glsl */ `
if (!gl_FrontFacing) outgoingLight = mix(diffuseColor.rgb, vec3(1.0), ${CUT.capLift.toFixed(2)});
`;

const EDGE_TONE: Readonly<Record<'shell' | 'glass', string>> = {
  shell: `diffuseColor.rgb * ${CUT.edgeShade.toFixed(2)}`,
  glass: `mix(diffuseColor.rgb, vec3(1.0), ${CUT.glassEdgeLift.toFixed(2)})`,
};

function edgeChunk(mode: 'shell' | 'glass'): string {
  return /* glsl */ `
float cutGap = uCutZ - vCutZ;
float cutGapPx = cutGap / max(fwidth(vCutZ), 0.000001);
float cutEdge = step(${CUT.edgeMinGapM.toExponential(1)}, cutGap) * (1.0 - smoothstep(${CUT.edgePx.toFixed(2)}, ${(CUT.edgePx + 1).toFixed(2)}, cutGapPx));
vec3 cutLine = mix(${EDGE_TONE[mode]}, vec3(${CUT.glowColor.join(', ')}), uCutGlow);
outgoingLight = mix(outgoingLight, cutLine, cutEdge);
`;
}

const patched = new WeakSet<Material>();
const variants = new WeakMap<MaterialFinish, Record<CutMode, MaterialFinish>>();

function patchShader(shader: WebGLProgramParametersWithUniforms, mode: CutMode): void {
  shader.uniforms.uCutZ = CUT_Z;
  shader.uniforms.uCutGlow = CUT_GLOW;
  shader.vertexShader = inject(shader.vertexShader, '#include <common>', VERTEX_HEAD);
  shader.vertexShader = inject(shader.vertexShader, '#include <project_vertex>', VERTEX_BODY);
  shader.fragmentShader = inject(shader.fragmentShader, '#include <common>', FRAGMENT_HEAD);
  shader.fragmentShader = inject(
    shader.fragmentShader,
    '#include <clipping_planes_fragment>',
    FRAGMENT_DISCARD,
  );
  if (mode === 'clip') return;
  const surface = mode === 'shell' ? FRAGMENT_FACE + edgeChunk(mode) : edgeChunk(mode);
  shader.fragmentShader = inject(
    shader.fragmentShader,
    '#include <opaque_fragment>',
    surface,
    true,
  );
}

export function cutFinish(finish: MaterialFinish, mode: CutMode): MaterialFinish {
  let pair = variants.get(finish);
  if (!pair) {
    pair = {
      shell: { ...finish, side: DoubleSide },
      glass: { ...finish, side: FrontSide },
      clip: finish,
    };
    variants.set(finish, pair);
  }
  return pair[mode];
}

export function applyCut<M extends Material>(material: M, mode: CutMode): M {
  if (patched.has(material)) return material;
  patched.add(material);
  return chainShaderPatch(material, `coffee-cut-${mode}`, (shader) => patchShader(shader, mode));
}

export function isCutMaterial(material: Material): boolean {
  return patched.has(material);
}

export function cutPlaneZ(): number {
  return CUT_Z.value;
}

export function setCutGlow(glow: number): void {
  CUT_GLOW.value = glow;
}

export function setCutShare(share: number): void {
  CUT_Z.value = CUT_PLANE_Z + (CUT.openZ - CUT_PLANE_Z) * (1 - smoothstep(share));
}

export function keepsCutHit({ object, point }: Intersection): boolean {
  if (!isMesh(object) || Array.isArray(object.material)) return true;
  return !isCutMaterial(object.material) || point.z <= CUT_Z.value;
}
