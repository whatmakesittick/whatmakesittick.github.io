import { Color } from 'three';
import type { MeshStandardMaterial } from 'three';
import { chainShaderPatch } from '@core/scene/shaderPatch';
import { CUT } from '../../../model/layout';
import { THEME } from '../../../theme';
import { ARM_STEP } from './head';

export interface MudUniforms {
  readonly uMud: { value: number };
  readonly uFlow: { value: number };
  readonly uDay: { value: number };
}

export type MudVariant = 'plain' | 'head' | 'skin';

const LUMA = '0.2126, 0.7152, 0.0722';
const SKIN_POOL = { z: -7.4, period: 6, metal: 0.7 } as const;

function vec3Of(hex: string, scale = 1): string {
  const colour = new Color(hex).multiplyScalar(scale);
  return `vec3(${colour.r.toFixed(3)}, ${colour.g.toFixed(3)}, ${colour.b.toFixed(3)})`;
}

const VERTEX_HEAD = 'varying vec3 vMudAt;\nvarying vec3 vMudN;';
const VERTEX = `
vec4 mudAt = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  mudAt = instanceMatrix * mudAt;
#endif
vMudAt = mudAt.xyz;
vMudN = objectNormal;`;

const FRAGMENT_HEAD = `
varying vec3 vMudAt;
varying vec3 vMudN;
uniform float uMud;
uniform float uFlow;
uniform float uDay;
float mudHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float mudNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 u = fract(p);
  u = u * u * (3.0 - 2.0 * u);
  return mix(mix(mudHash(i), mudHash(i + vec2(1.0, 0.0)), u.x),
    mix(mudHash(i + vec2(0.0, 1.0)), mudHash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float mudCell(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  float d1 = 8.0;
  float d2 = 8.0;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(float(x), float(y));
      float d = length(g + vec2(mudHash(i + g), mudHash(i + g + 17.0)) - f);
      d2 = min(max(d, d1), d2);
      d1 = min(d, d1);
    }
  }
  return d2 - d1;
}`;

const CORNER = `
  float armA = atan(vMudAt.y, vMudAt.x) / ${ARM_STEP.toFixed(5)};
  float armK = floor(armA + 0.5);
  float armR = length(vMudAt.xy);
  float armSide = abs(armA - armK) * ${ARM_STEP.toFixed(5)} * armR - (mod(armK, 2.0) < 0.5 ? 0.5 : 0.3);
  float corner = step(vMudAt.z, -0.33) * max(1.0 - smoothstep(0.0, 0.26, abs(armSide)),
    smoothstep(6.3, 6.9, armR) * step(armR, 6.97));
  vec2 chipP = mat2(0.8, -0.6, 0.6, 0.8) * mudP;
  float chip = smoothstep(0.7, 0.78, mudNoise(chipP * 9.0) * 0.7 + mudNoise(chipP * 23.0) * 0.3)
    * (0.8 - 0.6 * vColor.b);
  float relief = 0.8 + 0.35 * smoothstep(-0.45, -0.3, vMudAt.z);`;

const NO_CORNER = 'float corner = 0.0;\n  float chip = 0.0;\n  float relief = 1.0;';

