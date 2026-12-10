import { Color, Vector3 } from 'three';
import type { Material, WebGLProgramParametersWithUniforms } from 'three';
import { chainShaderPatch } from '@core/scene/shaderPatch';
import { COUNTER } from '../../../model/layout';
import { inject } from '../shaderChunks';
import { FLOOR_Y, ROOM_LOOK, RUN } from './roomLook';

export type RoomLightLook = readonly [
  window: string,
  gain: number,
  corner: number,
  lip: number,
  falloff: number,
];

const SUN = new Vector3(-0.62, 0.62, 0.48).normalize();
const WINDOW = { x: -1.2, z: [0.3, 0.72], y: [1.25, 1.95], bar: 0.012 } as const;
const SOFT = { base: 0.004, growth: 0.012 } as const;
const REACH = { corner: 0.05, lip: 0.025, base: 0.12 } as const;
const FALL = { centreY: 0.15, squash: 1.6, near: 0.35, far: 1.15 } as const;
const [windowColour, gain, corner, lip, falloff] = ROOM_LOOK.light;

function glsl(...values: number[]): string {
  return values.map((value) => value.toFixed(4)).join(', ');
}

const VERTEX_HEAD = 'varying vec3 vRoomWorld;';

const VERTEX_BODY = 'vRoomWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;';

const FRAGMENT_HEAD = /* glsl */ `
${VERTEX_HEAD}
const vec3 ROOM_SUN = vec3(${glsl(...SUN.toArray())});
float roomBand(float v, vec2 edges, float soft) {
  return smoothstep(edges.x - soft, edges.x + soft, v) * (1.0 - smoothstep(edges.y - soft, edges.y + soft, v));
}
float roomWindow(vec3 p) {
  float t = (${glsl(WINDOW.x)} - p.x) / ROOM_SUN.x;
  vec2 w = p.zy + ROOM_SUN.zy * t;
  float soft = ${glsl(SOFT.base)} + ${glsl(SOFT.growth)} * t;
  vec2 bar = abs(w - vec2(${glsl((WINDOW.z[0] + WINDOW.z[1]) / 2, (WINDOW.y[0] + WINDOW.y[1]) / 2)}));
  return roomBand(w.x, vec2(${glsl(...WINDOW.z)}), soft) * roomBand(w.y, vec2(${glsl(...WINDOW.y)}), soft)
    * smoothstep(${glsl(WINDOW.bar)}, ${glsl(WINDOW.bar)} + soft, min(bar.x, bar.y));
}
float roomShade(vec3 p) {
  float worktop = max(p.y - ${glsl(COUNTER.topY)}, 0.0) + max(abs(p.x) - ${glsl(COUNTER.x[1])}, 0.0);
  float nook = min(worktop, p.y - ${glsl(FLOOR_Y)}) + max(p.z - ${glsl(COUNTER.wallZ)}, 0.0);
  float under = ${glsl(COUNTER.topY - COUNTER.thickness)} - p.y;
  vec2 rim = max(abs(p.xz - vec2(0.0, ${glsl((COUNTER.wallZ + RUN.front) / 2)})) - vec2(${glsl(RUN.half, (RUN.front - COUNTER.wallZ) / 2)}), 0.0);
  vec3 away = vec3(p.x, (p.y - ${glsl(FALL.centreY)}) * ${glsl(FALL.squash)}, p.z);
  return (1.0 - ${glsl(corner)} * exp(-nook / ${glsl(REACH.corner)}))
    * (1.0 - ${glsl(lip)} * step(0.0, under) * exp(-max(under, 0.0) / ${glsl(REACH.lip)}))
    * (1.0 - ${glsl(corner)} * step(p.y, ${glsl(FLOOR_Y + REACH.lip)}) * exp(-length(rim) / ${glsl(REACH.base)}))
    * (1.0 - ${glsl(falloff)} * smoothstep(${glsl(FALL.near)}, ${glsl(FALL.far)}, length(away)));
}
`;

const FRAGMENT_BODY = /* glsl */ `
float roomShadeHere = roomShade(vRoomWorld);
float roomFacing = max(dot(normal, (viewMatrix * vec4(ROOM_SUN, 0.0)).xyz), 0.0);
reflectedLight.indirectDiffuse *= roomShadeHere;
reflectedLight.indirectSpecular *= roomShadeHere;
reflectedLight.directDiffuse = reflectedLight.directDiffuse * roomShadeHere
  + vec3(${glsl(...new Color(windowColour).multiplyScalar(gain).toArray())}) * diffuseColor.rgb * roomFacing * roomWindow(vRoomWorld);
`;

function patch(shader: WebGLProgramParametersWithUniforms): void {
  shader.vertexShader = inject(shader.vertexShader, '#include <common>', VERTEX_HEAD);
  shader.vertexShader = inject(shader.vertexShader, '#include <project_vertex>', VERTEX_BODY);
  shader.fragmentShader = inject(shader.fragmentShader, '#include <common>', FRAGMENT_HEAD);
  shader.fragmentShader = inject(shader.fragmentShader, '#include <aomap_fragment>', FRAGMENT_BODY);
}

export function withRoomLight<M extends Material>(material: M): M {
  return chainShaderPatch(material, 'coffee-room-light', patch);
}
