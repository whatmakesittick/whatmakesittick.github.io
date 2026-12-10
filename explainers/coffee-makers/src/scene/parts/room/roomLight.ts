import { Color, Vector3 } from 'three';
import type { Material, WebGLProgramParametersWithUniforms } from 'three';
import { chainShaderPatch } from '@core/scene/shaderPatch';
import { COUNTER } from '../../../model/layout';
import { inject } from '../shaderChunks';
import { ROOM_LOOK } from './roomLook';

export interface RoomLightLook {
  readonly window: string;
  readonly gain: number;
  readonly corner: number;
  readonly lip: number;
  readonly falloff: number;
}

const SUN = new Vector3(-0.62, 0.62, 0.48).normalize();
const WINDOW = { x: -1.2, z: [0.3, 0.72], y: [1.25, 1.95], bar: 0.012 } as const;
const SOFT = { base: 0.004, growth: 0.012 } as const;
const REACH = { corner: 0.05, lip: 0.025 } as const;
const FALL = { centreY: 0.15, squash: 1.6, near: 0.35, far: 1.15 } as const;
const DIRECT_SHADE = 0.5;
const DIGITS = 4;

function float(value: number): string {
  return value.toFixed(DIGITS);
}

function vec3(value: { x: number; y: number; z: number }): string {
  return `vec3(${float(value.x)}, ${float(value.y)}, ${float(value.z)})`;
}

function windowColour(look: RoomLightLook): string {
  const colour = new Color(look.window).multiplyScalar(look.gain);
  return `vec3(${float(colour.r)}, ${float(colour.g)}, ${float(colour.b)})`;
}

const VERTEX_HEAD = /* glsl */ `
varying vec3 vRoomWorld;
varying vec3 vRoomNormal;
`;

const VERTEX_BODY = /* glsl */ `
vRoomWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
vRoomNormal = normalize(mat3(modelMatrix) * objectNormal);
`;

function fragmentHead(look: RoomLightLook): string {
  const centre = [(WINDOW.z[0] + WINDOW.z[1]) / 2, (WINDOW.y[0] + WINDOW.y[1]) / 2];
  return /* glsl */ `
varying vec3 vRoomWorld;
varying vec3 vRoomNormal;
const vec3 ROOM_SUN = ${vec3(SUN)};
float roomBand(float v, float lo, float hi, float soft) {
  return smoothstep(lo - soft, lo + soft, v) * (1.0 - smoothstep(hi - soft, hi + soft, v));
}
float roomWindow(vec3 p) {
  float t = (${float(WINDOW.x)} - p.x) / ROOM_SUN.x;
  vec2 w = p.zy + ROOM_SUN.zy * t;
  float soft = ${float(SOFT.base)} + ${float(SOFT.growth)} * t;
  float glass = roomBand(w.x, ${float(WINDOW.z[0])}, ${float(WINDOW.z[1])}, soft)
    * roomBand(w.y, ${float(WINDOW.y[0])}, ${float(WINDOW.y[1])}, soft);
  vec2 bar = abs(w - vec2(${float(centre[0])}, ${float(centre[1])}));
  float bars = smoothstep(${float(WINDOW.bar)}, ${float(WINDOW.bar)} + soft, min(bar.x, bar.y));
  return glass * bars;
}
float roomShade(vec3 p) {
  float corner = max(p.y - ${float(COUNTER.topY)}, 0.0) + max(p.z - ${float(COUNTER.wallZ)}, 0.0);
  float under = ${float(COUNTER.topY - COUNTER.thickness)} - p.y;
  float lip = step(0.0, under) * exp(-max(under, 0.0) / ${float(REACH.lip)});
  vec3 away = vec3(p.x, (p.y - ${float(FALL.centreY)}) * ${float(FALL.squash)}, p.z);
  return (1.0 - ${float(look.corner)} * exp(-corner / ${float(REACH.corner)}))
    * (1.0 - ${float(look.lip)} * lip)
    * (1.0 - ${float(look.falloff)} * smoothstep(${float(FALL.near)}, ${float(FALL.far)}, length(away)));
}
`;
}

function fragmentBody(look: RoomLightLook): string {
  return /* glsl */ `
float roomShadeHere = roomShade(vRoomWorld);
reflectedLight.indirectDiffuse *= roomShadeHere;
reflectedLight.indirectSpecular *= roomShadeHere;
reflectedLight.directSpecular *= roomShadeHere;
reflectedLight.directDiffuse *= mix(1.0, roomShadeHere, ${float(DIRECT_SHADE)});
float roomFacing = max(dot(normalize(vRoomNormal), ROOM_SUN), 0.0);
reflectedLight.directDiffuse += ${windowColour(look)} * diffuseColor.rgb * roomFacing * roomWindow(vRoomWorld);
`;
}

function patch(shader: WebGLProgramParametersWithUniforms): void {
  const look = ROOM_LOOK.light;
  shader.vertexShader = inject(shader.vertexShader, '#include <common>', VERTEX_HEAD);
  shader.vertexShader = inject(shader.vertexShader, '#include <project_vertex>', VERTEX_BODY);
  shader.fragmentShader = inject(shader.fragmentShader, '#include <common>', fragmentHead(look));
  shader.fragmentShader = inject(
    shader.fragmentShader,
    '#include <aomap_fragment>',
    fragmentBody(look),
  );
}

export function withRoomLight<M extends Material>(material: M): M {
  return chainShaderPatch(material, 'coffee-room-light', patch);
}
