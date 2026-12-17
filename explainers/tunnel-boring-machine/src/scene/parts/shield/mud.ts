import { Color } from 'three';
import type { MeshStandardMaterial } from 'three';
import { chainShaderPatch } from '@core/scene/shaderPatch';
import { THEME } from '../../../theme';

export interface MudUniforms {
  readonly uMud: { value: number };
  readonly uFlow: { value: number };
}

const LUMA = '0.2126, 0.7152, 0.0722';

function vec3Of(hex: string, scale = 1): string {
  const colour = new Color(hex).multiplyScalar(scale);
  return `vec3(${colour.r.toFixed(3)}, ${colour.g.toFixed(3)}, ${colour.b.toFixed(3)})`;
}

const VERTEX_HEAD = 'varying vec3 vMudAt;';
const VERTEX = `
vec4 mudAt = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  mudAt = instanceMatrix * mudAt;
#endif
vMudAt = mudAt.xyz;`;

const FRAGMENT_HEAD = `
varying vec3 vMudAt;
uniform float uMud;
uniform float uFlow;
float mudHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float mudNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 u = fract(p);
  u = u * u * (3.0 - 2.0 * u);
  return mix(mix(mudHash(i), mudHash(i + vec2(1.0, 0.0)), u.x),
    mix(mudHash(i + vec2(0.0, 1.0)), mudHash(i + vec2(1.0, 1.0)), u.x), u.y);
}`;

function colourChunk(baseHex: string): string {
  const baseLuma =
    new Color(baseHex).r * 0.2126 + new Color(baseHex).g * 0.7152 + new Color(baseHex).b * 0.0722;
  return `
  vec2 mudP = vMudAt.xy + vMudAt.z * vec2(0.71, -0.53);
  float mudN = mudNoise(mudP * 1.3) * 0.55 + mudNoise(mudP * 4.7 + 9.0) * 0.3 + mudNoise(mudP * 17.0) * 0.15;
  float dimK = dot(diffuse, vec3(${LUMA})) / ${baseLuma.toFixed(4)};
  vec3 steelC = ${vec3Of(THEME.bareSteel)} * dimK;
  float wear = clamp(vColor.g * (0.75 + 0.6 * mudN), 0.0, 1.0);
  vec3 paintC = diffuse * vColor.r * (0.86 + 0.28 * mudN);
  diffuseColor.rgb = mix(paintC, steelC * vColor.r, wear);
  float mudLimit = 1.05 - 0.85 * uMud;
  float coat = smoothstep(mudLimit, mudLimit + 0.15, 0.4 * mudN + 0.7 * vColor.b)
    * smoothstep(0.02, 0.12, vColor.b);
  coat = max(coat, smoothstep(0.93, 1.0, vColor.b));
  float dry = smoothstep(0.5, 0.95, uMud) * (1.0 - 0.5 * smoothstep(0.85, 1.0, vColor.b));
  vec3 wetC = ${vec3Of(THEME.slurry, 0.55)};
  vec3 cakedC = ${vec3Of(THEME.mud)} * (0.68 + 0.55 * mudN);
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(wetC, cakedC, dry) * dimK, coat);`;
}

const ROUGHNESS = `
  roughnessFactor = mix(mix(roughnessFactor, 0.3, wear), mix(0.22, 0.9, dry), coat);`;
const METALNESS = `
  metalnessFactor = mix(mix(metalnessFactor, 0.85, wear), 0.05, coat);`;

function replace(source: string, anchor: string, addition: string, swap = false): string {
  if (!source.includes(anchor)) throw new Error(`shader anchor missing: ${anchor}`);
  return source.replace(anchor, swap ? addition : `${anchor}\n${addition}`);
}

export function mudded(
  material: MeshStandardMaterial,
  uniforms: MudUniforms,
  baseHex: string,
): MeshStandardMaterial {
  return chainShaderPatch(material, `shield-mud-${baseHex}`, (shader) => {
    shader.uniforms.uMud = uniforms.uMud;
    const vertex = replace(shader.vertexShader, '#include <common>', VERTEX_HEAD);
    shader.vertexShader = replace(vertex, '#include <begin_vertex>', VERTEX);
    let fragment = replace(shader.fragmentShader, '#include <common>', FRAGMENT_HEAD);
    fragment = replace(fragment, '#include <color_fragment>', colourChunk(baseHex), true);
    fragment = replace(fragment, '#include <roughnessmap_fragment>', ROUGHNESS);
    shader.fragmentShader = replace(fragment, '#include <metalnessmap_fragment>', METALNESS);
  });
}

const CHURN = `
  vec2 churnP = vec2(vMudAt.y + vMudAt.x * 0.6, vMudAt.z * 2.2 + vMudAt.x * 0.8);
  churnP += vec2(uFlow, sin(vMudAt.y * 0.9 + uFlow) * 0.6);
  float churn = mudNoise(churnP * vec2(2.2, 0.6)) * 0.6 + mudNoise(churnP * vec2(6.0, 1.8) + 4.0) * 0.4;
  diffuseColor.rgb *= 0.55 + 0.95 * churn * churn;`;
const CHURN_ROUGHNESS = `
  roughnessFactor = clamp(roughnessFactor + (0.5 - churn) * 0.3, 0.08, 1.0);`;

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
    shader.fragmentShader = replace(coloured, '#include <roughnessmap_fragment>', CHURN_ROUGHNESS);
  });
}
