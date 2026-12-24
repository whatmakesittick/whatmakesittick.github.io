import type { Vector3 } from 'three';
import type { Material } from 'three';
import { glslFloat, chainShaderPatch } from '@core/scene/shaderPatch';
import { SHELL_INSIDE } from '../../model/geometry';
import { KEY_DIRECTION } from '../lighting';

export interface CavityLight {
  readonly uKey: { value: Vector3 };
  readonly uDepth: { value: number };
}

const RIM = glslFloat(SHELL_INSIDE, 1);

const VERTEX = `
#include <begin_vertex>
#ifdef USE_INSTANCING
  vSpot = (instanceMatrix * vec4(transformed, 1.)).xyz;
  vOut = normalize(mat3(instanceMatrix) * normal);
  vBeside = beside;
#else
  vSpot = transformed;
  vOut = normal;
  vBeside = vec4(0.);
#endif
`;

const FRAGMENT = `
#include <lights_fragment_end>
{
  vec2 rim = vSpot.xy - uKey.xy * min(vSpot.z, 0.) / max(uKey.z, .2);
  float soft = 2. - vSpot.z * .16;
  float sun = 1. - smoothstep(${RIM} - soft, ${RIM} + soft, length(rim));
  vec3 toward = vBeside.xyz - vSpot;
  float along = dot(toward, uKey);
  sun *= along > 0. ? smoothstep(vBeside.w * .72, vBeside.w * 1.18 + .01, length(toward - uKey * along)) : 1.;
  sun = mix(.1, 1., sun);
  float hollow = mix(.2, 1., smoothstep(-uDepth, 4., vSpot.z));
  hollow *= mix(.3, 1., smoothstep(-.6, .75, dot(vOut, vec3(0., .28, .96))));
  reflectedLight.directDiffuse *= sun;
  reflectedLight.directSpecular *= sun;
  reflectedLight.indirectDiffuse *= hollow;
  reflectedLight.indirectSpecular *= hollow;
}
`;

export function createCavityLight(): CavityLight {
  return { uKey: { value: KEY_DIRECTION.clone() }, uDepth: { value: 1 } };
}

export function shadeCavity<M extends Material>(material: M, light: CavityLight): M {
  return chainShaderPatch(material, 'firework-cavity', (shader) => {
    Object.assign(shader.uniforms, light);
    const varyings = 'varying vec3 vSpot;\nvarying vec3 vOut;\nvarying vec4 vBeside;\n';
    shader.vertexShader = `attribute vec4 beside;\n${varyings}${shader.vertexShader}`.replace(
      '#include <begin_vertex>',
      VERTEX,
    );
    shader.fragmentShader =
      `uniform vec3 uKey;\nuniform float uDepth;\n${varyings}${shader.fragmentShader}`.replace(
        '#include <lights_fragment_end>',
        FRAGMENT,
      );
  });
}
