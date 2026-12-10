import { Color } from 'three';
import type { IUniform, Material, WebGLProgramParametersWithUniforms } from 'three';
import type { MaterialFinish } from '@core/scene/materials';
import { chainShaderPatch } from '@core/scene/shaderPatch';
import { THEME } from '../../../theme';
import { FINISHES } from '../../finishes';
import { linearLuma, inject } from '../shaderChunks';
import { partMaterial } from '../context';
import type { PartContext } from '../context';
import { PUCK_Y } from './profiles';

type Shader = WebGLProgramParametersWithUniforms;

const COMMON = '#include <common>';
const EMISSIVE = '#include <emissivemap_fragment>';
const OPAQUE = '#include <opaque_fragment>';
const BRASS_CAP = new Color('#c79a4e');
const CHROME_LUMA = linearLuma(new Color(FINISHES.chrome.color));
const CREMA = { coarse: 700, fine: 2300, dark: '0.66, 0.52, 0.42', light: '1.12, 1.08, 1.0' };
const PUCK = { faceM: 0.0004, fill: 1.1 } as const;

export const PLATED: MaterialFinish = { ...FINISHES.chrome };
export const HOUSING: MaterialFinish = { ...FINISHES.steel, metalness: 0.35 };
export const PORCELAIN: MaterialFinish = {
  ...FINISHES.ceramic,
  roughness: 0.05,
  envMapIntensity: 1.7,
};
export const SPRAY: MaterialFinish = {
  color: '#eaf6ff',
  roughness: 0.15,
  emissive: '#a8d8ff',
  emissiveIntensity: 0.45,
};
export const LAMP: MaterialFinish = {
  ...FINISHES.heaterRing,
  color: '#3a2410',
  emissive: '#ffa21c',
};

function glsl(color: Color): string {
  return `vec3(${color.r.toFixed(4)}, ${color.g.toFixed(4)}, ${color.b.toFixed(4)})`;
}

function fragment(shader: Shader, marker: string, chunk: string, before = false): void {
  shader.fragmentShader = inject(shader.fragmentShader, marker, chunk, before);
}

const BRASS_CORE = /* glsl */ `
if (!gl_FrontFacing) outgoingLight = ${glsl(BRASS_CAP)} * dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722)) / ${CHROME_LUMA.toFixed(4)};
`;

export function platedMaterial(context: PartContext, group: string): void {
  const material = partMaterial(context, group, PLATED, 'shell');
  chainShaderPatch(material, 'espresso-brass', (shader) =>
    fragment(shader, OPAQUE, BRASS_CORE, true),
  );
}

export function toneLiquid(material: Material, tone: IUniform<Color>): void {
  chainShaderPatch(material, 'espresso-tone', (shader) => {
    shader.uniforms.uShotTone = tone;
    fragment(shader, COMMON, 'uniform vec3 uShotTone;');
    fragment(shader, EMISSIVE, 'diffuseColor.rgb *= uShotTone;');
  });
}

const CREMA_HEAD = /* glsl */ `
varying vec3 vCremaWorld;
float cremaNoise(vec2 p) {
  vec2 cell = floor(p);
  vec2 f = smoothstep(0.0, 1.0, fract(p));
  vec4 corner = fract(sin(vec4(0.0, 1.0, 57.0, 58.0) + dot(cell, vec2(1.0, 57.0))) * 43758.5453);
  return mix(mix(corner.x, corner.y, f.x), mix(corner.z, corner.w, f.x), f.y);
}
`;

const CREMA_SHADE = /* glsl */ `
vec2 cremaSpot = vCremaWorld.xy;
float cremaMottle = 0.65 * cremaNoise(cremaSpot * ${CREMA.coarse.toFixed(1)}) + 0.35 * cremaNoise(cremaSpot * ${CREMA.fine.toFixed(1)});
vec3 cremaShade = mix(vec3(${CREMA.dark}), vec3(${CREMA.light}), smoothstep(0.3, 0.72, cremaMottle));
`;

export function mottleCrema(material: Material, cover?: Color): void {
  chainShaderPatch(material, 'espresso-crema', (shader) => {
    shader.vertexShader = inject(shader.vertexShader, COMMON, 'varying vec3 vCremaWorld;');
    shader.vertexShader = inject(
      shader.vertexShader,
      '#include <project_vertex>',
      'vCremaWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;',
    );
    fragment(shader, COMMON, CREMA_HEAD);
    const top = cover ? 'if (!gl_FrontFacing) ' : '';
    fragment(shader, OPAQUE, `${CREMA_SHADE}${top}outgoingLight *= cremaShade;`, true);
    if (cover)
      fragment(shader, EMISSIVE, `if (!gl_FrontFacing) diffuseColor.rgb *= ${glsl(cover)};`);
  });
}

const PUCK_GLOW = /* glsl */ `
float puckHeight = clamp((vGroundsWorld.y - ${PUCK_Y[0].toFixed(4)}) / ${(PUCK_Y[1] - PUCK_Y[0]).toFixed(4)}, 0.0, 1.0);
float puckFace = 1.0 - step(${PUCK.faceM.toFixed(4)}, abs(vGroundsWorld.z));
totalEmissiveRadiance += ${glsl(new Color(THEME.espressoTone))} * uPuckPressure * puckFace * puckHeight * puckHeight * ${PUCK.fill.toFixed(2)};
`;

export function pressurePuck(material: Material, pressure: IUniform<number>): void {
  chainShaderPatch(material, 'espresso-pressure', (shader) => {
    shader.uniforms.uPuckPressure = pressure;
    fragment(shader, COMMON, 'uniform float uPuckPressure;');
    fragment(shader, EMISSIVE, PUCK_GLOW);
  });
}
