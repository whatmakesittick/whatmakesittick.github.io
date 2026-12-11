import type { Material, WebGLProgramParametersWithUniforms } from 'three';
import { chainShaderPatch } from '@core/scene/shaderPatch';
import { inject } from '../shaderChunks';

const FALLBACK_MAX_LOD = 5;
const MIN_VERTEX_ROUGHNESS = 0.45;
const MARKER = '#include <lights_fragment_maps>';

const SHARED_HEAD = /* glsl */ `
#ifdef USE_ENVMAP
varying vec3 vRoomIrradiance;
varying vec3 vRoomRadiance;
#endif
`;

const VERTEX_HEAD = /* glsl */ `
${SHARED_HEAD}
#ifdef USE_ENVMAP
uniform samplerCube envMap;
uniform float envMapIntensity;
uniform mat3 envMapRotation;
uniform float roughness;
#endif
`;

const VERTEX_BODY = /* glsl */ `
#ifdef USE_ENVMAP
vec3 roomNormal = normalize(mat3(modelMatrix) * objectNormal);
vRoomIrradiance = PI * textureLod(envMap, envMapRotation * roomNormal, ROOM_ENV_LOD).rgb * envMapIntensity;
float roomRough = clamp(max(roughness, ${MIN_VERTEX_ROUGHNESS.toFixed(2)}), 0.0, 1.0);
vec3 roomReflect = reflect(normalize(worldPosition.xyz - cameraPosition), roomNormal);
roomReflect = normalize(mix(roomReflect, roomNormal, pow4(roomRough)));
vRoomRadiance = textureLod(envMap, envMapRotation * roomReflect, ROOM_ENV_LOD * roomRough * (2.0 - roomRough)).rgb * envMapIntensity;
#endif
`;

const FRAGMENT_BEFORE = /* glsl */ `
#define getIBLIrradiance(n) vRoomIrradiance
#define getIBLRadiance(v, n, r) vRoomRadiance
`;

const FRAGMENT_AFTER = /* glsl */ `
#undef getIBLIrradiance
#undef getIBLRadiance
`;

function maxLod(shader: WebGLProgramParametersWithUniforms): number {
  return 'envMapMaxLod' in shader && typeof shader.envMapMaxLod === 'number'
    ? shader.envMapMaxLod
    : FALLBACK_MAX_LOD;
}

function patch(shader: WebGLProgramParametersWithUniforms): void {
  const lod = `#define ROOM_ENV_LOD ${maxLod(shader).toFixed(1)}`;
  shader.vertexShader = `${lod}\n${inject(
    inject(shader.vertexShader, '#include <common>', VERTEX_HEAD),
    '#include <worldpos_vertex>',
    VERTEX_BODY,
  )}`;
  shader.fragmentShader = inject(
    inject(
      inject(shader.fragmentShader, '#include <common>', SHARED_HEAD),
      MARKER,
      FRAGMENT_BEFORE,
      true,
    ),
    MARKER,
    FRAGMENT_AFTER,
  );
}

export function withVertexLight<M extends Material>(material: M): M {
  return chainShaderPatch(material, 'coffee-room-vertex-light', patch);
}
