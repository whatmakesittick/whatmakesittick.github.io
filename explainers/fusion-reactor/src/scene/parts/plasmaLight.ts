import { Color, Vector2, Vector4 } from 'three';
import type { MeshStandardMaterial } from 'three';
import { chainShaderPatch } from '@core/scene/shaderPatch';
import { PLASMA, WALL } from '../constants';

export interface PlasmaLight {
  readonly glow: { value: Color };
  readonly legs: { value: number };
  readonly touch: { value: Vector4 };
  readonly spill: { value: Color };
  readonly parted: { value: Vector2 };
  readonly time: { value: number };
}

export function createPlasmaLight(): PlasmaLight {
  return {
    glow: { value: new Color(0, 0, 0) },
    legs: { value: 0 },
    touch: { value: new Vector4() },
    spill: { value: new Color(0, 0, 0) },
    parted: { value: new Vector2() },
    time: { value: 0 },
  };
}

const HEAD = /* glsl */ `
uniform vec3 uGlow; uniform float uLegs; uniform vec4 uTouch; uniform vec3 uSpill; uniform vec2 uParted; uniform float uGlowTime;
varying vec3 vRing; varying vec3 vRingNormal; varying vec2 vSurface;
float cell(vec2 p) { return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.55); }
vec3 ringLight(vec3 p, vec3 n, vec3 look, float radius, float level, float soft) {
  vec3 centre = vec3(normalize(p.xz + 1e-5) * radius, level).xzy;
  vec3 to = centre - p;
  float far = dot(to, to);
  vec3 dir = to / sqrt(far);
  float shine = pow(max(dot(reflect(-look, n), dir), 0.0), 9.0);
  return vec3(max(dot(n, dir), 0.0), shine, 1.0) / (far + soft);
}`;

const LIGHT = /* glsl */ `
if (INNER || (uParted.y > 0.0 && abs(vRing.x) - uParted.x < REACH)) {
  vec3 ringNormal = normalize(vRingNormal) * (gl_FrontFacing ? 1.0 : -1.0) + tileTilt;
  vec3 look = normalize(cameraPosition - vRing);
  vec3 body = ringLight(vRing, ringNormal, look, ${PLASMA.major.toFixed(2)}, clamp(vRing.y, -0.7, 0.7), 0.16);
  float end = vRing.y < 0.0 ? -1.0 : 1.0;
  vec3 leg = ringLight(vRing, ringNormal, look, 1.62, end * 1.3, 0.09) * smoothstep(0.35, 1.0, abs(vRing.y));
  float depth = max(abs(vRing.x) - uParted.x, 0.0);
  float reach = mix(1.0, exp(-depth * FADE), uParted.y);
  float share = OWN;
  vec3 spill = mix(uSpill, vec3(dot(uSpill, vec3(0.3, 0.3, 0.4))), share);
  vec3 tint = diffuseColor.rgb / max(max(diffuseColor.r, diffuseColor.g), max(diffuseColor.b, 0.001));
  vec3 glow = mix(uGlow * (body.x * 0.2 + body.y * 1.0), spill * (body.x * 0.34 + body.y * 0.5) * (INNER ? 0.5 : 1.0), uParted.y) * reach * mix(vec3(1.0), tint, max(0.8, share));
  float turn = atan(vRing.x, vRing.z);
  float sweep = 0.5 + 0.5 * sin(turn * 3.0 - uGlowTime * 0.9 + sin(turn * 2.0 + uGlowTime * 0.4));
  float alive = mix(0.4 + mix(3.4, 0.5, clamp(leg.x * 0.4, 0.0, 1.0)) * sweep * sweep, 1.0, uParted.y);
  glow += alive * mix(vec3(0.62, 0.50, 1.0), tint * 0.7, share) * uLegs * (leg.x * mix(0.075, 0.035, uParted.y) + leg.y * 0.05) * (INNER ? 1.0 : 1.0 + uParted.y) * reach;
  float touch = exp(-dot(vRing.y - uTouch.x, vRing.y - uTouch.x) * 26.0) * uTouch.y;
  glow += vec3(1.0, 0.55, 0.30) * touch;
  totalEmissiveRadiance += glow * tileShade * LEVEL;
}`;

const TILES = /* glsl */ `
vec2 tileAt = vec2(vSurface.x * TILE_COLUMNS, vSurface.y / ${WALL.tile.toFixed(4)});
vec2 tileId = floor(tileAt);
vec2 tileIn = abs(fract(tileAt) - 0.5) * 2.0;
vec2 tileWidth = fwidth(tileAt) * 2.0;
vec2 gap = smoothstep(vec2(0.90) - tileWidth, vec2(0.95) + tileWidth, tileIn);
float groove = max(gap.x, gap.y) * (1.0 - smoothstep(0.5, 1.6, max(tileWidth.x, tileWidth.y)));
float tone = cell(tileId);
float tileShade = (0.84 + 0.26 * tone) * (1.0 - 0.86 * groove);
vec3 tileTilt = (vec3(cell(tileId + 3.1), cell(tileId + 7.7), cell(tileId + 5.3)) - 0.5) * 0.055;
diffuseColor.rgb *= tileShade;`;

const PLAIN = 'float tileShade = 1.0; vec3 tileTilt = vec3(0.0);';

const OPEN_FADE = 1.1;
const DARK_AT = 3.2;

export interface LitSurface {
  readonly level: number;
  readonly tileColumns?: number;
  readonly fade?: number;
  readonly inner?: boolean;
  readonly ownColor?: number;
}

export function litByPlasma(
  material: MeshStandardMaterial,
  light: PlasmaLight,
  { level, tileColumns, fade = OPEN_FADE, inner = false, ownColor = 0 }: LitSurface,
): MeshStandardMaterial {
  const key = `plasma-${level}-${tileColumns ?? 0}-${fade}-${inner}-${ownColor}`;
  return chainShaderPatch(material, key, (shader) => {
    shader.uniforms.uGlow = light.glow;
    shader.uniforms.uLegs = light.legs;
    shader.uniforms.uTouch = light.touch;
    shader.uniforms.uSpill = light.spill;
    shader.uniforms.uParted = light.parted;
    shader.uniforms.uGlowTime = light.time;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vRing; varying vec3 vRingNormal; varying vec2 vSurface;',
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vec4 ringPlace = vec4(transformed, 1.0); vec3 ringSide = objectNormal;
        #ifdef USE_INSTANCING
          ringPlace = instanceMatrix * ringPlace; ringSide = mat3(instanceMatrix) * ringSide;
        #endif
        vRing = (modelMatrix * ringPlace).xyz; vRingNormal = mat3(modelMatrix) * ringSide; vSurface = uv;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${HEAD}`)
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>\n${(tileColumns ? TILES : PLAIN).replace('TILE_COLUMNS', (tileColumns ?? 1).toFixed(3))}`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>\n${LIGHT.replace('LEVEL', level.toFixed(3))
          .replace('FADE', fade.toFixed(2))
          .replace('OWN', ownColor.toFixed(2))
          .replaceAll('INNER', String(inner || tileColumns !== undefined))
          .replace('REACH', (fade ? DARK_AT / fade : 1000).toFixed(2))}`,
      );
  });
}
