import { Color } from 'three';
import type { MeshStandardMaterial } from 'three';
import type { MaterialFinish } from '@core/scene/materials';
import { chainShaderPatch } from '@core/scene/shaderPatch';
import { CUT } from '../../constants';
import { FINISHES } from '../../finishes';
import { linearLuma, inject } from '../shaderChunks';
import { partMaterial } from '../context';
import type { PartContext } from '../context';

const BRASS_CAP = '#c79a4e';
const LAMP = { off: '#3a2410', glow: '#ffa21c' } as const;

export const INTERIOR: MaterialFinish = {
  color: FINISHES.steel.color,
  roughness: 0.6,
  metalness: 0.15,
  envMapIntensity: 1,
};

export const PLATED: MaterialFinish = { ...FINISHES.chrome };

export const PORCELAIN: MaterialFinish = {
  ...FINISHES.ceramic,
  roughness: 0.05,
  envMapIntensity: 1.7,
};

export const LAMP_FINISH: MaterialFinish = {
  color: LAMP.off,
  roughness: 0.3,
  metalness: 0,
  emissive: LAMP.glow,
  emissiveIntensity: 0,
};

function vec3(color: Color): string {
  return `vec3(${color.r.toFixed(4)}, ${color.g.toFixed(4)}, ${color.b.toFixed(4)})`;
}

const CHROME_LUMA = linearLuma(new Color(FINISHES.chrome.color));

const BRASS_CORE = /* glsl */ `
if (!gl_FrontFacing) {
  float coreDim = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722)) / ${CHROME_LUMA.toFixed(4)};
  vec3 capTone = mix(diffuseColor.rgb, vec3(1.0), ${CUT.capLift.toFixed(2)});
  outgoingLight *= ${vec3(new Color(BRASS_CAP))} * coreDim / max(capTone, vec3(0.001));
}
`;

export function platedMaterial(context: PartContext, group: string): MeshStandardMaterial {
  const material = partMaterial(context, group, PLATED, 'shell');
  return chainShaderPatch(material, 'espresso-brass-core', (shader) => {
    shader.fragmentShader = inject(
      shader.fragmentShader,
      '#include <opaque_fragment>',
      BRASS_CORE,
      true,
    );
  });
}
