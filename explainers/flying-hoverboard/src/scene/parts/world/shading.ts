import { Color, SRGBColorSpace } from 'three';
import type { Material, MeshStandardMaterial } from 'three';
import type { MaterialFinish, MaterialLibrary } from '@core/scene/materials';
import { chainShaderPatch, glslFloat } from '@core/scene/shaderPatch';
import { LOOK } from './look';

export type WorldGroup = 'gorge' | 'takeOffPad' | 'landingPlatform';

const DIGITS = 4;
const MIST_KEY = 'world-mist';

function glslColor(hex: string): string {
  const { r, g, b } = new Color(hex).getRGB({ r: 0, g: 0, b: 0 }, SRGBColorSpace);
  return `vec3(${[r, g, b].map((channel) => glslFloat(channel, DIGITS)).join(', ')})`;
}

const { mist } = LOOK;

export const MIST_GLSL = /* glsl */ `
vec3 applyMist(vec3 colour, vec3 world) {
  float low = 1.0 - smoothstep(${glslFloat(mist.low, 1)}, ${glslFloat(mist.high, 1)}, world.y);
  float far = 1.0 - exp(-max(distance(world, cameraPosition) - ${glslFloat(mist.near, 1)}, 0.0) / ${glslFloat(mist.far, 1)});
  return mix(colour, ${glslColor(mist.color)}, ${glslFloat(mist.strength, DIGITS)} * low * far);
}
`;

const MIST_VERTEX = /* glsl */ `
vec4 mistWorld = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
mistWorld = instanceMatrix * mistWorld;
#endif
vMistWorld = (modelMatrix * mistWorld).xyz;
`;

const VARYING = 'varying vec3 vMistWorld;\n';

export function withMist<M extends Material>(material: M): M {
  return chainShaderPatch(material, MIST_KEY, (shader) => {
    shader.vertexShader =
      VARYING +
      shader.vertexShader.replace('#include <fog_vertex>', `#include <fog_vertex>\n${MIST_VERTEX}`);
    shader.fragmentShader =
      VARYING +
      MIST_GLSL +
      shader.fragmentShader.replace(
        '#include <fog_fragment>',
        'gl_FragColor.rgb = applyMist(gl_FragColor.rgb, vMistWorld);\n#include <fog_fragment>',
      );
  });
}

export function worldMaterial(
  materials: MaterialLibrary,
  group: WorldGroup,
  finish: MaterialFinish,
): MeshStandardMaterial {
  return withMist(materials.get(group, finish));
}