function colourChunk(baseHex: string, head: boolean): string {
  const base = new Color(baseHex);
  const baseLuma = base.r * 0.2126 + base.g * 0.7152 + base.b * 0.0722;
  return `
  vec2 mudP = vMudAt.xy + vMudAt.z * vec2(0.71, -0.53);
  float mudN = mudNoise(mudP * 1.3) * 0.55 + mudNoise(mudP * 4.7 + 9.0) * 0.3 + mudNoise(mudP * 17.0) * 0.15;
  float lump = mudNoise(mudP * 3.1 + 2.0) * 0.6 + mudNoise(mudP * 7.3) * 0.4;
  float crack = (1.0 - smoothstep(0.015, 0.05, mudCell(mudP * 2.4)))
    * smoothstep(0.35, 0.6, mudNoise(mudP * 0.9 + 7.0)) * smoothstep(0.3, 0.5, lump);
  float grime = smoothstep(0.25, 0.75, mudNoise(mudP * 0.7 + 3.0));
  ${head ? CORNER : NO_CORNER}
  float dimK = dot(diffuse, vec3(${LUMA})) / ${baseLuma.toFixed(4)};
  vec3 steelC = ${vec3Of(THEME.bareSteel)} * dimK * (0.95 + 0.3 * mudN);
  float wear = clamp(vColor.g * (0.75 + 0.6 * mudN) + chip, 0.0, 1.0);
  vec3 paintC = diffuse * vColor.r * (0.8 + 0.3 * mudN) * mix(vec3(0.72, 0.6, 0.46), vec3(1.0), grime);
  diffuseColor.rgb = mix(paintC, steelC * vColor.r, wear);
  float mudLimit = 1.05 - 0.85 * uMud;
  float coat = smoothstep(mudLimit, mudLimit + 0.15, 0.4 * mudN + 0.7 * vColor.b + 0.6 * corner)
    * smoothstep(0.02, 0.12, vColor.b);
  coat = max(coat, smoothstep(0.93, 1.0, vColor.b));
  float dry = smoothstep(0.5, 0.95, uMud) * (1.0 - 0.4 * smoothstep(0.85, 1.0, vColor.b))
    * smoothstep(0.18, 0.42, lump);
  vec3 wetC = ${vec3Of(THEME.slurry, 0.7)} * (0.75 + 0.5 * lump);
  vec3 cakedC = ${vec3Of(THEME.mud, 1.12)} * vec3(1.05, 1.0, 0.9) * (0.78 + 0.4 * lump) * relief * (1.0 - 0.4 * crack);
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(wetC, cakedC, dry) * dimK, coat);
  float mudH = coat * (0.05 * lump + 0.04 * uMud * mudN - 0.025 * crack * dry);`;
}

const ROUGHNESS = `
  roughnessFactor = mix(mix(roughnessFactor, 0.3, wear), mix(0.16, 0.95, dry), coat);`;
const METALNESS = `
  metalnessFactor = mix(mix(metalnessFactor, 0.45, wear), 0.0, coat);`;
const SKIN_METALNESS = `${METALNESS}
  metalnessFactor *= ${SKIN_POOL.metal};`;
const DAYLIGHT = `
  vec3 dayN = inverseTransformDirection(normal, viewMatrix);
  float dayUp = max(dayN.y, 0.0);
  totalEmissiveRadiance += uDay * ${vec3Of(THEME.daylight)} * (diffuseColor.rgb * 0.6 * dayUp * dayUp * dayUp
    + coat * (1.0 - dry) * 0.3 * pow(dayUp, 10.0));`;
const SKIN_POOLS = `${DAYLIGHT}
  float pool = pow(0.5 + 0.5 * cos((vMudAt.z - ${SKIN_POOL.z}) * ${((2 * Math.PI) / SKIN_POOL.period).toFixed(4)}), 4.0);
  float inner = step(dot(vMudN.xy, vMudAt.xy), 0.0);
  totalEmissiveRadiance += ${vec3Of(THEME.lampWarm)} * diffuseColor.rgb * (1.0 - coat)
    * (inner * (0.25 + 1.6 * pool) + 0.12);`;
const BUMP = `
  vec3 mudSX = dFdx(-vViewPosition);
  vec3 mudSY = dFdy(-vViewPosition);
  vec3 mudR1 = cross(mudSY, normal);
  vec3 mudR2 = cross(normal, mudSX);
  float mudDet = dot(mudSX, mudR1) * faceDirection;
  normal = normalize(abs(mudDet) * normal - sign(mudDet) * (dFdx(mudH) * mudR1 + dFdy(mudH) * mudR2));`;

