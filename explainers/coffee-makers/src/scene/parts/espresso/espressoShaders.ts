import { Color } from 'three';
import type { IUniform, Material, Vector3 } from 'three';
import { chainShaderPatch } from '@core/scene/shaderPatch';
import { THEME } from '../../../theme';
import { inject } from '../shaderChunks';
import { PUCK_Y } from './profiles';

const CREMA = { coarsePerM: 700, finePerM: 2300, dark: [0.66, 0.52, 0.42], light: [1.12, 1.08, 1] };
const PUCK = { faceM: 0.0004, bands: 6, fill: 0.55, line: 0.9, linePx: 1.4 } as const;

export function glslColor(color: Color): string {
  return `vec3(${color.r.toFixed(4)}, ${color.g.toFixed(4)}, ${color.b.toFixed(4)})`;
}

const TONE_FRAGMENT = /* glsl */ `
diffuseColor.rgb *= uShotTone;
`;

export function toneLiquid(material: Material, tone: IUniform<Vector3>): void {
  chainShaderPatch(material, 'espresso-shot-tone', (shader) => {
    shader.uniforms.uShotTone = tone;
    shader.fragmentShader = inject(
      shader.fragmentShader,
      '#include <common>',
      'uniform vec3 uShotTone;',
    );
    shader.fragmentShader = inject(
      shader.fragmentShader,
      '#include <emissivemap_fragment>',
      TONE_FRAGMENT,
    );
  });
}

const CREMA_VERTEX_HEAD = /* glsl */ `
varying vec3 vCremaWorld;
`;

const CREMA_VERTEX = /* glsl */ `
vCremaWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
`;

const CREMA_HEAD = /* glsl */ `
varying vec3 vCremaWorld;
float cremaHash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}
float cremaNoise(vec2 p) {
  vec2 cell = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float bottom = mix(cremaHash(cell), cremaHash(cell + vec2(1.0, 0.0)), f.x);
  float top = mix(cremaHash(cell + vec2(0.0, 1.0)), cremaHash(cell + vec2(1.0, 1.0)), f.x);
  return mix(bottom, top, f.y);
}
`;

const CREMA_FRAGMENT = /* glsl */ `
vec3 cremaRay = vCremaWorld - cameraPosition;
vec2 cremaSpot = vCremaWorld.xy;
if (!gl_FrontFacing) cremaSpot = (cameraPosition + cremaRay * ((uLevel - cameraPosition.y) / min(cremaRay.y, -0.00001))).xz;
float cremaMottle = 0.65 * cremaNoise(cremaSpot * ${CREMA.coarsePerM.toFixed(1)}) + 0.35 * cremaNoise(cremaSpot * ${CREMA.finePerM.toFixed(1)});
vec3 cremaShade = mix(vec3(${CREMA.dark.join(', ')}), vec3(${CREMA.light.join(', ')}), smoothstep(0.3, 0.72, cremaMottle));
`;

const CREMA_SURFACE = 'outgoingLight *= cremaShade;';
const CREMA_TOP = 'if (!gl_FrontFacing) outgoingLight *= cremaShade;';

function coverTint(coffee: Color, crema: Color): string {
  const ratio = new Color(crema.r / coffee.r, crema.g / coffee.g, crema.b / coffee.b);
  return `if (!gl_FrontFacing) diffuseColor.rgb *= ${glslColor(ratio)};`;
}

export function mottleCrema(material: Material, cover?: { coffee: Color; crema: Color }): void {
  chainShaderPatch(material, 'espresso-crema-mottle', (shader) => {
    shader.vertexShader = inject(shader.vertexShader, '#include <common>', CREMA_VERTEX_HEAD);
    shader.vertexShader = inject(shader.vertexShader, '#include <project_vertex>', CREMA_VERTEX);
    shader.fragmentShader = inject(shader.fragmentShader, '#include <common>', CREMA_HEAD);
    shader.fragmentShader = inject(
      shader.fragmentShader,
      '#include <opaque_fragment>',
      CREMA_FRAGMENT + (cover ? CREMA_TOP : CREMA_SURFACE),
      true,
    );
    if (!cover) return;
    shader.fragmentShader = inject(
      shader.fragmentShader,
      '#include <emissivemap_fragment>',
      coverTint(cover.coffee, cover.crema),
    );
  });
}

const PUCK_FRAGMENT = /* glsl */ `
float puckFace = 1.0 - step(${PUCK.faceM.toFixed(4)}, abs(vGroundsWorld.z));
float puckHeight = clamp((vGroundsWorld.y - ${PUCK_Y[0].toFixed(4)}) / ${(PUCK_Y[1] - PUCK_Y[0]).toFixed(4)}, 0.0, 1.0);
float puckBands = puckHeight * ${PUCK.bands.toFixed(1)};
float puckLine = 1.0 - smoothstep(0.0, ${PUCK.linePx.toFixed(1)} * fwidth(puckBands), abs(fract(puckBands + 0.5) - 0.5));
totalEmissiveRadiance += ${glslColor(new Color(THEME.espressoTone))} * uPuckPressure * puckFace * puckHeight * (${PUCK.fill.toFixed(2)} * puckHeight + ${PUCK.line.toFixed(2)} * puckLine);
`;

export function pressurePuck(material: Material, pressure: IUniform<number>): void {
  chainShaderPatch(material, 'espresso-puck-pressure', (shader) => {
    shader.uniforms.uPuckPressure = pressure;
    shader.fragmentShader = inject(
      shader.fragmentShader,
      '#include <common>',
      'uniform float uPuckPressure;',
    );
    shader.fragmentShader = inject(
      shader.fragmentShader,
      '#include <emissivemap_fragment>',
      PUCK_FRAGMENT,
    );
  });
}
