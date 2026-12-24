import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  GreaterDepth,
  Group,
  LessEqualDepth,
  Mesh,
  MeshBasicMaterial,
} from 'three';
import type { IUniform, Vector3 } from 'three';
import { registered } from '@core/scene/meshes';
import { chainShaderPatch, glslFloat } from '@core/scene/shaderPatch';
import type { PartContext, SceneGroup } from '../context';
import { insertAfter } from '../shaderInserts';
import { RAMP } from '../spaceShader';
import { ringIndex, ringsAlong, routeLength } from './route';

export interface FlowLine {
  readonly route: readonly Vector3[];
  readonly radius: number | ((along: number) => number);
  readonly warmth: readonly [start: number, end: number];
  readonly start?: number;
  readonly slim?: number;
}

export function chained(lines: readonly FlowLine[]): FlowLine[] {
  let start = 0;
  return lines.map((line) => {
    const placed = { ...line, start };
    start += routeLength(line.route);
    return placed;
  });
}

export interface FlowLook {
  readonly cold: string;
  readonly warm: string;
}

export interface FlowUniforms {
  readonly uTravel: IUniform<number>;
  readonly uFlow: IUniform<number>;
  readonly uShow: IUniform<number>;
}

export function flowUniforms(): FlowUniforms {
  return { uTravel: { value: 0 }, uFlow: { value: 1 }, uShow: { value: 1 } };
}

const SIDES = 6;
const DIGITS = 4;
const f = (value: number): string => glslFloat(value, DIGITS);

const THINNEST_ON_SCREEN = 0.0021;
const DASH = { metres: 0.24, farFrom: 7, perTravel: 0.9 } as const;
const GHOST = { near: 16, far: 45, opacity: 0.85 } as const;
const HEAT = { cold: 0.44, warm: 0.8 } as const;
const STANDING = new Color('#8b949b');
const ORDER = { ghost: 4, line: 5 } as const;

function flowGeometry(lines: readonly FlowLine[]): BufferGeometry {
  const position: number[] = [];
  const normal: number[] = [];
  const flow: number[] = [];
  const index: number[] = [];
  lines.forEach(({ route, radius, warmth, start = 0, slim = 1 }) => {
    const rings = ringsAlong(route, SIDES);
    const { along: length } = rings[rings.length - 1];
    index.push(...ringIndex(rings.length, SIDES, position.length / 3));
    rings.forEach(({ centre, along, spokes }) => {
      const wide = typeof radius === 'number' ? radius : radius(along);
      spokes.forEach((spoke) => {
        position.push(centre.x, centre.y, centre.z);
        normal.push(spoke.x, spoke.y, spoke.z);
        flow.push(
          start + along,
          wide,
          warmth[0] + ((warmth[1] - warmth[0]) * along) / length,
          slim,
        );
      });
    });
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(normal, 3));
  geometry.setAttribute('flow', new Float32BufferAttribute(flow, 4));
  geometry.setIndex(index);
  geometry.computeBoundingSphere();
  return geometry;
}

const VERTEX_HEAD = /* glsl */ `
attribute vec4 flow;
varying vec3 vFlow;
varying float vRound;
`;

const VERTEX_BODY = /* glsl */ `
float lineDepth = max(-(modelViewMatrix * vec4(position, 1.0)).z, 0.01);
transformed += normal * max(flow.y, ${f(THINNEST_ON_SCREEN)} * flow.w * lineDepth / projectionMatrix[1][1]);
vFlow = vec3(flow.x, flow.z, lineDepth);
vRound = normalize(normalMatrix * normal).z;
`;

const FRAGMENT_HEAD = /* glsl */ `
uniform float uTravel;
uniform float uFlow;
uniform float uShow;
uniform float uInfrared;
uniform vec3 uCold;
uniform vec3 uWarm;
varying vec3 vFlow;
varying float vRound;
${RAMP}
float dashAt(float period) {
float place = fract(vFlow.x / period - uTravel * ${f(DASH.perTravel)});
float soft = clamp(fwidth(vFlow.x) / period, 0.01, 0.5);
return smoothstep(0.3, 0.92 - soft, place) * (1.0 - smoothstep(1.0 - soft, 1.0, place));
}
`;

const FRAGMENT_BODY = /* glsl */ `
float zoom = max(log2(vFlow.z / ${f(DASH.farFrom)}), 0.0);
float period = ${f(DASH.metres)} * exp2(floor(zoom));
float dash = mix(dashAt(period), dashAt(period * 2.0), smoothstep(0.35, 0.65, fract(zoom)));
vec3 tint = mix(uCold, uWarm, vFlow.y);
tint = mix(vec3(${STANDING.toArray().map(f).join(', ')}) * 0.55, tint, uFlow);
float round = 0.62 + 0.38 * vRound;
vec3 lineColour = mix(tint * mix(0.75, 0.42, uFlow) * round, min(tint * 1.12, vec3(1.0)), dash * (0.35 + 0.65 * uFlow));
diffuseColor.rgb *= lineColour;
diffuseColor.a = uShow;
#ifdef GHOST
diffuseColor.a *= ${f(GHOST.opacity)} * smoothstep(${f(GHOST.near)}, ${f(GHOST.far)}, vFlow.z);
if (diffuseColor.a < 0.01) discard;
#endif
`;

const INFRARED_BODY = /* glsl */ `
if (uInfrared > 0.0) {
vec3 seen = infraredRamp(mix(0.16, mix(${f(HEAT.cold)}, ${f(HEAT.warm)}, vFlow.y), uFlow));
gl_FragColor.rgb = mix(gl_FragColor.rgb, seen * (0.8 + 0.2 * dash), uInfrared);
}
`;

function flowMaterial(
  context: PartContext,
  group: SceneGroup,
  look: FlowLook,
  uniforms: FlowUniforms,
  ghost: boolean,
): MeshBasicMaterial {
  const material = new MeshBasicMaterial({
    transparent: true,
    depthWrite: !ghost,
    depthFunc: ghost ? GreaterDepth : LessEqualDepth,
    toneMapped: false,
  });
  if (ghost) material.defines = { GHOST: '' };
  const colours = {
    uCold: { value: new Color(look.cold) },
    uWarm: { value: new Color(look.warm) },
  };
  chainShaderPatch(material, 'flow', (shader) => {
    Object.assign(shader.uniforms, uniforms, colours, { uInfrared: context.space.uInfrared });
    shader.vertexShader = insertAfter(
      shader.vertexShader,
      ['#include <common>', VERTEX_HEAD],
      ['#include <begin_vertex>', VERTEX_BODY],
    );
    shader.fragmentShader = insertAfter(
      shader.fragmentShader,
      ['#include <common>', FRAGMENT_HEAD],
      ['#include <color_fragment>', FRAGMENT_BODY],
      ['#include <dithering_fragment>', INFRARED_BODY],
    );
  });
  return registered(context, group, material);
}

export function flowMeshes(
  context: PartContext,
  group: SceneGroup,
  look: FlowLook,
  uniforms: FlowUniforms,
  lines: readonly FlowLine[],
  ghost = true,
): Group {
  const geometry = context.tracker.track(flowGeometry(lines));
  const parts = new Group();
  for (const isGhost of ghost ? [true, false] : [false]) {
    const mesh = new Mesh(geometry, flowMaterial(context, group, look, uniforms, isGhost));
    mesh.renderOrder = isGhost ? ORDER.ghost : ORDER.line;
    parts.add(mesh);
  }
  return parts;
}
