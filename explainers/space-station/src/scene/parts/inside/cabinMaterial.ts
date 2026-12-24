import type { IUniform, MeshStandardMaterial } from 'three';
import { chainShaderPatch, glslFloat } from '@core/scene/shaderPatch';
import type { PartContext, SceneGroup } from '../context';
import { CROSS_X, ROW_Y } from '../cut';
import { insertAfter, insertBefore } from '../shaderInserts';
import { wearColour } from '../skins';
import { spaceMaterial } from '../space';
import { COLD_PLATE, RACK, inHarmony } from './places';

export interface CabinUniforms {
  readonly uLamps: IUniform<number>;
  readonly uEquipment: IUniform<number>;
}

export const OPEN_RACK_RUNS_ABOVE = 0.5;
const SWITCHING = 0.04;
const OPEN_RACK_LIGHT = 0.9;

const DIGITS = 4;
const f = (value: number): string => glslFloat(value, DIGITS);
const STANDBY_HEAT = 0.3;
const OPEN_RACK = inHarmony(
  (RACK.from + RACK.to) / 2,
  (COLD_PLATE.top + COLD_PLATE.bottom) / 2,
  COLD_PLATE.z,
);

const VERTEX_HEAD = /* glsl */ `
attribute vec3 cabin;
uniform float uEquipment;
varying vec2 vRoom;
varying vec2 vFacing;
varying float vShine;
varying float vDark;
`;

const VERTEX_BODY = /* glsl */ `
vec3 facing = normalize(mat3(modelMatrix) * objectNormal);
float liesAcross = cabin.x;
float ownLight = cabin.y;
float runsAbove = cabin.z;
vRoom = vec2(mix(vSpace.z, vSpace.x - ${f(CROSS_X)}, liesAcross), vSpace.y - ${f(ROW_Y)});
vFacing = vec2(mix(facing.z, facing.x, liesAcross), facing.y);
float running = runsAbove > 0.0 ? smoothstep(runsAbove - ${f(SWITCHING)}, runsAbove + ${f(SWITCHING)}, uEquipment) : 1.0;
vShine = ownLight * running;
vDark = step(0.01, ownLight) * (1.0 - running);
vSurface.z = mix(min(surface.z, ${f(STANDBY_HEAT)}), surface.z, running);
`;

const FRAGMENT_HEAD = /* glsl */ `
uniform float uLamps;
uniform float uEquipment;
varying float vDark;
varying vec2 vRoom;
varying vec2 vFacing;
varying float vShine;
float lampAt(vec2 at) {
vec2 to = at - vRoom;
float gap = max(length(to), 0.3);
float along = 1.0 - min(1.0, length(vFacing));
return max(0.0, dot(vFacing, to) / gap * 0.85 + 0.15 + 0.4 * along) / gap;
}
vec3 cabinLight() {
vec3 warm = vec3(1.0, 0.93, 0.84);
vec3 cool = vec3(0.86, 0.93, 1.0);
float saving = mix(0.55, 1.0, uEquipment);
return saving * (warm * (0.55 * lampAt(vec2(1.0, 1.0)) + 0.5 * lampAt(vec2(-0.95, 1.15))) + cool * (0.75 * lampAt(vec2(-3.4, 2.4)) + 0.1));
}
`;

const FRAGMENT_BODY = /* glsl */ `
reflectedLight.directDiffuse = vec3(0.0);
reflectedLight.directSpecular = vec3(0.0);
float behind = smoothstep(1.03, 1.16, max(vRoom.x, -vRoom.y)) * step(-1.02, vRoom.x);
float corner = smoothstep(0.55, 1.0, abs(vRoom.y)) * smoothstep(0.45, 1.0, vRoom.x);
vec3 toRack = vSpace - vec3(${OPEN_RACK.map(f).join(', ')});
float keyLight = ${f(OPEN_RACK_LIGHT)} * smoothstep(${f(OPEN_RACK_RUNS_ABOVE - SWITCHING)}, ${f(OPEN_RACK_RUNS_ABOVE + SWITCHING)}, uEquipment);
vec3 lit = cabinLight() * uLamps * (1.0 + keyLight * exp(-1.6 * dot(toRack, toRack))) * (1.0 - 0.6 * behind) * (1.0 - 0.28 * corner);
iblIrradiance = PI * lit;
radiance = (0.35 + 0.65 * smoothstep(-0.6, 0.8, mirrored.y)) * lit;
totalEmissiveRadiance += diffuseColor.rgb * vShine * uLamps;
`;

const SWITCHED_OFF_BODY = 'diffuseColor.rgb *= 1.0 - 0.95 * vDark;';

const FAINT_WEAR_BODY = 'diffuseColor.rgb *= mix(vec3(1.0), texture2D(map, vMapUv).rgb, 0.4);';

export function cabinMaterial(
  context: PartContext,
  group: SceneGroup,
  uniforms: CabinUniforms,
): MeshStandardMaterial {
  const material = spaceMaterial(context, group, { map: wearColour(context) });
  return chainShaderPatch(material, 'cabin', (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = insertAfter(
      shader.vertexShader,
      ['#include <common>', VERTEX_HEAD],
      ['vSpace = (modelMatrix * vec4(transformed, 1.0)).xyz;', VERTEX_BODY],
    );
    const source = insertAfter(
      shader.fragmentShader,
      ['#include <common>', FRAGMENT_HEAD],
      ['#include <color_fragment>', SWITCHED_OFF_BODY],
    ).replace('#include <map_fragment>', FAINT_WEAR_BODY);
    shader.fragmentShader = insertBefore(source, ['#include <lights_fragment_end>', FRAGMENT_BODY]);
  });
}