function replace(source: string, anchor: string, addition: string, swap = false): string {
  if (!source.includes(anchor)) throw new Error(`shader anchor missing: ${anchor}`);
  return source.replace(anchor, swap ? addition : `${anchor}\n${addition}`);
}

export function mudded(
  material: MeshStandardMaterial,
  uniforms: MudUniforms,
  baseHex: string,
  variant: MudVariant = 'plain',
): MeshStandardMaterial {
  return chainShaderPatch(material, `shield-mud-${baseHex}-${variant}`, (shader) => {
    shader.uniforms.uMud = uniforms.uMud;
    shader.uniforms.uDay = uniforms.uDay;
    const skin = variant === 'skin';
    const vertex = replace(shader.vertexShader, '#include <common>', VERTEX_HEAD);
    shader.vertexShader = replace(vertex, '#include <begin_vertex>', VERTEX);
    let fragment = replace(shader.fragmentShader, '#include <common>', FRAGMENT_HEAD);
    fragment = replace(
      fragment,
      '#include <color_fragment>',
      colourChunk(baseHex, variant === 'head'),
      true,
    );
    fragment = replace(fragment, '#include <roughnessmap_fragment>', ROUGHNESS);
    fragment = replace(
      fragment,
      '#include <metalnessmap_fragment>',
      skin ? SKIN_METALNESS : METALNESS,
    );
    fragment = replace(fragment, '#include <normal_fragment_maps>', BUMP);
    const glow = skin ? SKIN_POOLS : DAYLIGHT;
    shader.fragmentShader = replace(fragment, '#include <emissivemap_fragment>', glow);
  });
}

const CHURN = `
  vec2 churnP = vec2(vMudAt.y + vMudAt.x * 0.6, vMudAt.z * 2.2 + vMudAt.x * 0.8);
  churnP += vec2(uFlow, sin(vMudAt.y * 0.9 + uFlow) * 0.6);
  float churn = mudNoise(churnP * vec2(2.2, 0.6)) * 0.6 + mudNoise(churnP * vec2(6.0, 1.8) + 4.0) * 0.4;
  float slurryTop = smoothstep(0.8, 0.95, vMudN.y) * step(${CUT.floorY + 0.1}, vMudAt.y);
  float slurryCut = max(smoothstep(0.8, 0.95, vMudN.x), smoothstep(0.8, 0.95, vMudN.y) - slurryTop);
  diffuseColor.rgb *= (0.55 + 0.95 * churn * churn) * (1.0 + 0.6 * slurryTop + 0.9 * slurryCut);`;
const CHURN_ROUGHNESS = `
  roughnessFactor = mix(clamp(roughnessFactor + (0.5 - churn) * 0.3, 0.08, 1.0), 0.05, slurryTop);`;
const CHURN_GLOW = `
  totalEmissiveRadiance += ${vec3Of(THEME.lampWarm)} * diffuseColor.rgb * (0.7 * slurryCut + 0.15 * slurryTop);`;

export function churned(
  material: MeshStandardMaterial,
  uniforms: MudUniforms,
): MeshStandardMaterial {
  return chainShaderPatch(material, 'shield-churn', (shader) => {
    shader.uniforms.uFlow = uniforms.uFlow;
    shader.uniforms.uMud = uniforms.uMud;
    const vertex = replace(shader.vertexShader, '#include <common>', VERTEX_HEAD);
    shader.vertexShader = replace(vertex, '#include <begin_vertex>', VERTEX);
    const fragment = replace(shader.fragmentShader, '#include <common>', FRAGMENT_HEAD);
    const coloured = replace(fragment, '#include <color_fragment>', CHURN);
    const rough = replace(coloured, '#include <roughnessmap_fragment>', CHURN_ROUGHNESS);
    shader.fragmentShader = replace(rough, '#include <emissivemap_fragment>', CHURN_GLOW);
  });
}
